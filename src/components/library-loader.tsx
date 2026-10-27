"use client";

import { useEffect, useState, type ComponentType } from "react";
import { BookOpen } from "lucide-react";
import type { SceneProps } from "./library-scene";

const LOAD_DEADLINE_MS = 20_000;
const SLOW_CONNECTION_MS = 5_000;

export default function LibraryLoader(props: SceneProps) {
  const [Scene, setScene] = useState<ComponentType<SceneProps> | null>(null);
  const [failure, setFailure] = useState<"download" | "timeout" | null>(null);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const slowTimer = setTimeout(() => setSlow(true), SLOW_CONNECTION_MS);
    const deadlineTimer = setTimeout(() => {
      cancelled = true;
      clearTimeout(slowTimer);
      setFailure("timeout");
    }, LOAD_DEADLINE_MS);
    const clearTimers = () => { clearTimeout(slowTimer); clearTimeout(deadlineTimer); };
    async function load() {
      // One automatic retry; both attempts share the same overall deadline.
      for (let retry = 0; retry < 2; retry++) {
        try {
          // The export includes low-priority preload links for these dependencies.
          const module = await import(/* webpackFetchPriority: "low" */ "./library-scene");
          if (!cancelled) { clearTimers(); setScene(() => module.default); }
          return;
        } catch (error) {
          if (cancelled) return;
          if (retry === 1 || !(error instanceof Error) || error.name !== "ChunkLoadError") {
            clearTimers(); setFailure("download"); return;
          }
          await new Promise(resolve => setTimeout(resolve, 500));
          if (cancelled) return;
        }
      }
    }
    void load();
    return () => { cancelled = true; clearTimers(); };
  }, [attempt]);

  if (Scene) return <Scene {...props} />;
  return <div className="scene-loading"><div className="scene-fallback" role="status">
    <BookOpen size={32} />
    <h2>{failure === "timeout" ? "The 3D download timed out." : failure ? "The room couldn’t download." : "Opening Solibrary…"}</h2>
    <p>{failure ? "Automatic loading has stopped. Browse the collection, or retry the 3D room when you’re ready." : slow ? "The connection is slow. Your books are ready to browse while the room downloads." : "You can browse the books while the 3D room loads."}</p>
    <button className="primary-button" onClick={props.onBrowse}>Browse the collection</button>
    {failure && <button className="loading-retry" onClick={() => { setFailure(null); setSlow(false); setAttempt(value => value + 1); }}>Retry 3D download</button>}
  </div></div>;
}
