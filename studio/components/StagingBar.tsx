/** Shown only on the test site: what this is, and how its changes go live. */
export default function StagingBar() {
  if (process.env.VERCEL_ENV !== "preview") return null;
  return (
    <div className="stagingbar" translate="no">
      <span><b>🧪 סביבת בדיקות</b> · אותם נתונים כמו באתר החי, בלי התראות ובלי פרסומים · <a href="https://stud-yo.vercel.app" target="_blank" rel="noreferrer">לאתר החי</a></span>
    </div>
  );
}
