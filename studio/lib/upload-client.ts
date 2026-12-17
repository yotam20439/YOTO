/**
 * Sends one file from the browser to private storage (through /api/uploads/put), with progress.
 * Resolves with the stored path; rejects with a message to show, or an AbortError when cancelled.
 */
export function uploadFile(pathname: string, f: File | Blob, o: { contentType?: string; onProgress?: (pct: number) => void; signal?: AbortSignal } = {}): Promise<{ pathname: string }> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", `/api/uploads/put?path=${encodeURIComponent(pathname)}`);
    x.setRequestHeader("Content-Type", o.contentType || (f as File).type || "application/octet-stream");
    x.upload.onprogress = (e) => { if (e.lengthComputable) o.onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    x.onload = () => {
      let d: any = {};
      try { d = JSON.parse(x.responseText); } catch {}
      if (x.status < 300 && d.pathname) resolve({ pathname: d.pathname });
      else reject(new Error(d.error || "ההעלאה נכשלה"));
    };
    x.onerror = () => reject(new Error("ההעלאה נכשלה. בדקו את החיבור ונסו שוב."));
    x.onabort = () => reject(new DOMException("aborted", "AbortError"));
    if (o.signal) { if (o.signal.aborted) return x.abort(); o.signal.addEventListener("abort", () => x.abort()); }
    x.send(f);
  });
}
