import { q } from "@/lib/db";
import { isNewPartner, type Partner } from "@/lib/partners";

/** A strip for each podcast whose creator shares it with the site: cover, name, creator, and a link to its page. */
export default async function PodStrips({ partners, about = false }: { partners: Partner[]; about?: boolean }) {
  const covers = new Map((await q("select id, updated_at from library where id = any($1::text[]) and not hidden", [partners.map((p) => p.entryId).filter(Boolean)]).catch(() => [])).map((r: any) => [r.id, r.updated_at]));
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {partners.map((p) => (
        <a key={p.slug} href={`/podcasts/${p.slug}`} className="panel podstrip" style={{ margin: 0 }}>
          {p.entryId && covers.has(p.entryId) && <img src={`/api/img/library/${p.entryId}?v=${covers.get(p.entryId)}`} alt={`כריכה: ${p.name}`} />}
          <span className="podtext">
            <b translate="no">{p.name}{isNewPartner(p) && <span className="newmark">חדש!</span>}</b>
            <span className="muted small">מאת {p.by} · פודקאסט לילדים, ופרקים חדשים מתעדכנים לבד</span>
            {about && <span className="small podabout">{p.about[0]}</span>}
          </span>
          <span className="btn primary small">לעמוד הפודקאסט ←</span>
        </a>
      ))}
    </div>
  );
}
