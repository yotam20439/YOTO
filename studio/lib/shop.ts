import { q, one } from "./db";

/**
 * The affiliate page (/shop): Yoto players, cards, accessories and more, each with the admin's affiliate link.
 * Everything lives in settings 'shop' as JSON, edited at /admin/shop. While `open` is false only admins see the page.
 * Links go through /go/<id>, which counts the click and sends the visitor on.
 */
export type ShopItem = { id: string; name: string; blurb: string; price: string; url: string; img: string; cat: string; store: string; on: boolean };
export type Shop = { open: boolean; items: ShopItem[] };
export const CATS = [
  { id: "players", label: "נגנים" },
  { id: "cards", label: "כרטיסים" },
  { id: "gear", label: "אביזרים" },
  { id: "more", label: "עוד דברים שאנחנו אוהבים" },
];

export async function getShop(): Promise<Shop> {
  const r = await one("select v from settings where k='shop'").catch(() => null);
  try { const s = JSON.parse(r?.v || ""); return { open: !!s.open, items: Array.isArray(s.items) ? s.items : [] }; } catch { return { open: false, items: [] }; }
}

const clip = (v: any, n: number) => String(v ?? "").trim().slice(0, n);
export function cleanShop(b: any): Shop | string {
  const items: ShopItem[] = [];
  for (const it of Array.isArray(b?.items) ? b.items.slice(0, 200) : []) {
    const x: ShopItem = {
      id: /^[a-z0-9]{4,16}$/.test(it?.id) ? it.id : Math.random().toString(36).slice(2, 10),
      name: clip(it?.name, 80), blurb: clip(it?.blurb, 300), price: clip(it?.price, 30), url: clip(it?.url, 800),
      img: clip(it?.img, 800), cat: CATS.some((c) => c.id === it?.cat) ? it.cat : "more", store: clip(it?.store, 40), on: it?.on !== false,
    };
    if (!x.name) return "לכל מוצר צריך שם";
    if (x.url && !/^https:\/\//.test(x.url)) return `הקישור של "${x.name}" צריך להתחיל ב-https://`;
    if (x.img && !/^https:\/\//.test(x.img)) return `התמונה של "${x.name}" צריכה להיות כתובת https://`;
    items.push(x);
  }
  return { open: !!b?.open, items };
}
export async function saveShop(s: Shop) {
  await q("insert into settings(k,v,updated_at) values('shop',$1,$2) on conflict (k) do update set v=$1, updated_at=$2", [JSON.stringify(s), Date.now()]);
}

/** Clicks per item, counted by /go/<id>. */
export async function shopClicks(): Promise<Record<string, number>> {
  const rows = await q("select k, v from kv where k like 'shopclick_%'").catch(() => []);
  return Object.fromEntries(rows.map((r: any) => [String(r.k).slice(10), Number(r.v) || 0]));
}
export async function countClick(id: string) {
  await q("insert into kv(k,v) values($1,1) on conflict (k) do update set v=kv.v+1", [`shopclick_${id}`.slice(0, 80)]).catch(() => {});
}
