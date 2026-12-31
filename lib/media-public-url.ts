import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getS4Config } from "./s4-config";

/**
 * Direct-from-R2 media URLs.
 *
 * The pages used to hand the browser `/api/media/thumb?token=…`, which streamed
 * the bytes through a Vercel function (and the image optimizer on top of it) —
 * every photo byte crossed Vercel twice and was metered. Pre-signed R2 URLs are
 * fetched straight from the bucket's S3 endpoint: zero bytes through Vercel, and
 * R2 has no egress fee. Used only when the bucket really is R2; local dev on
 * tb1 keeps the signed route.
 */

let cachedClient: S3Client | null = null;
let cachedKey = "";

export function isR2(): boolean {
  const cfg = getS4Config();
  return !!cfg && cfg.endpoint.includes("r2.cloudflarestorage.com") && cfg.bucket === "sites-public";
}

function getClient(): S3Client | null {
  const cfg = getS4Config();
  if (!cfg || !isR2()) return null;

  const key = `${cfg.endpoint}|${cfg.bucket}|${cfg.accessKeyId}`;
  if (cachedClient && cachedKey === key) return cachedClient;

  cachedClient = new S3Client({
    region: cfg.region || "auto",
    endpoint: cfg.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
  cachedKey = key;
  return cachedClient;
}

/** R2 caps SigV4 GET pre-signing at 7 days; round the expiry to a 3-day grid so
 *  the same URL comes out of every render in that window (browser cache hits). */
export function variantTtlSeconds(nowMs: number = Date.now()): number {
  const GRID = 3 * 24 * 3600;
  const now = Math.floor(nowMs / 1000);
  const boundary = Math.ceil((now + 3600) / GRID) * GRID;
  return Math.max(3600, Math.min(6 * 24 * 3600, boundary - now));
}

export async function presignMediaKey(key: string): Promise<string | null> {
  const client = getClient();
  const cfg = getS4Config();
  if (!client || !cfg) return null;

  try {
    return await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: cfg.bucket, Key: key }),
      { expiresIn: variantTtlSeconds() },
    );
  } catch {
    return null;
  }
}

/** `<…>/_web/_Export` | `<…>/_web` → `<…>/_web-variants/`; `<…>/Present` → `<…>/Present-variants/` */
export function variantsPrefixFor(prefix: string): string {
  const base = prefix.replace(/\/+$/, "").replace(/_Export$/, "").replace(/\/+$/, "");
  const stem = base.split("/").pop() ?? base;
  const parent = base.slice(0, base.length - stem.length);
  return `${parent}${stem}-variants/`;
}
