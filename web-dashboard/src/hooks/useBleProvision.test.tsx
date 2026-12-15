import { describe, it, expect, afterEach, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useBleProvision } from "./useBleProvision";

/**
 * The provisioning hook against a stand-in for Web Bluetooth.
 *
 * What matters here is the framing: the board writes 20-byte notifications, so
 * a single JSON line can arrive in two events, and a chunk can split a
 * multi-byte UTF-8 character. Both would corrupt the flow if the hook parsed
 * each notification on its own, so these tests feed it split frames on purpose.
 *
 * The fake is intentionally smaller than the browser API: only the members the
 * hook touches are present, and it does not attempt to model the picker.
 */

const INFO_FRAME = '{"id":"insole-01","fw":"1.1.0","network":""}';

class FakeCharacteristic extends EventTarget {
  value?: DataView;
  writes: Uint8Array[] = [];

  async startNotifications() {
    return this;
  }

  async stopNotifications() {
    return this;
  }

  async readValue() {
    return new DataView(new TextEncoder().encode(INFO_FRAME).buffer);
  }

  async writeValueWithResponse(chunk: BufferSource) {
    const bytes = ArrayBuffer.isView(chunk)
      ? new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength)
      : new Uint8Array(chunk);
    this.writes.push(new Uint8Array(bytes));
  }

  /** Emits one notification exactly as the stack would: raw bytes, no newline. */
  emit(text: string) {
    const bytes = new TextEncoder().encode(text);
    this.value = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.dispatchEvent(new Event("characteristicvaluechanged"));
  }

  /** Every byte written, reassembled. */
  written(): string {
    return new TextDecoder().decode(
      new Uint8Array(this.writes.flatMap((chunk) => Array.from(chunk)))
    );
  }
}

class FakeDevice extends EventTarget {
  id = "dev-1";
  name = "insole-01";
  characteristic = new FakeCharacteristic();

  gatt = {
    connected: false,
    connect: async () => {
      this.gatt.connected = true;
      return this.gatt;
    },
    disconnect: () => {
      this.gatt.connected = false;
    },
    getPrimaryService: async () => ({
      getCharacteristic: async () => this.characteristic,
    }),
  };
}

const installAdapter = (device: FakeDevice | null) => {
  Object.defineProperty(navigator, "bluetooth", {
    configurable: true,
    value: {
      requestDevice: () => (device ? Promise.resolve(device) : Promise.reject(new Error("cancelled"))),
    },
  });
};

afterEach(() => {
  Reflect.deleteProperty(navigator, "bluetooth");
  vi.restoreAllMocks();
});

describe("useBleProvision", () => {
  it("reports an unsupported browser when there is no adapter", () => {
    const { result } = renderHook(() => useBleProvision());
    expect(result.current.phase).toBe("unsupported");
  });

  it("assembles frames split across notifications", async () => {
    const device = new FakeDevice();
    installAdapter(device);

    const { result } = renderHook(() => useBleProvision());

    await act(async () => {
      await result.current.connect();
    });

    // The hook asks the board to scan as soon as the link is up.
    expect(result.current.phase).toBe("scanning");
    expect(device.characteristic.written()).toBe('{"t":"scan"}\n');
    expect(device.characteristic.writes.every((chunk) => chunk.length <= 20)).toBe(true);

    // One line delivered in three pieces, including a split inside "rssi".
    const frame = '{"t":"ap","ssid":"Lab Jaringan","rssi":-62,"sec":1}\n';
    await act(async () => {
      device.characteristic.emit(frame.slice(0, 11));
      device.characteristic.emit(frame.slice(11, 24));
      device.characteristic.emit(frame.slice(24));
    });

    expect(result.current.networks).toEqual([
      { ssid: "Lab Jaringan", rssi: -62, secured: true },
    ]);

    await act(async () => {
      device.characteristic.emit('{"t":"scanDone","n":1}\n');
    });

    expect(result.current.phase).toBe("networks");
  });

  it("reports the address the board returns", async () => {
    const device = new FakeDevice();
    installAdapter(device);
    const { result } = renderHook(() => useBleProvision());

    await act(async () => {
      await result.current.connect();
    });

    await act(async () => {
      result.current.submit("Lab Jaringan", "rahasia123");
      // Let the queued writes settle before the reply arrives.
      await Promise.resolve();
    });

    expect(device.characteristic.written()).toContain(
      '{"t":"set","ssid":"Lab Jaringan","pass":"rahasia123"}'
    );

    await act(async () => {
      device.characteristic.emit('{"t":"connecting","ssid":"Lab Jaringan"}\n');
    });
    expect(result.current.phase).toBe("connecting");

    await act(async () => {
      device.characteristic.emit('{"t":"ok","ip":"192.168.1.42"}\n');
    });

    expect(result.current.phase).toBe("done");
    expect(result.current.ip).toBe("192.168.1.42");
  });

  it("turns a rejected password into its own code", async () => {
    const device = new FakeDevice();
    installAdapter(device);
    const { result } = renderHook(() => useBleProvision());

    await act(async () => {
      await result.current.connect();
    });

    await act(async () => {
      device.characteristic.emit('{"t":"fail","code":"auth"}\n');
    });

    expect(result.current.phase).toBe("failed");
    expect(result.current.error).toBe("auth");
  });

  it("returns to idle when the picker is dismissed", async () => {
    installAdapter(null);
    const { result } = renderHook(() => useBleProvision());

    await act(async () => {
      await result.current.connect();
    });

    expect(result.current.phase).toBe("idle");
    expect(result.current.error).toBeNull();
  });
});
