import Top from "@/components/Top";
import { Parade } from "@/components/Doodles";

export default function NotFound() {
  return (
    <>
      <Top />
      <div className="wrap">
        <div className="hero">
          <Parade names={["ybear", "cloud", "moon"]} size={58} />
          <h1>אופס, העמוד הזה לא קיים</h1>
          <p className="muted">אולי הקישור השתנה, או שהעמוד עבר למקום אחר.</p>
          <p style={{ marginTop: 18 }}><a className="btn primary" style={{ padding: "14px 26px", fontSize: 18 }} href="/">חזרה לדף הבית</a></p>
        </div>
      </div>
    </>
  );
}
