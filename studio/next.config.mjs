/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@resvg/resvg-js", "@electric-sql/pglite", "ffmpeg-static", "pg", "geoip-country"],
  // the studio mixes voice, music and waves with ffmpeg on the server: the binary must ship with those routes
  outputFileTracingIncludes: {
    "/api/admin/studio/**": ["./node_modules/ffmpeg-static/ffmpeg"],
  },
  // browser protections on every page: no framing by other sites, no type guessing, a short referrer,
  // HTTPS only, and only the device features the site uses (the microphone, for recordings on invite links)
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)" },
      ],
    }];
  },
};
export default nextConfig;
