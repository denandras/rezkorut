"use client";

import { useEffect, useState } from "react";
import { IconDownload } from "@/components/icons";

type MediaItem = {
  id: string;
  viewUrl: string;
  /** Resized tile variants; `viewUrl` is used when an item has none. */
  tileUrl?: string;
  tileSrcSet?: string;
  downloadUrl: string;
  /** Real filename offered on download (`Fotós Neve.2733.jpg`). */
  downloadName?: string;
  /** Intrinsic size from the S3 dimension manifest; the tile reserves this
   *  exact frame before the image arrives so nothing reflows while loading. */
  width?: number;
  height?: number;
  /** Photographer name parsed from a `Name.number.jpg` filename, if any. */
  credit?: string;
};

type MediaGalleryProps = {
  items: MediaItem[];
  emptyMessage?: string;
};

/**
 * Calm progressive loading with a pre-reserved frame.
 *
 * The old version laid every tile out at 4:3 and corrected the ratio on image
 * load — inside a CSS-columns masonry that resize re-flowed EVERY column, so
 * photos hopped around while the page filled in ("staggering" load). Now the
 * aspect ratio comes from the server (dimension manifest) and never changes:
 * layout is final at first paint, images only fade in on top of their own
 * frame. Images with no manifest entry get a neutral frame with
 * object-contain, which also never resizes the layout.
 */
export default function MediaGallery({
  items,
  emptyMessage = "A galéria jelenleg üres.",
}: MediaGalleryProps) {
  const [loadedIds, setLoadedIds] = useState<Record<string, boolean>>({});
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [lightboxItem, setLightboxItem] = useState<MediaItem | null>(null);

  // Lightbox keyboard
  useEffect(() => {
    if (!lightboxItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxItem(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxItem]);

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-border bg-neutral-dark/40 p-6 text-sm text-neutral-300">
        {emptyMessage}
      </div>
    );
  }

  // Hydration safety net: an <img> that finished loading BEFORE React hydrated
  // never fires onLoad, so it kept its placeholder and the tile stayed at
  // opacity 0 with no credit/download button (the "half-broken" look). Mark
  // every already-complete image on mount.
  useEffect(() => {
    const sweep = () => {
      const loaded: Record<string, boolean> = {};
      const failed: Record<string, boolean> = {};
      document.querySelectorAll<HTMLImageElement>("img[data-media-tile]").forEach((el) => {
        const id = el.dataset.mediaTile;
        if (!id) return;
        if (el.complete && el.naturalWidth > 0) loaded[id] = true;
        else if (el.complete && el.naturalWidth === 0) failed[id] = true;
      });
      if (Object.keys(loaded).length) setLoadedIds((prev) => ({ ...loaded, ...prev }));
      if (Object.keys(failed).length) setFailedIds((prev) => ({ ...failed, ...prev }));
    };
    sweep();
    const t = window.setTimeout(sweep, 300);
    return () => window.clearTimeout(t);
  }, [items]);

  return (
    <>
      <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
        {items.map((item, index) => {
          const isLoaded = !!loadedIds[item.id];
          const hasFailed = !!failedIds[item.id];
          const hasSize = !!item.width && !!item.height;
          const ratio = hasSize ? `${item.width} / ${item.height}` : "4 / 3";

          return (
            <div key={item.id} className="mb-4 break-inside-avoid">
              <article
                className="group relative overflow-hidden rounded-xl border border-neutral-border bg-[#0f2a1a]"
                onClick={() => isLoaded && setLightboxItem(item)}
                style={{ cursor: isLoaded ? "pointer" : "default" }}
              >
                {/* Frame is final before the image loads: ratio from the server,
                    one persistent <img> that only crossfades. */}
                <div className="relative w-full" style={{ aspectRatio: ratio }}>
                  {hasFailed ? (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <p className="text-sm text-neutral-500">Nem sikerült betölteni.</p>
                    </div>
                  ) : (
                    <img
                      src={item.tileUrl ?? item.viewUrl}
                      srcSet={item.tileSrcSet}
                      sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 30vw"
                      data-media-tile={item.id}
                      alt={item.credit ? `Fotó: ${item.credit} – Réz körút` : `Rézkörút – ${index + 1}`}
                      width={item.width}
                      height={item.height}
                      loading={index < 6 ? "eager" : "lazy"}
                      decoding="async"
                      draggable={false}
                      onLoad={() =>
                        setLoadedIds((prev) =>
                          prev[item.id] ? prev : { ...prev, [item.id]: true },
                        )
                      }
                      onError={() =>
                        setFailedIds((prev) =>
                          prev[item.id] ? prev : { ...prev, [item.id]: true },
                        )
                      }
                      className={`absolute inset-0 h-full w-full ${
                        hasSize ? "object-cover" : "object-contain"
                      } transition-opacity duration-300 ease-out ${
                        isLoaded ? "opacity-100" : "opacity-0"
                      }`}
                    />
                  )}
                  {isLoaded && item.credit && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 pb-2 pt-10">
                      <p className="text-[11px] font-medium tracking-wide text-primary/90">
                        Fotó: {item.credit}
                      </p>
                    </div>
                  )}
                  {isLoaded && (
                    <a
                      href={item.downloadUrl}
                      download={item.downloadName ?? true}
                      onClick={(e) => e.stopPropagation()}
                      className="absolute top-3 right-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-primary/30 bg-background-dark/70 px-2.5 py-2 text-xs font-semibold text-primary backdrop-blur-sm transition-all duration-200 hover:bg-background-dark/85 opacity-0 pointer-events-none md:group-hover:pointer-events-auto md:group-hover:opacity-100 max-md:opacity-100 max-md:pointer-events-auto"
                      aria-label={item.downloadName ? `Letöltés – ${item.downloadName}` : "Letöltés"}
                      title="Letöltés"
                    >
                      <IconDownload className="size-3.5" />
                    </a>
                  )}
                </div>
              </article>
            </div>
          );
        })}
      </div>

      {lightboxItem && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={() => setLightboxItem(null)}
        >
          <div className="relative max-h-[90dvh] w-full max-w-5xl overflow-hidden rounded-xl">
            <img
              src={lightboxItem.viewUrl}
              alt={lightboxItem.credit ? `Fotó: ${lightboxItem.credit} – Réz körút` : "Réz körút"}
              loading="eager"
              className="h-auto max-h-[90dvh] w-full object-contain"
              style={{ borderRadius: "0.75rem" }}
            />
            {lightboxItem.credit && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-5 pb-3 pt-12">
                <p className="text-xs font-medium tracking-wide text-primary/90">
                  Fotó: {lightboxItem.credit}
                </p>
              </div>
            )}
          </div>
          <button
            className="absolute right-4 top-4 flex size-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
            onClick={() => setLightboxItem(null)}
            aria-label="Bezárás"
          >
            ×
          </button>
        </div>
      )}
    </>
  );
}
