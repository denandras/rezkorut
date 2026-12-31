import type { Metadata } from "next";
import BottomNav from "@/components/bottom-nav";
import MediaGallery from "@/components/media-gallery";
import { GetObjectCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { getMediaTokenSecret, getS4Config } from "@/lib/s4-config";
import { createMediaAccessToken } from "@/lib/media-access-token";
import { isR2, presignMediaKey, variantsPrefixFor } from "@/lib/media-public-url";

export const metadata: Metadata = {
  title: "Média – Réz körút",
  description: "A Réz körút rézfúvós szeptett fotógalériája.",
  openGraph: {
    title: "Média – Réz körút",
    description: "A Réz körút rézfúvós szeptett fotógalériája.",
    url: "https://rezkorut.hu/media",
    // Page-level openGraph replaces the layout's — restate the site image here.
    images: [{ url: "/hero.jpg", width: 2048, height: 1365, alt: "Réz körút – média" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Média – Réz körút",
    description: "A Réz körút rézfúvós szeptett fotógalériája.",
    images: ["/hero.jpg"],
  },
};

export const dynamic = "force-dynamic";

export type MediaItem = {
  id: string;
  /** Lightbox image: a 1600 px WebP, never the multi-MB original. */
  viewUrl: string;
  /** Gallery tile: 800 px WebP (480 px on phones via `tileSrcSet`). */
  tileUrl: string;
  tileSrcSet: string;
  /** Download stays the untouched original. */
  downloadUrl: string;
  /** Filename offered on download: `Réz körút.001.Fotós.jpg`. */
  downloadName: string;
  /** Intrinsic size from the S3 dimension manifest — lets the tile reserve the
   *  exact frame before the image arrives (no reflow while loading). */
  width?: number;
  height?: number;
  /** Capture date (EXIF, ISO) from the manifest — the gallery's sort key. */
  taken?: string;
  lastModified?: string;
  /** Photographer name parsed from a `Name.number.jpg` filename, if any. */
  credit?: string;
};

/** Written by ~/.hermes/scripts/gallery_media_index.py (ranged GET + exiftool):
 *  key -> {w, h, taken}. `taken` is empty for originals without EXIF. */
const DIMENSIONS_KEY = "_media-index.json";

type ManifestEntry = { w?: number; h?: number; taken?: string };

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif"]);
/** Token/URL must be stable for days, not hours: Vercel caches file+thumb
 *  responses by FULL URL, so a drifting exp invalidates origin each load.
 *  Pinned to a fixed 30-day epoch window — the token itself is deterministic
 *  (see lib/media-access-token.ts), so every visitor for the whole window
 *  requests the exact same URLs and hits the edge cache. */
const TOKEN_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const mediaTokenExpiry = () => (Math.floor(Date.now() / TOKEN_WINDOW_MS) + 2) * TOKEN_WINDOW_MS;

function isImageKey(key: string) {
  const ext = key.split(".").pop()?.toLowerCase();
  return !!ext && IMAGE_EXTENSIONS.has(ext);
}

/**
 * Photographer credit from a `Name.number.jpg` filename.
 *
 * Convention: a file whose basename begins with a person's name followed by a
 * dot (`Rombai Péter.2733.jpg`) credits that person. Only real names qualify —
 * at least two capitalised words, letters only — so machine names
 * (`DSCF6150.jpg`, `26-11-25 13-17-02 0239.jpg`) never produce a credit.
 */
const PERSON_NAME_RE = /^\p{Lu}[\p{L}'’.-]*(?: \p{Lu}[\p{L}'’.-]*)+$/u;

function photographerFromKey(key: string): string | undefined {
  const base = key.split("/").pop() ?? "";
  const dot = base.indexOf(".");
  if (dot <= 0) return undefined;
  const candidate = base.slice(0, dot).trim();
  if (!candidate || candidate.length > 60) return undefined;
  return PERSON_NAME_RE.test(candidate) ? candidate : undefined;
}

/** Read the manifest. Missing/unreadable is not fatal — tiles then fall back to
 *  a neutral frame, and photos sort by upload time instead of capture date. */
async function getManifest(client: S3Client, bucket: string, prefix: string) {
  try {
    const object = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: `${prefix}/${DIMENSIONS_KEY}` }),
    );
    const raw = await object.Body?.transformToString();
    const parsed = raw ? JSON.parse(raw) : null;
    return (parsed?.items ?? {}) as Record<string, ManifestEntry>;
  } catch {
    return {} as Record<string, ManifestEntry>;
  }
}

/** Newest photo first by CAPTURE date. Object LastModified is not a date: any
 *  rename re-upload moves old photos to the top (that is the bug this fixes).
 *  Photos without an EXIF date go after every dated one, newest upload first
 *  among themselves — never on top of the gallery. */
function captureTime(entry: ManifestEntry | undefined, lastModified: number) {
  const taken = entry?.taken ? Date.parse(entry.taken) : NaN;
  return Number.isFinite(taken) ? taken : Number.NEGATIVE_INFINITY;
}

