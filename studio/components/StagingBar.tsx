/** Shown only on the test site: what this is, and how its changes go live. */
export default function StagingBar() {
  if (process.env.VERCEL_ENV !== "preview" && !(process.env.RAILWAY_ENVIRONMENT && process.env.SITE_LIVE !== "1")) return null;
  return (
    <div className="stagingbar" translate="no">
      <span><b>🧪 סביבת בדיקות</b> · עותק נפרד של הנתונים: מה שתשנה כאן לא יגיע לאתר החי · בלי התראות · <a href="https://stud-yo.vercel.app" target="_blank" rel="noreferrer">לאתר החי</a></span>
    </div>
  );
}
