/**
 * The slice of Web Bluetooth this app uses.
 *
 * Declared here instead of adding `@types/web-bluetooth`: the page touches
 * eight members, and a package that shadows a browser API costs more to keep in
 * step with the runtime than the declaration costs to read. Everything below is
 * typed from the specification, not from a particular browser build.
 */
export interface BleCharacteristic extends EventTarget {
  /** Last value seen, filled for notifications as well as reads. */
  readonly value?: DataView;
  startNotifications(): Promise<BleCharacteristic>;
  stopNotifications(): Promise<BleCharacteristic>;
  readValue(): Promise<DataView>;
  writeValueWithResponse(value: BufferSource): Promise<void>;
}

export interface BleService {
  getCharacteristic(uuid: string): Promise<BleCharacteristic>;
}

export interface BleServer {
  readonly connected: boolean;
  connect(): Promise<BleServer>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<BleService>;
}

export interface BleDevice extends EventTarget {
  readonly id: string;
  readonly name?: string;
  readonly gatt?: BleServer;
}

export interface BleAdapter {
  requestDevice(options: {
    filters?: Array<{ services?: string[]; namePrefix?: string }>;
    optionalServices?: string[];
  }): Promise<BleDevice>;
}

/**
 * The browser adapter, or null when this browser cannot do it at all. Web
 * Bluetooth ships in Chrome and Edge only, and it needs a secure context, so a
 * page served over plain HTTP on a LAN address is unsupported even in Chrome.
 *
 * `isSecureContext === false` rather than a falsy check: jsdom leaves the flag
 * undefined, and an undefined flag must not hide a working adapter in tests.
 */
export const bleAdapter = (): BleAdapter | null => {
  if (typeof navigator === "undefined") return null;
  if (typeof window !== "undefined" && window.isSecureContext === false) {
    return null;
  }
  const adapter = (navigator as Navigator & { bluetooth?: BleAdapter }).bluetooth;
  return adapter ?? null;
};
