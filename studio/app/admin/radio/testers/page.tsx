import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import Top from "@/components/Top";
import RadioTesters from "@/components/RadioTesters";

export const dynamic = "force-dynamic";
export const metadata = { title: "בודקי הרדיו – Myostudio", robots: { index: false, follow: false } };

export default async function Testers() {
  const u = await currentUser();
  if (!u) redirect("/?next=/admin/radio/testers");
  if (!isAdmin(u.email)) notFound();
  return (<><Top name={u.name} /><div className="wrap admin" style={{ maxWidth: 900 }}><p className="small"><a href="/admin">← לאדמין</a></p><RadioTesters /></div></>);
}
