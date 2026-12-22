import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  timingSafeEqual,
} from "node:crypto";

export type MediaAccessPayload = {
  key: string;
  name: string;
  exp: number;
};

function deriveAesKey(secret: string) {
  // Deterministic 32-byte key from the configured secret.
  return createHash("sha256").update(secret, "utf8").digest();
}

function deriveSigningKey(secret: string) {
  return createHash("sha256").update(`media-access-token:${secret}`, "utf8").digest();
}

function isValidPayload(input: unknown): input is MediaAccessPayload {
  if (!input || typeof input !== "object") return false;

  const payload = input as Partial<MediaAccessPayload>;
  return (
    typeof payload.key === "string" &&
    payload.key.length > 0 &&
    typeof payload.name === "string" &&
    payload.name.length > 0 &&
    typeof payload.exp === "number" &&
    Number.isFinite(payload.exp)
  );
}

const SIGNED_VERSION = "v1";

/**
 * Deterministic AES-256-GCM token: `iv.ciphertext.tag`, where the 12-byte IV
 * is derived from the plaintext with HMAC-SHA256 instead of drawn at random.
 *
 * It MUST be a pure function of the payload. Vercel caches /api/media/thumb
 * and /api/media/file by full URL, so the old random-IV token gave every page
 * render fresh URLs and every tile was a cache MISS: 56 cold sharp resizes per
 * visitor, 1–5 s each. Same payload → same IV → same token → every visitor for
 * the whole token window shares one edge-cached URL. The ciphertext stays
 * opaque (unlike the signed v1 interim format, which is still accepted).
 */
export function createMediaAccessToken(payload: MediaAccessPayload, secret: string) {
  const plaintext = JSON.stringify({
    key: payload.key,
    name: payload.name,
    exp: payload.exp,
  });
  const byteLength = Buffer.byteLength(plaintext, "utf8");
  const lengthPrefix = Buffer.alloc(4);
  lengthPrefix.writeUInt32BE(byteLength, 0);
  // Unique per plaintext, unpredictable without the key, and stable for it.
  const iv = createHmac("sha256", deriveSigningKey(secret))
    .update(lengthPrefix)
    .update(plaintext, "utf8")
    .digest()
    .subarray(0, 12);

  const cipher = createCipheriv("aes-256-gcm", deriveAesKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${iv.toString("base64url")}.${encrypted.toString("base64url")}.${tag.toString("base64url")}`;
}

function verifySignedToken(token: string, secret: string): MediaAccessPayload | null {
  const [version, body, signature, ...rest] = token.split(".");
  if (version !== SIGNED_VERSION || !body || !signature || rest.length > 0) return null;

  const expected = createHmac("sha256", deriveSigningKey(secret))
    .update(`${SIGNED_VERSION}.${body}`)
    .digest();
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!isValidPayload(payload)) return null;
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Legacy random-IV AES-GCM token — still accepted so links minted before the
 *  switch keep working until they expire. */
function verifyLegacyToken(token: string, secret: string): MediaAccessPayload | null {
  const [ivBase64, encryptedBase64, tagBase64, ...rest] = token.split(".");
  if (!ivBase64 || !encryptedBase64 || !tagBase64 || rest.length > 0) return null;

  try {
    const key = deriveAesKey(secret);
    const iv = Buffer.from(ivBase64, "base64url");
    const encrypted = Buffer.from(encryptedBase64, "base64url");
    const tag = Buffer.from(tagBase64, "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;

    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const payloadRaw = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString("utf8");
    const payload = JSON.parse(payloadRaw);

    if (!isValidPayload(payload)) return null;
    if (payload.exp < Date.now()) return null;

    return payload;
  } catch {
    return null;
  }
}

export function verifyMediaAccessToken(token: string, secret: string): MediaAccessPayload | null {
  if (token.startsWith(`${SIGNED_VERSION}.`)) return verifySignedToken(token, secret);
  return verifyLegacyToken(token, secret);
}