async function getS3MediaItems(): Promise<MediaItem[]> {
  const cfg = getS4Config();
  const tokenSecret = getMediaTokenSecret();
  if (!cfg || !tokenSecret) return [];

  const client = new S3Client({
    endpoint: cfg.endpoint,
    region: cfg.region,
    forcePathStyle: true,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });

  // Collect keys with LastModified so we can sort fresh-to-old
  const entries: Array<{ key: string; lastModified: number }> = [];
  let token: string | undefined;

  do {
    const list = await client.send(
      new ListObjectsV2Command({
        Bucket: cfg.bucket,
        Prefix: cfg.prefix,
        ContinuationToken: token,
        MaxKeys: 500,
      }),
    );

    for (const obj of list.Contents ?? []) {
      if (!obj.Key) continue;
      if (!isImageKey(obj.Key)) continue;
      entries.push({
        key: obj.Key,
        lastModified: obj.LastModified?.getTime() ?? 0,
      });
    }

    token = list.IsTruncated ? list.NextContinuationToken : undefined;
  } while (token);

  const manifest = await getManifest(client, cfg.bucket, cfg.prefix.replace(/\/+$/, ""));

  // Newest CAPTURE first. Sorting by S3 LastModified instead means every rename
  // re-upload jumps its photos to the top of the gallery — the bug the owner
  // saw. Undated originals fall to the end (captureTime = -Infinity), newest
  // upload first among themselves, so the order stays deterministic.
  entries.sort((a, b) => {
    const delta = captureTime(manifest[b.key], b.lastModified) - captureTime(manifest[a.key], a.lastModified);
    if (delta !== 0) return delta;
    return b.lastModified - a.lastModified;
  });

  // Download name = `Réz körút.<ordinal>.<Photographer>.<ext>` (plain
  // `Réz körút.<ordinal>.<ext>` when nobody is credited). Ensemble first so every
  // downloaded photo sorts together in the visitor's Downloads folder; the
  // original file name stays inside the encrypted token payload only.
  const digits = Math.max(3, String(entries.length).length);
  const ENSEMBLE = "Réz körút";

  const variantsPrefix = variantsPrefixFor(cfg.prefix);

  return Promise.all(
    entries.map(async (entry, index) => {
    const ext = (entry.key.split(".").pop() ?? "jpg").toLowerCase();
    const ordinal = String(index + 1).padStart(digits, "0");
    const credit = photographerFromKey(entry.key);
    const stem = `${ENSEMBLE}.${ordinal}`;
    const safeName = credit ? `${stem}.${credit}.${ext}` : `${stem}.${ext}`;
    const accessToken = createMediaAccessToken(
      { key: entry.key, name: safeName, exp: mediaTokenExpiry() },
      tokenSecret,
    );
    const encodedToken = encodeURIComponent(accessToken);
    const info = manifest[entry.key];
    // Views and tiles: on R2 the browser fetches the pre-built WebP variants
    // straight from the bucket (no Vercel bytes); otherwise the thumb route
    // keeps serving them. The download link always uses the original file.
    const sourceStem = (entry.key.split("/").pop() ?? "").replace(/\.[^.]+$/, "");
    const presigned = new Map<number, string | null>();
    for (const w of [480, 800, 1600]) {
      presigned.set(w, isR2() ? await presignMediaKey(`${variantsPrefix}${sourceStem}-${w}.webp`) : null);
    }
    const thumb = (w: number) => presigned.get(w) ?? `/api/media/thumb?token=${encodedToken}&w=${w}`;
    return {
      id: `${index}`,
      viewUrl: thumb(1600),
      tileUrl: thumb(800),
      tileSrcSet: [480, 800, 1600].map((w) => `${thumb(w)} ${w}w`).join(", "),
      downloadUrl: `/api/media/file?token=${encodedToken}&download=1`,
      downloadName: safeName,
      width: info?.w,
      height: info?.h,
      taken: info?.taken || undefined,
      lastModified: entry.lastModified ? new Date(entry.lastModified).toISOString() : undefined,
      credit,
    };
    }),
  );
}

export default async function MediaPage() {
  const mediaConfigured = !!getS4Config() && !!getMediaTokenSecret();
  const s3Items = mediaConfigured ? await getS3MediaItems() : [];
  const emptyMessage = mediaConfigured
    ? "A galéria jelenleg üres."
    : "A galéria átmenetileg nem elérhető.";

  return (
    <div className="flex min-h-screen flex-col bg-background-dark text-neutral-100">
      <header className="sticky top-0 z-50 border-b border-neutral-border bg-background-dark/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-center px-6 md:px-8">
          <h1 className="font-display text-lg font-bold tracking-tight uppercase">Média</h1>
        </div>
      </header>

      <main className="flex-1 pb-24">
        <div className="px-6 pt-10 md:px-12">
          <MediaGallery items={s3Items} emptyMessage={emptyMessage} />
        </div>
      </main>

      <BottomNav active="media" />
    </div>
  );
}