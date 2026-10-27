"use client";

import { useEffect, useState, type ComponentType } from "react";
import { BookOpen } from "lucide-react";
import type { SceneProps } from "./library-scene";

export default function LibraryLoader(props: SceneProps) {
  const [Scene, setScene] = useState<ComponentType<SceneProps> | null>(null);
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const slowTimer = setTimeout(() => { if (!cancelled) setSlow(true); }, 15000);
    async function load() {
      for (let retry = 0; retry < 3; retry++) {
        try {
          const module = await import("./library-scene");
          if (!cancelled) { setScene(() => module.default); clearTimeout(slowTimer); }
          return;
        } catch {
          if (cancelled) return;
          if (retry === 2) { setFailed(true); clearTimeout(slowTimer); return; }
          await new Promise(resolve => setTimeout(resolve, 500 * (retry + 1)));
          if (cancelled) return;
        }
      }
    }
    void load();
    return () => { cancelled = true; clearTimeout(slowTimer); };
  }, [attempt]);

  if (Scene) return <Scene {...props} />;
  return <div className="scene-loading"><div className="scene-fallback" role="status">
    <BookOpen size={32} />
    <h2>{failed ? "The room couldn’t download." : "Opening Solibrary…"}</h2>
    <p>{failed || slow ? "Your connection is taking longer than expected. You can still search and browse the collection." : "You can browse the books while the 3D room loads."}</p>
    <button className="primary-button" onClick={props.onBrowse}>Browse the collection</button>
    {failed && <button className="loading-retry" onClick={() => { setFailed(false); setSlow(false); setAttempt(value => value + 1); }}>Retry 3D download</button>}
    {slow && !failed && <button className="loading-retry" onClick={() => window.location.reload()}>Reload page</button>}
  </div></div>;
}
