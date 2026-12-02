"use client";
export default function Top({ name, admin }: { name?: string; admin?: boolean }) {
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    location.href = "/";
  }
  return (
    <div className="top">
      <a className="logo" href={name ? "/home" : "/"}><span className="dot"><img src="/api/img/icon/radio" alt="" /></span> <span className="wordmark">Yoto <b>Studio</b></span></a>
      {!name && <a className="btn ghost small navlink" href="/library">📚 ספריית כרטיסים</a>}
      {name && (
        <div className="row small">
          <a className="btn ghost" style={{ padding: "6px 12px" }} href="/library">📚 ספרייה</a>
          {admin && <a className="btn ghost" style={{ padding: "6px 12px" }} href="/admin">📊 סטטיסטיקות</a>}
          <span className="muted">שלום, {name}</span>
          <button className="btn ghost" style={{ padding: "6px 12px" }} onClick={logout}>יציאה</button>
        </div>
      )}
    </div>
  );
}
