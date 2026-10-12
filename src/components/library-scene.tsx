"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { Component, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Book, books, sections } from "@/lib/books";

const ROWS = 12;
const SPACING = 8;
const TRAVEL = 88;
type SceneProps = { progress: number; lateral: number; look: RefObject<{ x: number; y: number }>; onSelect: (b: Book) => void; onBrowse: () => void };
const collectionForRow = (row: number) => sections[Math.min(3, Math.floor(row / 3))];

function spineTexture() {
  const canvas = document.createElement("canvas"); canvas.width = 128; canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 128, 512);
  ctx.fillStyle = "#59544b";
  for (const y of [25, 30, 430, 435]) ctx.fillRect(12, y, 104, 3);
  ctx.save(); ctx.translate(64, 250); ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center"; ctx.font = "22px Georgia"; ctx.fillText("S O L I B R A R Y", 0, 0); ctx.restore();
  ctx.textAlign = "center"; ctx.font = "16px Georgia"; ctx.fillText("S", 64, 470);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

function woodTexture() {
  const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#73503a"; ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 180; i++) {
    ctx.strokeStyle = `rgba(${i % 2 ? "37,21,12" : "205,165,112"},${0.04 + (i % 7) * 0.015})`;
    ctx.lineWidth = 1 + i % 3; ctx.beginPath();
    const x = (i * 37) % 256; ctx.moveTo(x, 0); ctx.bezierCurveTo(x + 9, 140, x - 6, 360, x + 3, 512); ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; return texture;
}

