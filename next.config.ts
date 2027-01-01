import type { NextConfig } from "next";

// The photo gallery now loads its WebP variants straight from the R2 bucket
// (presigned URLs), so the bucket origin has to be allowed in img-src.
// Built from S4_ENDPOINT at build time; falls back to the production R2 host.
const mediaOrigin = (() => {
  const raw = (process.env.S4_ENDPOINT ?? "").trim();
  try {
    return raw ? new URL(raw).origin : "https://eb90e9b428f82c02f0a3699ac1e1d7a7.r2.cloudflarestorage.com";
  } catch {
    return "https://eb90e9b428f82c02f0a3699ac1e1d7a7.r2.cloudflarestorage.com";
  }
})();

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://static.cloudflareinsights.com", // unsafe-eval needed by Next.js dev/turbopack
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      `img-src 'self' data: blob: ${mediaOrigin}`,
      "media-src 'self' blob:",
      "frame-src https://www.youtube.com https://youtube.com",
      "connect-src 'self' https://kgfdriljjrpzywqotuuc.supabase.co wss://kgfdriljjrpzywqotuuc.supabase.co https://cloudflareinsights.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  images: {
    localPatterns: [
      {
        pathname: "/**",
      },
    ],
  },
  async redirects() {
    // The page was renamed Beosztás → Próbarend; keep old links and bookmarks working.
    return [
      { source: "/intern/beosztas", destination: "/intern/probarend", permanent: false },
      { source: "/intern/beosztas/:path*", destination: "/intern/probarend/:path*", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
