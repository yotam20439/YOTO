/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@resvg/resvg-js", "@electric-sql/pglite", "ffmpeg-static"],
  // the studio mixes voice, music and waves with ffmpeg on the server: the binary must ship with those routes
  outputFileTracingIncludes: {
    "/api/admin/studio/**": ["./node_modules/ffmpeg-static/ffmpeg"],
  },
};
export default nextConfig;
