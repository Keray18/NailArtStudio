/**
 * Stable idempotency key for ONE logical checkout attempt.
 *
 * - The key is bound to a fingerprint of the exact order payload (items, customer, address, payment, notes).
 * - Retrying the same payload (double click, network failure, timeout, page reload) reuses the same key,
 *   so the server returns the original order instead of creating a duplicate.
 * - Changing anything in the payload starts a genuinely new attempt with a new key
 *   (the server rejects key reuse with a different payload).
 * - The attempt is cleared after a successful order.
 * Stored in sessionStorage (per tab, contains no secrets); falls back to memory if storage is unavailable.
 */
export interface CheckoutAttempt {
  key: string;
  fingerprint: string;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const STORAGE_KEY = "tnl_checkout_attempt";

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function fingerprintPayload(payload: unknown): string {
  // Non-cryptographic FNV-1a over canonical JSON: only used to detect payload changes locally.
  const text = canonicalJson(payload);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(16)}_${text.length}`;
}

function randomKey(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return `chk_${c.randomUUID().replace(/-/g, "")}`;
  let s = "chk_";
  for (let i = 0; i < 32; i++) s += Math.floor(Math.random() * 16).toString(16);
  return s;
}

export class CheckoutAttemptManager {
  private memory: CheckoutAttempt | null = null;

  constructor(private readonly store: KeyValueStore | null) {}

  private read(): CheckoutAttempt | null {
    try {
      const raw = this.store?.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CheckoutAttempt;
        if (typeof parsed.key === "string" && typeof parsed.fingerprint === "string") return parsed;
      }
    } catch {
      /* storage unavailable or corrupt */
    }
    return this.memory;
  }

  private write(attempt: CheckoutAttempt): void {
    this.memory = attempt;
    try {
      this.store?.setItem(STORAGE_KEY, JSON.stringify(attempt));
    } catch {
      /* storage unavailable */
    }
  }

  /** Returns the key for this payload: the existing one if the payload is unchanged, else a fresh one. */
  keyFor(payloadWithoutKey: unknown): string {
    const fingerprint = fingerprintPayload(payloadWithoutKey);
    const current = this.read();
    if (current && current.fingerprint === fingerprint) return current.key;
    const next = { key: randomKey(), fingerprint };
    this.write(next);
    return next.key;
  }

  /** Call after a successful order so the next checkout is a new attempt. */
  complete(): void {
    this.memory = null;
    try {
      this.store?.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
}

export function browserCheckoutAttempts(): CheckoutAttemptManager {
  let store: KeyValueStore | null = null;
  try {
    store = typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    store = null;
  }
  return new CheckoutAttemptManager(store);
}
