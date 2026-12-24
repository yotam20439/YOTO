export type YAccount = { email: string; via: "google" | "apple" | "password" | null };

/** The connected Yoto account: its email, and how one signs in to it (the same email can have more than one account). */
export default function YotoAccountName({ a }: { a: YAccount }) {
  return (
    <>
      <b dir="ltr" translate="no" style={{ overflowWrap: "anywhere" }}>{a.email}</b>
      {a.via && <span>{a.via === "google" ? " (דרך Google)" : a.via === "apple" ? " (דרך Apple)" : " (עם סיסמה)"}</span>}
    </>
  );
}
