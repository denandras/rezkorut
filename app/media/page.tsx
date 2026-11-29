import type { Metadata } from "next";
import BottomNav from "@/components/bottom-nav";
import MediaGallery from "@/components/media-gallery";
import { ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { getMediaTokenSecret, getS4Config } from "@/lib/s4-config";
import { createMediaAccessToken } from "@/lib/media-access-token";

export const metadata: Metadata = {
  title: "Média – Réz körút",
  description: "A Réz körút rézfúvós szeptett fotógalériája.",
  openGraph: {
    title: "Média – Réz körút",
    description: "A Réz körút rézfúvós szeptett fotógalériája.",
    url: "https://rezkorut.hu/media",
  },
  twitter: {
    card: "summary_large_image",
    title: "Média – Réz körút",
    description: "A Réz körút rézfúvós szeptett fotógalériája.",
  },
};

export const dynamic = "force-dynamic";

export type MediaItem = {
  id: string;
  viewUrl: string;
  downloadUrl: string;
  lastModified?: string;
  /** Photographer name parsed from a `Name.number.jpg` filename, if any. */
  credit?: string;
};

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif"]);
/** Token/URL must be stable for days, not hours: Vercel caches file+thumb
 *  responses by FULL URL, so a drifting exp invalidates origin each load.
 *  Pin to a fixed 7-day epoch window identical to the intern kepek routes. */
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const mediaTokenExpiry = () => (Math.floor(Date.now() / WEEK_MS) + 2) * WEEK_MS;

function isImageKey(key: string) {
  const ext = key.split(".").pop()?.toLowerCase();
  return !!ext && IMAGE_EXTENSIONS.has(ext);
}

function fileExtension(key: string) {
  return key.split(".").pop()?.toLowerCase() ?? "jpg";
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

  // Sort by lastModified descending (fresh to old)
  entries.sort((a, b) => b.lastModified - a.lastModified);

  return entries.map((entry, index) => {
    const ext = fileExtension(entry.key);
    const ordinal = String(index + 1).padStart(3, "0");
    const safeName = `rezkorut-media-${ordinal}.${ext}`;
    const accessToken = createMediaAccessToken(
      { key: entry.key, name: safeName, exp: mediaTokenExpiry() },
      tokenSecret,
    );
    const encodedToken = encodeURIComponent(accessToken);
    return {
      id: `${index}`,
      viewUrl: `/api/media/file?token=${encodedToken}`,
      downloadUrl: `/api/media/file?token=${encodedToken}&download=1`,
      lastModified: entry.lastModified ? new Date(entry.lastModified).toISOString() : undefined,
      credit: photographerFromKey(entry.key),
    };
  });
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