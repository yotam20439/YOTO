import type { Metadata, Viewport } from "next";

/** The admin pages are an app of their own: "Add to Home Screen" from here gives a separate admin icon that opens straight to /admin. */
export const metadata: Metadata = {
  manifest: "/admin.webmanifest",
  appleWebApp: { capable: true, title: "Yoto Admin", statusBarStyle: "default" },
  icons: { icon: [{ url: "/admin-icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/admin-touch-icon.png" },
};
export const viewport: Viewport = { themeColor: "#1d1a33" };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
