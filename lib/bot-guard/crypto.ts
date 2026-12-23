// Small Web Crypto helpers used for the pass cookie and the proof-of-work
// challenge. Web Crypto works in both the Node.js and Edge runtimes.

const encoder = new TextEncoder();

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlDecodeToString(value: string): string {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4);
  return atob(padded);
}

export function randomToken(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

const keyCache = new Map<string, Promise<CryptoKey>>();

function hmacKey(secret: string): Promise<CryptoKey> {
  let key = keyCache.get(secret);
  if (!key) {
    key = crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
      'sign',
    ]);
    keyCache.set(secret, key);
  }
  return key;
}

export async function hmac(secret: string, message: string): Promise<string> {
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(message));
  return base64UrlEncode(new Uint8Array(signature));
}

export async function sha256Bytes(message: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(message)));
}

export async function sha256Short(message: string): Promise<string> {
  return base64UrlEncode(await sha256Bytes(message)).slice(0, 16);
}

export function leadingZeroBits(bytes: Uint8Array): number {
  let bits = 0;
  for (const byte of bytes) {
    if (byte === 0) {
      bits += 8;
      continue;
    }
    bits += Math.clz32(byte) - 24;
    break;
  }
  return bits;
}

// Constant-time string comparison for signatures.
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

let derivedSecret: Promise<string | null> | null = null;

// BOT_GUARD_SECRET if set; otherwise a key derived from CLERK_SECRET_KEY so
// the guard works without adding a new environment variable. Returns null
// when neither exists, and the guard then stays off rather than break pages.
export function getGuardSecret(): Promise<string | null> {
  if (process.env.BOT_GUARD_SECRET) return Promise.resolve(process.env.BOT_GUARD_SECRET);
  if (!derivedSecret) {
    const base = process.env.CLERK_SECRET_KEY;
    derivedSecret = base ? hmac(base, 'founderflow-bot-guard-v1') : Promise.resolve(null);
  }
  return derivedSecret;
}
