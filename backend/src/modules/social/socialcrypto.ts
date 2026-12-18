import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

/*
  Small crypto helpers for the Meta connection. Both keys are derived from
  META_APP_SECRET with HKDF, one per purpose, so no extra secret has to be
  configured and a token sealed here can never be mistaken for a signed state.
*/

function key(secret: string, purpose: string): Buffer {
  return Buffer.from(hkdfSync("sha256", secret, "roombazar.social", purpose, 32));
}

/** Encrypts a token for storage: "v1.<iv>.<tag>.<ciphertext>", base64url parts. */
export function sealToken(plain: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret, "token"), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv, tag, body].map((part) => (typeof part === "string" ? part : part.toString("base64url"))).join(".");
}

/** Opens a sealed token, or returns null if it was sealed with another secret or tampered with. */
export function openToken(sealed: string, secret: string): string | null {
  const [version, iv, tag, body] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || !body) return null;
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key(secret, "token"),
      Buffer.from(iv, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(body, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

export interface OAuthState {
  /** The admin who started the connection; the callback must be the same user. */
  uid: string;
  /** Admin console page to land on afterwards. */
  returnTo: string;
  /** Expiry, ms since epoch. */
  exp: number;
  nonce: string;
}

function mac(payload: string, secret: string): string {
  return createHmac("sha256", key(secret, "state")).update(payload).digest("base64url");
}

export function signState(
  state: Omit<OAuthState, "nonce" | "exp">,
  secret: string,
  now = Date.now(),
  ttlMs = 10 * 60 * 1000,
): string {
  const full: OAuthState = { ...state, exp: now + ttlMs, nonce: randomBytes(9).toString("base64url") };
  const payload = Buffer.from(JSON.stringify(full)).toString("base64url");
  return `${payload}.${mac(payload, secret)}`;
}

/** The state if its signature is valid and it has not expired, else null. */
export function verifyState(token: string, secret: string, now = Date.now()): OAuthState | null {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;

  const expected = Buffer.from(mac(payload, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

  try {
    const state = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as OAuthState;
    if (typeof state.uid !== "string" || typeof state.returnTo !== "string") return null;
    if (typeof state.exp !== "number" || state.exp < now) return null;
    return state;
  } catch {
    return null;
  }
}
