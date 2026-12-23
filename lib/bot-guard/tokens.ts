import { BOT_GUARD } from './config';
import { base64UrlDecodeToString, hmac, leadingZeroBits, randomToken, safeEqual, sha256Bytes, sha256Short } from './crypto';

// Pass cookie: "v1.<expiresAtMs>.<id>.<signature>". The id lets the guard
// count how much each pass is used, so one solved check can't be shared
// across a whole fleet of bots.
export async function createPass(secret: string, userAgent: string, now = Date.now()): Promise<string> {
  const expires = now + BOT_GUARD.passTtlMs;
  const id = randomToken(12);
  const uaHash = await sha256Short(userAgent);
  const signature = await hmac(secret, `pass|${expires}|${id}|${uaHash}`);
  return `v1.${expires}.${id}.${signature}`;
}

/** Returns the pass id when the cookie is valid for this browser, else null. */
export async function verifyPass(
  secret: string,
  value: string | undefined,
  userAgent: string,
  now = Date.now(),
): Promise<string | null> {
  if (!value) return null;
  const parts = value.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  const [, expiresRaw, id, signature] = parts;
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < now) return null;
  const uaHash = await sha256Short(userAgent);
  const expected = await hmac(secret, `pass|${expires}|${id}|${uaHash}`);
  return safeEqual(expected, signature) ? id : null;
}

// Challenge: a signed, expiring nonce tied to the visitor's IP. The browser
// must find a counter where sha256("<challenge>:<counter>") starts with
// `difficulty` zero bits.
export async function createChallenge(secret: string, ip: string, now = Date.now()): Promise<string> {
  const payload = JSON.stringify({
    n: randomToken(12),
    e: now + BOT_GUARD.challengeTtlMs,
    d: BOT_GUARD.powDifficulty,
    i: await sha256Short(ip),
  });
  const body = btoa(payload).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const signature = await hmac(secret, `challenge|${body}`);
  return `${body}.${signature}`;
}

export type ChallengeResult = { ok: true } | { ok: false; reason: string };

export async function verifyChallenge(
  secret: string,
  challenge: string,
  solution: string,
  ip: string,
  now = Date.now(),
): Promise<ChallengeResult> {
  if (typeof challenge !== 'string' || typeof solution !== 'string' || solution.length > 32) {
    return { ok: false, reason: 'malformed' };
  }
  const [body, signature] = challenge.split('.');
  if (!body || !signature) return { ok: false, reason: 'malformed' };
  const expected = await hmac(secret, `challenge|${body}`);
  if (!safeEqual(expected, signature)) return { ok: false, reason: 'bad-signature' };

  let payload: { n: string; e: number; d: number; i: string };
  try {
    payload = JSON.parse(base64UrlDecodeToString(body));
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (payload.e < now) return { ok: false, reason: 'expired' };
  if (payload.i !== (await sha256Short(ip))) return { ok: false, reason: 'ip-changed' };

  const digest = await sha256Bytes(`${challenge}:${solution}`);
  if (leadingZeroBits(digest) < payload.d) return { ok: false, reason: 'wrong-answer' };
  return { ok: true };
}
