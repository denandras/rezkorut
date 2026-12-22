import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { getMediaTokenSecret, getS4Config } from "@/lib/s4-config";
import { verifyMediaAccessToken } from "@/lib/media-access-token";

/**
 * Resized view of a /media photo.
 *
 * The gallery tiles and the lightbox used to load the ORIGINAL file: 56 photos
 * of ~1 MB each (worst 4 MB, originals are 6240×4160), i.e. ~58 MB for one
 * scroll-through — minutes on a slow connection. This route hands the browser a
 * 480/800/1600 px WebP of the same photo instead (~20/50/200 KB), so the page
 * weighs a few MB while the download button keeps serving the untouched
 * original.
 *
 * Cache shape is the same contract as /api/media/file: tokens are pinned to a
 * fixed 7-day epoch window by the page, and the response is edge-cached for
 * 8 days, so one origin pull per photo+width per week. Requested widths snap to
 * a small ladder so the cache cannot be flooded with arbitrary sizes.
 */

export const maxDuration = 60;

const MIN_WIDTH = 320;
const MAX_WIDTH = 2400;
/** Allowed widths. A request for any other value snaps up to the next step. */
const WIDTH_LADDER = [320, 480, 800, 1200, 1600, 2400];
const QUALITY = 78;

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif"]);

function snapWidth(raw: string | null) {
  const wanted = Number.parseInt(raw ?? "800", 10);
  const value = Number.isFinite(wanted) ? wanted : 800;
  const clamped = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, value));
  return WIDTH_LADDER.find((step) => step >= clamped) ?? MAX_WIDTH;
}

function isAllowedPrefixKey(key: string, prefix: string) {
  const normalizedPrefix = prefix.replace(/^\/+/, "");
  if (!normalizedPrefix) return false;
  if (normalizedPrefix.endsWith("/")) return key.startsWith(normalizedPrefix);
  return key === normalizedPrefix || key.startsWith(`${normalizedPrefix}/`);
}

function isSupportedMediaKey(key: string) {
  const ext = key.split(".").pop()?.toLowerCase();
  return !!ext && IMAGE_EXTENSIONS.has(ext);
}

export async function GET(request: Request) {
  const cfg = getS4Config();
  const tokenSecret = getMediaTokenSecret();

  if (!cfg || !tokenSecret) {
    return new Response("Media service unavailable", { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token");
  if (!token) return new Response("Missing token", { status: 400 });

  const payload = verifyMediaAccessToken(token, tokenSecret);
  if (!payload) return new Response("Invalid or expired token", { status: 403 });

  const key = payload.key;
  if (!isAllowedPrefixKey(key, cfg.prefix)) {
    return new Response("Forbidden key prefix", { status: 403 });
  }
  if (!isSupportedMediaKey(key)) {
    return new Response("Unsupported media type", { status: 400 });
  }

  const width = snapWidth(searchParams.get("w"));

  const client = new S3Client({
    endpoint: cfg.endpoint,
    region: cfg.region,
    forcePathStyle: true,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });

  try {
    const output = await client.send(
      new GetObjectCommand({ Bucket: cfg.bucket, Key: key }),
    );
    if (!output.Body) return new Response("File not found", { status: 404 });

    const source = Buffer.from(await output.Body.transformToByteArray());

    const thumb = await sharp(source, { failOn: "none" })
      .rotate() // apply EXIF orientation, like the intern kepek thumb route
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: QUALITY, effort: 4 })
      .toBuffer();

    return new Response(new Uint8Array(thumb), {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(thumb.byteLength),
        // The token pins key + expiry, so a URL's bytes never change: the
        // browser and the CDN can hold it for good. Tokens are minted per
        // 30-day window, so a rotated URL is a fresh key anyway.
        "Cache-Control": "public, max-age=31536000, immutable",
        "CDN-Cache-Control":
          "public, s-maxage=2678400, stale-while-revalidate=86400",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Failed to resize image", { status: 502 });
  }
}
