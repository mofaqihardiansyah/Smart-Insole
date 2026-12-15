import { useCallback, useEffect, useRef, useState } from "react";
import { bleAdapter } from "../types/webBluetooth";
import type { BleCharacteristic, BleDevice } from "../types/webBluetooth";

/**
 * BLE provisioning for the insole.
 *
 * The board has no screen, so the dashboard is the keyboard: it reads the
 * networks the device can see, writes the chosen credentials over one GATT
 * characteristic, and reports what the device answers. The protocol is a JSON
 * frame per line, chunked to 20 bytes in both directions, because Web Bluetooth
 * gives the page no control over the ATT MTU. The UUIDs and the frame shapes are
 * duplicated from `firmware/src/bleProvision.cpp` and must move together.
 *
 * The password lives in this hook only for as long as the write takes. It is
 * never stored, never logged, and never sent anywhere except the board.
 */
const SERVICE_UUID = "6b1d0001-3c1e-4f7a-9b2e-1a2b3c4d5e6f";
const INFO_UUID = "6b1d0002-3c1e-4f7a-9b2e-1a2b3c4d5e6f";
const PROV_UUID = "6b1d0003-3c1e-4f7a-9b2e-1a2b3c4d5e6f";

const CHUNK_BYTES = 20;
const SCAN_TIMEOUT_MS = 45000;
const CONNECT_TIMEOUT_MS = 30000;

export type ProvisionPhase =
  | "unsupported"
  | "idle"
  | "selecting"
  | "connected"
  | "scanning"
  | "networks"
  | "sending"
  | "connecting"
  | "done"
  | "failed"
  | "disconnected";

/** Failure codes the firmware can report, plus the two the page raises itself. */
export type ProvisionError =
  | "auth"
  | "notfound"
  | "timeout"
  | "badreq"
  | "link";

export interface WifiNetwork {
  ssid: string;
  rssi: number;
  secured: boolean;
}

export interface DeviceInfo {
  id: string;
  fw: string;
  network: string;
}

type DeviceMessage =
  | { t: "ap"; ssid: string; rssi: number; sec: number }
  | { t: "scanDone"; n: number }
  | { t: "connecting"; ssid: string }
  | { t: "ok"; ip: string }
  | { t: "fail"; code: string };

export interface UseBleProvision {
  phase: ProvisionPhase;
  deviceName: string | null;
  info: DeviceInfo | null;
  networks: WifiNetwork[];
  selectedSsid: string | null;
  error: ProvisionError | null;
  ip: string | null;
  connect: () => Promise<void>;
  scan: () => void;
  submit: (ssid: string, password: string) => void;
  /** Rescans on a live link, otherwise reopens the device picker. */
  retry: () => void;
  reset: () => void;
}

const asProvisionError = (code: string): ProvisionError =>
  code === "auth" || code === "notfound" || code === "timeout" || code === "badreq"
    ? code
    : "link";

