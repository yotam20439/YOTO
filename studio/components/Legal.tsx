/** The privacy and terms pages: plain sections, in the page's language (written, not machine-translated). */
export type Sec = { h: string; p?: string[]; li?: [string, string][] };
export default function Legal({ title, updated, intro, secs, lang }: { title: string; updated: string; intro: string; secs: Sec[]; lang: "he" | "en" }) {
  return (
    <div className="wrap legal" translate="no" style={{ maxWidth: 760 }}>
      <h1>{title}</h1>
      <p className="muted small">{updated}</p>
      <p>{intro}</p>
      {secs.map((s, i) => (
        <section key={i} className="panel">
          <h2 className="h3">{s.h}</h2>
          {s.p?.map((t, j) => <p key={j}>{t}</p>)}
          {s.li && <ul>{s.li.map(([b, t], j) => <li key={j}><b>{b}</b>{lang === "he" ? " – " : " – "}{t}</li>)}</ul>}
        </section>
      ))}
    </div>
  );
}