function bookTexture(book: Book, spine = false) {
  const canvas = document.createElement("canvas"); canvas.width = spine ? 128 : 512; canvas.height = 768;
  const ctx = canvas.getContext("2d")!; const w = canvas.width;
  ctx.fillStyle = book.color; ctx.fillRect(0, 0, w, 768);
  ctx.strokeStyle = book.ink; ctx.globalAlpha = 0.4; ctx.strokeRect(12, 18, w - 24, 732); ctx.globalAlpha = 1;
  ctx.fillStyle = book.ink; ctx.textAlign = "center";
  if (spine) {
    ctx.save(); ctx.translate(w / 2, 340); ctx.rotate(-Math.PI / 2); ctx.font = "28px Georgia"; ctx.fillText(book.title, 0, 0, 490); ctx.restore();
    ctx.font = "18px Georgia"; ctx.fillText("SOL", w / 2, 710);
  } else {
    ctx.font = "18px sans-serif"; ctx.fillText("SOLIBRARY EDITIONS", w / 2, 65);
    ctx.font = "48px Georgia";
    const words = book.title.split(" "); let line = ""; const lines: string[] = [];
    words.forEach(word => { if (ctx.measureText(`${line} ${word}`).width > 400 && line) { lines.push(line); line = word; } else line = `${line} ${word}`.trim(); }); lines.push(line);
    lines.forEach((text, i) => ctx.fillText(text, w / 2, 180 + i * 58));
    ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w / 2, 455, 88, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(w / 2, 455, 67, 0, Math.PI * 2); ctx.stroke();
    ctx.font = "25px Georgia"; ctx.fillText(book.author, w / 2, 690, 440);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

function DisplayBook({ book, position, onSelect, facing = false }: { book: Book; position: [number, number, number]; onSelect: (b: Book) => void; facing?: boolean }) {
  const ref = useRef<THREE.Group>(null); const [hovered, setHovered] = useState(false);
  const textures = useMemo(() => [bookTexture(book), bookTexture(book, true)], [book]);
  useEffect(() => () => textures.forEach(t => t.dispose()), [textures]);
  useFrame((_, dt) => { if (ref.current) ref.current.position.z = THREE.MathUtils.damp(ref.current.position.z, position[2] + (hovered ? 0.25 : 0), 8, dt); });
  return <group ref={ref} position={position} rotation={[0, facing ? -0.1 : Math.PI / 2, 0]}>
    <mesh onClick={e => { e.stopPropagation(); if (e.delta < 6) onSelect(book); }} onPointerOver={e => { e.stopPropagation(); setHovered(true); }} onPointerOut={() => setHovered(false)}>
      <boxGeometry args={[0.73, 1.12, 0.16]} />
      <meshStandardMaterial attach="material-0" color="#e6dfcc" />
      <meshStandardMaterial attach="material-1" map={textures[1]} />
      <meshStandardMaterial attach="material-2" color="#e6dfcc" />
      <meshStandardMaterial attach="material-3" color="#e6dfcc" />
      <meshStandardMaterial attach="material-4" map={textures[0]} roughness={0.8} />
      <meshStandardMaterial attach="material-5" color={book.color} />
    </mesh>
  </group>;
}

function BackgroundBooks({ onSelect }: { onSelect: (b: Book) => void }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const texture = useMemo(spineTexture, []);
  const catalog = useRef<Book[]>([]);
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => {
    if (!ref.current) return;
    const dummy = new THREE.Object3D(); let i = 0;
    for (let row = 0; row < ROWS; row++) for (const side of [-1, 1]) for (let shelf = 0; shelf < 5; shelf++) for (let b = 0; b < 22; b++) {
      const hash = (b * 17 + shelf * 31 + row * 23 + (side + 1) * 11);
      const collection = books.filter(book => book.section === collectionForRow(row));
      const book = collection[hash % collection.length];
      catalog.current[i] = book;
      const height = 0.76 + (hash % 9) * 0.043;
      dummy.position.set(side * 4.7 - 1.77 + b * 0.167, 0.3 + shelf * 1.3 + height / 2, 3 - row * 8 - 0.05);
      dummy.scale.set(0.11 + (hash % 3) * 0.013, height, 0.57);
      dummy.rotation.z = b % 11 === 0 ? 0.07 : 0; dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix); ref.current.setColorAt(i, new THREE.Color(book.color)); i++;
    }
    ref.current.instanceMatrix.needsUpdate = true; if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, []);
  return <instancedMesh ref={ref} args={[undefined, undefined, ROWS * 220]} onClick={e => {
    if (e.delta < 6 && e.instanceId !== undefined) { e.stopPropagation(); onSelect(catalog.current[e.instanceId]); }
  }}><boxGeometry /><meshStandardMaterial map={texture} roughness={0.88} /></instancedMesh>;
}

function Shelves({ onSelect }: { onSelect: (b: Book) => void }) {
  const texture = useMemo(woodTexture, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return <>
    {Array.from({ length: ROWS }, (_, row) => [-1, 1].map(side => <group key={`${row}-${side}`} position={[side * 4.7, 0, 3 - row * SPACING]}>
      <mesh position={[0, 3.4, -0.5]}><boxGeometry args={[4.05, 6.9, 0.12]} /><meshStandardMaterial map={texture} color="#9d8063" /></mesh>
      {[-2, 2].map(x => <mesh key={x} position={[x, 3.45, 0]}><boxGeometry args={[0.18, 7.1, 1.35]} /><meshStandardMaterial map={texture} /></mesh>)}
      {Array.from({ length: 6 }, (_, s) => <group key={s} position={[0, 0.24 + s * 1.3, 0]}>
        <mesh><boxGeometry args={[4.1, 0.15, 1.3]} /><meshStandardMaterial map={texture} /></mesh>
        <mesh position={[0, 0.04, 0.66]}><boxGeometry args={[3.76, 0.022, 0.016]} /><meshStandardMaterial color="#d9b982" emissive="#c29255" emissiveIntensity={0.4} /></mesh>
      </group>)}
      <mesh position={[0, 7.15, 0]}><boxGeometry args={[4.28, 0.23, 1.5]} /><meshStandardMaterial map={texture} /></mesh>
      <Html position={[0, 6.87, 0.72]} transform distanceFactor={7} zIndexRange={[2, 1]} style={{ pointerEvents: "none" }}><div className="shelf-sign">{collectionForRow(row)} <span>{String(row + 1).padStart(2, "0")}</span></div></Html>
      {books.filter(b => b.section === collectionForRow(row)).filter((_, i) => side < 0 ? i % 2 === 0 : i % 2 === 1).slice(0, 3).map((book, j) => <DisplayBook key={book.id} book={book} facing position={[-1.1 + j * 1.05, 3.44, 0.72]} onSelect={onSelect} />)}
    </group>))}
    <BackgroundBooks onSelect={onSelect} />
  </>;
}

function Room({ progress, lateral, look, onSelect }: SceneProps) {
  const direction = useRef({ x: 0, y: 0 });
  useFrame(({ camera }, dt) => {
    camera.position.x = THREE.MathUtils.damp(camera.position.x, lateral, 4, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, 12 - progress * TRAVEL, 3, dt);
    direction.current.x = THREE.MathUtils.damp(direction.current.x, look.current.x, 4, dt);
    direction.current.y = THREE.MathUtils.damp(direction.current.y, look.current.y, 4, dt);
    camera.lookAt(camera.position.x + Math.sin(direction.current.x) * 14, 3.15 - direction.current.y * 14, camera.position.z - Math.cos(direction.current.x) * 14);
  });
  return <>
    <color attach="background" args={["#c5bda9"]} /><fog attach="fog" args={["#cec7b6", 28, 105]} />
    <ambientLight intensity={0.7} /><hemisphereLight args={["#fff3d4", "#695743", 1.2]} />
    <directionalLight position={[0, 12, 10]} intensity={1.7} color="#fff2d7" />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, -40]}><planeGeometry args={[40, 140]} /><meshStandardMaterial color="#a59b87" roughness={0.85} /></mesh>
    {Array.from({ length: 65 }, (_, i) => <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 20 - i * 2]}><planeGeometry args={[22, 0.016]} /><meshStandardMaterial color="#827967" /></mesh>)}
    {[-2.55, 2.55].map(x => <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.008, -40]}><planeGeometry args={[0.035, 140]} /><meshStandardMaterial color="#c6ad78" /></mesh>)}
    <mesh position={[0, 9, -40]}><boxGeometry args={[28, 0.2, 140]} /><meshStandardMaterial color="#d8cfbb" /></mesh>
    {Array.from({ length: ROWS + 1 }, (_, i) => <group key={i} position={[0, 8.65, 6 - i * SPACING]}>
      <mesh><boxGeometry args={[3, 0.12, 1.6]} /><meshStandardMaterial color="#ffedcc" emissive="#ffdeb0" emissiveIntensity={1.5} /></mesh>
      <pointLight position={[0, -1, 0]} color="#ffe0aa" intensity={22} distance={13} decay={2} />
    </group>)}
    {[-10, 10].map(x => <mesh key={x} position={[x, 4.5, -40]}><boxGeometry args={[0.2, 9, 140]} /><meshStandardMaterial color="#b9af99" /></mesh>)}
    <mesh position={[0, 4.4, -100]}><boxGeometry args={[20, 9, 0.3]} /><meshStandardMaterial color="#d8cfb9" /></mesh>
    <mesh position={[0, 4.5, -99.8]}><planeGeometry args={[3.5, 6]} /><meshStandardMaterial color="#fff3d3" emissive="#fff0cc" emissiveIntensity={1} /></mesh>
    <Html position={[0, 7.5, -99.6]} transform distanceFactor={8} zIndexRange={[2, 1]} style={{ pointerEvents: "none" }}><div className="end-sign">Solibrary<span>THERE IS ALWAYS ANOTHER STORY</span></div></Html>
    <Shelves onSelect={onSelect} />
  </>;
}

function SceneFallback({ onBrowse }: { onBrowse: () => void }) {
  return <div className="scene-loading"><div className="scene-fallback"><h2>Welcome to Solibrary.</h2><p>Your browser can’t open the 3D room. Every story is still available in the collection.</p><button className="primary-button" onClick={onBrowse}>Browse the collection</button></div></div>;
}

class SceneBoundary extends Component<{ children: ReactNode; onBrowse: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <SceneFallback onBrowse={this.props.onBrowse} /> : this.props.children; }
}

export default function LibraryScene(props: SceneProps) {
  return <SceneBoundary onBrowse={props.onBrowse}><Canvas fallback={<SceneFallback onBrowse={props.onBrowse} />} camera={{ position: [0, 3.25, 12], fov: 62 }} dpr={[1, 1.6]} gl={{ antialias: true, powerPreference: "high-performance" }}><Room {...props} /></Canvas></SceneBoundary>;
}