export function useBleProvision(): UseBleProvision {
  const [phase, setPhase] = useState<ProvisionPhase>(() =>
    bleAdapter() ? "idle" : "unsupported"
  );
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [info, setInfo] = useState<DeviceInfo | null>(null);
  const [networks, setNetworks] = useState<WifiNetwork[]>([]);
  const [selectedSsid, setSelectedSsid] = useState<string | null>(null);
  const [error, setError] = useState<ProvisionError | null>(null);
  const [ip, setIp] = useState<string | null>(null);

  const deviceRef = useRef<BleDevice | null>(null);
  const provRef = useRef<BleCharacteristic | null>(null);
  /** Raw bytes waiting for a newline, so a chunk split inside a character is safe. */
  const pendingRef = useRef<number[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Bumped by every attempt, so a stalled link cannot land after a timeout. */
  const attemptRef = useRef(0);

  // The disconnect listener outlives a render, so it reads the phase from a ref
  // rather than from a closure that captured an old value.
  const phaseRef = useRef<ProvisionPhase>(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const armTimer = useCallback(
    (ms: number, onExpire: () => void) => {
      clearTimer();
      timerRef.current = setTimeout(onExpire, ms);
    },
    [clearTimer]
  );

  const handleLine = useCallback(
    (line: string) => {
      let message: DeviceMessage;
      try {
        message = JSON.parse(line) as DeviceMessage;
      } catch {
        return; // a partial or foreign frame is not worth failing the flow over
      }

      switch (message.t) {
        case "ap": {
          // Copied out of the union first: the updater runs later, after the
          // narrowing above is gone.
          const { ssid, rssi, sec } = message;
          setNetworks((previous) =>
            previous.some((entry) => entry.ssid === ssid)
              ? previous
              : [
                  ...previous,
                  { ssid, rssi, secured: sec === 1 },
                ].sort((a, b) => b.rssi - a.rssi)
          );
          break;
        }
        case "scanDone":
          clearTimer();
          setPhase((current) => (current === "scanning" ? "networks" : current));
          break;
        case "connecting":
          // The submit deadline stays armed on purpose: the board answers `ok`
          // or `fail` within 20 s, and one lost frame must not leave the page
          // waiting on a link that will never speak again.
          setSelectedSsid(message.ssid);
          setPhase("connecting");
          break;
        case "ok":
          clearTimer();
          setIp(message.ip);
          setPhase("done");
          break;
        case "fail":
          clearTimer();
          setError(asProvisionError(message.code));
          setPhase("failed");
          break;
        default:
          break;
      }
    },
    [clearTimer]
  );

  const onNotification = useCallback(
    (event: Event) => {
      const value = (event.target as BleCharacteristic).value;
      if (!value) return;

      const bytes = pendingRef.current;
      const chunk = new Uint8Array(
        value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength)
      );
      for (const byte of chunk) bytes.push(byte);

      let newline = bytes.indexOf(10);
      while (newline >= 0) {
        const line = new TextDecoder().decode(
          new Uint8Array(bytes.splice(0, newline + 1).slice(0, newline))
        );
        handleLine(line);
        newline = bytes.indexOf(10);
      }
    },
    [handleLine]
  );

  const sendCommand = useCallback(async (payload: Record<string, unknown>) => {
    const prov = provRef.current;
    if (!prov) return;
    const bytes = new TextEncoder().encode(`${JSON.stringify(payload)}\n`);
    for (let offset = 0; offset < bytes.length; offset += CHUNK_BYTES) {
      await prov.writeValueWithResponse(bytes.slice(offset, offset + CHUNK_BYTES));
    }
  }, []);

  const scan = useCallback(() => {
    setNetworks([]);
    setError(null);
    setPhase("scanning");
    armTimer(SCAN_TIMEOUT_MS, () => {
      setError("timeout");
      setPhase("failed");
    });
    void sendCommand({ t: "scan" }).catch(() => {
      clearTimer();
      setError("link");
      setPhase("failed");
    });
  }, [armTimer, clearTimer, sendCommand]);

  /**
   * Drops the link and everything attached to it. Called before a new picker
   * opens, on unmount, and by `reset`: the board accepts one BLE connection, so
   * a link left behind makes the next attempt unfindable.
   */
  const release = useCallback(() => {
    clearTimer();
    const prov = provRef.current;
    if (prov) {
      prov.removeEventListener("characteristicvaluechanged", onNotification);
      void prov.stopNotifications().catch(() => undefined);
    }
    const gatt = deviceRef.current?.gatt;
    if (gatt?.connected) gatt.disconnect();
    provRef.current = null;
    deviceRef.current = null;
    pendingRef.current = [];
  }, [clearTimer, onNotification]);

  const connect = useCallback(async () => {
    const adapter = bleAdapter();
    if (!adapter) {
      setPhase("unsupported");
      return;
    }

    const attempt = ++attemptRef.current;
    const alive = () => attemptRef.current === attempt;

    release();
    setError(null);
    setNetworks([]);
    setIp(null);
    setSelectedSsid(null);
    setPhase("selecting");

    let device: BleDevice;
    try {
      device = await adapter.requestDevice({
        // Two alternatives, because Android does not match the 128-bit service
        // UUID as reliably as Windows does: a name prefix and the service UUID
        // are ORed by the chooser, so either one is enough to list the board.
        filters: [{ namePrefix: "insole-" }, { services: [SERVICE_UUID] }],
        optionalServices: [SERVICE_UUID],
      });
    } catch {
      // The picker was dismissed, or the page may not ask again in this state.
      // Neither is an error the user needs a message about.
      clearTimer();
      setPhase("idle");
      return;
    }
    if (!alive()) return;

    // Service discovery can stall when the phone's own Bluetooth stack already
    // holds the board, which is common after a previous attempt: the operating
    // system keeps a paired device connected. Without this deadline the page
    // spins forever and the link is never given back.
    armTimer(CONNECT_TIMEOUT_MS, () => {
      if (!alive()) return;
      attemptRef.current += 1;
      release();
      setError("link");
      setPhase("failed");
    });

    try {
      const server = await device.gatt?.connect();
      if (!server) throw new Error("gatt unavailable");
      if (!alive()) return;
      const service = await server.getPrimaryService(SERVICE_UUID);
      if (!alive()) return;

      // The info read is a convenience, not a prerequisite: a board whose info
      // value is unreadable still accepts credentials.
      try {
        const infoValue = await (
          await service.getCharacteristic(INFO_UUID)
        ).readValue();
        const parsed = JSON.parse(new TextDecoder().decode(infoValue)) as DeviceInfo;
        setInfo({
          id: parsed.id ?? device.name ?? "",
          fw: parsed.fw ?? "",
          network: parsed.network ?? "",
        });
      } catch {
        setInfo(null);
      }

      const prov = await service.getCharacteristic(PROV_UUID);
      if (!alive()) return;
      prov.addEventListener("characteristicvaluechanged", onNotification);
      await prov.startNotifications();
      if (!alive()) return;
      provRef.current = prov;
      deviceRef.current = device;
      device.addEventListener("gattserverdisconnected", () => {
        const current = phaseRef.current;
        if (current === "done" || current === "failed") return;
        clearTimer();
        setPhase("disconnected");
      });

      setDeviceName(device.name ?? null);
      setPhase("connected");
      clearTimer();
      scan();
    } catch {
      if (!alive()) return;
      clearTimer();
      setError("link");
      setPhase("failed");
    }
  }, [clearTimer, onNotification, release, scan]);

  const submit = useCallback(
    (ssid: string, password: string) => {
      setSelectedSsid(ssid);
      setError(null);
      setPhase("sending");
      armTimer(CONNECT_TIMEOUT_MS, () => {
        setError("timeout");
        setPhase("failed");
      });
      void sendCommand({ t: "set", ssid, pass: password }).catch(() => {
        clearTimer();
        setError("link");
        setPhase("failed");
      });
    },
    [armTimer, clearTimer, sendCommand]
  );

  const retry = useCallback(() => {
    // A live link can simply rescan; anything else needs the picker again,
    // because a failed connect usually means the board released BLE.
    if (provRef.current && deviceRef.current?.gatt?.connected) scan();
    else void connect();
  }, [connect, scan]);

  const reset = useCallback(() => {
    release();
    setDeviceName(null);
    setInfo(null);
    setNetworks([]);
    setSelectedSsid(null);
    setError(null);
    setIp(null);
    setPhase(bleAdapter() ? "idle" : "unsupported");
  }, [release]);

  // Unmount is the one path that must not leave a GATT link holding the board's
  // single BLE connection, or the next visit cannot find it.
  useEffect(() => () => release(), [release]);

  return {
    phase,
    deviceName,
    info,
    networks,
    selectedSsid,
    error,
    ip,
    connect,
    scan,
    submit,
    retry,
    reset,
  };
}

export default useBleProvision;
