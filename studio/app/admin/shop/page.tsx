import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import Top from "@/components/Top";
import ShopAdmin from "@/components/ShopAdmin";

export const dynamic = "force-dynamic";
export const metadata = { title: "ניהול ההמלצות – אדמין", robots: { index: false, follow: false } };

/** Admin: the affiliate page's products and whether it's open to everyone. */
export default async function ShopAdminPage() {
  const u = await currentUser();
  if (!u) redirect("/?next=/admin/shop");
  if (!isAdmin(u.email)) notFound();
  return (
    <>
      <Top name={u.name} />
      <div className="wrap admin">
        <p style={{ margin: "0 0 6px" }}><a href="/admin">→ חזרה לאדמין</a></p>
        <h1>ניהול ההמלצות 🔒</h1>
        <ShopAdmin />
      </div>
    </>
  );
}
