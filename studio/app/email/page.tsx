import Ico from "@/components/Ico";

export const metadata = { title: "מיילים – Yoto Studio", robots: { index: false } };

/** Where the links in our emails land. */
export default async function EmailDone({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const done = (await searchParams).done;
  const [icon, title, body] = done === "unsub"
    ? ["check", "הוסרתם מקבלת מיילים", "לא נשלח אליכם יותר מיילים. אפשר לשנות את זה בכל רגע בהגדרות החשבון."]
    : done === "optin"
      ? ["heart", "תודה!", "נשלח מדי פעם מייל קצר, רק תזכורת או עדכון חשוב. בכל מייל יש קישור להסרה."]
      : ["warn", "הקישור לא עבד", "אפשר לשנות את העדפת המיילים בהגדרות החשבון."];
  return (
    <div className="wrap" style={{ maxWidth: 520, paddingTop: 40 }}>
      <div className="panel" style={{ textAlign: "center" }}>
        <h1><Ico n={icon} size={36} />{title}</h1>
        <p>{body}</p>
        <p><a className="btn primary" href="/account">להגדרות החשבון</a> <a className="btn ghost" href="/home">לדף הבית</a></p>
      </div>
    </div>
  );
}
