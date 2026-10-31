"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Compass } from "lucide-react";

type Direction = { x: number; y: number };
const RADIUS = 32;

export default function LibraryJoystick({ onNavigate, onReset, disabled }: { onNavigate: (x: number, y: number, dt: number) => void; onReset: () => void; disabled: boolean }) {
  const [offset, setOffset] = useState<Direction>({ x: 0, y: 0 });
  const direction = useRef<Direction>({ x: 0, y: 0 });
  const pointer = useRef<number | null>(null);
  const navigate = useRef(onNavigate);
  navigate.current = onNavigate;

  function stop() {
    pointer.current = null;
    direction.current = { x: 0, y: 0 };
    setOffset({ x: 0, y: 0 });
  }

  useEffect(() => {
    if (disabled) return;
    let frame: number;
    let previous = 0;
    const tick = (time: number) => {
      const dt = previous ? Math.min((time - previous) / 1000, 0.05) : 0;
      previous = time;
      const { x, y } = direction.current;
      if (x || y) navigate.current(x, y, dt);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    window.addEventListener("blur", stop);
    const visibility = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", visibility);
      stop();
    };
  }, [disabled]);

  function move(e: PointerEvent<HTMLButtonElement>) {
    if (pointer.current !== e.pointerId) return;
    const bounds = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - bounds.left - bounds.width / 2;
    const y = e.clientY - bounds.top - bounds.height / 2;
    const distance = Math.hypot(x, y);
    const scale = distance > RADIUS ? RADIUS / distance : 1;
    setOffset({ x: x * scale, y: y * scale });
    direction.current = distance < 6 ? { x: 0, y: 0 } : { x: x * scale / RADIUS, y: y * scale / RADIUS };
  }

  return <div className="joystick-control">
    <p id="joystick-help">Drag to walk & turn · Double-click to return</p>
    <button type="button" className="library-joystick" aria-label="Library movement joystick" aria-describedby="joystick-help" disabled={disabled}
      onPointerDown={e => {
        if (pointer.current !== null || e.button !== 0) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onBlur={stop}
      onDoubleClick={onReset}
      onKeyDown={e => {
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d", "Home"].includes(e.key)) {
          e.preventDefault();
          if (e.key === "Home") { stop(); onReset(); return; }
          const x = ["ArrowLeft", "a"].includes(e.key) ? -1 : ["ArrowRight", "d"].includes(e.key) ? 1 : 0;
          const y = ["ArrowUp", "w"].includes(e.key) ? -1 : ["ArrowDown", "s"].includes(e.key) ? 1 : 0;
          direction.current = { x, y };
          setOffset({ x: x * RADIUS, y: y * RADIUS });
        }
      }} onKeyUp={stop}>
      <span className="joystick-directions" aria-hidden="true"><span>↑</span><span>↶</span><span>↷</span><span>↓</span></span>
      <span className="joystick-thumb" style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}><Compass size={24} aria-hidden="true" /></span>
    </button>
  </div>;
}
