"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { Component, type ReactNode, type RefObject, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Book, books, sections } from "@/lib/books";

const ROWS = 12;
const SPACING = 8;
const TRAVEL = 88;
// Gaps in the inner shelves connect the central aisle to both side aisles.
export const CROSSINGS = [2, 5, 8, 10];
export const SIDE_AISLE = 9.4;
export type SceneProps = { progress: number; lateral: number; heading: RefObject<number>; look: RefObject<{ x: number; y: number }>; onSelect: (b: Book) => void; onBrowse: () => void };
const collectionForRow = (row: number) => sections[Math.min(3, Math.floor(row / 3))];
// Fill each level differently: full, partial, split into groups, or empty.
function hasBook(row: number, side: number, lane: number, shelf: number, slot: number) {
  const pattern = (row * 3 + (side + 1) * 2 + lane * 5 + shelf * 2) % 7;
  switch (pattern) {
    case 0: return true;
    case 1: return slot < 15;
    case 2: return slot >= 8;
    case 3: return slot < 7 || slot >= 15;
    case 4: return false;
    case 5: return slot >= 4 && slot < 17;
    default: return slot < 7 || (slot >= 12 && slot < 18);
  }
}

// Both faces use the same shelf layout, with outward-facing book spines.
const shelfCatalog = (() => {
  const bySection = sections.map(section => books.filter(book => book.section === section));
  const nextBook = sections.map(() => 0);
  const shelves = [];
  for (let row = 0; row < ROWS; row++) for (const side of [-1, 1]) for (const lane of [0, 1]) {
    if (lane === 0 && CROSSINGS.includes(row)) continue;
    const sectionIndex = Math.min(3, Math.floor(row / 3));
    const collection = bySection[sectionIndex];
    const placements = [];
    for (let shelf = 0; shelf < 5; shelf++) for (let slot = 0; slot < 22; slot++) {
      if (!hasBook(row, side, lane, shelf, slot)) continue;
      placements.push({ shelf, slot, book: collection[nextBook[sectionIndex]++ % collection.length] });
    }
    shelves.push({ row, side, lane, placements });
  }
  return shelves;
})();

function spineTexture() {
  // A single atlas keeps all shelf books in one draw call, with a label per title.
  const width = 64, height = 256;
  const columns = Math.ceil(Math.sqrt((books.length + 1) * 4));
  const canvas = document.createElement("canvas");
  canvas.width = columns * width; canvas.height = Math.ceil((books.length + 1) / columns) * height;
  const ctx = canvas.getContext("2d")!;
  const regions = new Map<number, [number, number, number, number]>();
  books.forEach((book, index) => {
    const x = (index % columns) * width, y = Math.floor(index / columns) * height;
    ctx.fillStyle = book.color; ctx.fillRect(x, y, width, height);
    ctx.fillStyle = book.ink;
    for (const line of [12, 16, height - 16, height - 12]) ctx.fillRect(x + 8, y + line, width - 16, 1);
    ctx.save(); ctx.translate(x + width / 2, y + height / 2); ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "bold 20px Georgia"; ctx.fillText(book.title, 0, -8, height - 48);
    ctx.font = "12px Arial"; ctx.fillText(book.author, 0, 13, height - 48);
    ctx.restore();
    // Inset UVs to keep adjacent labels from bleeding into one another.
    regions.set(book.id, [(x + 2) / canvas.width, 1 - (y + height - 2) / canvas.height, (width - 4) / canvas.width, (height - 4) / canvas.height]);
  });
  // Shared paper edges, used only for the inset page block, never the covers.
  const pageX = (books.length % columns) * width, pageY = Math.floor(books.length / columns) * height;
  ctx.fillStyle = "#e7dec8"; ctx.fillRect(pageX, pageY, width, height);
  for (let x = 3; x < width; x += 3) {
    ctx.fillStyle = x % 2 ? "#c6bca6" : "#d3cab6";
    ctx.fillRect(pageX + x, pageY, 1, height);
  }
  const pageRegion = new THREE.Vector4((pageX + 2) / canvas.width, 1 - (pageY + height - 2) / canvas.height, (width - 4) / canvas.width, (height - 4) / canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter;
  return { texture, regions, pageRegion };
}

function bookGeometry(spineUvs: Float32Array) {
  // Thin covers overhang an inset page block. Merge the parts so all books
  // still share one instanced mesh and one material.
  const parts = [
    { size: [0.055, 1, 1], position: [-0.4725, 0, 0], surface: 0 },
    { size: [0.055, 1, 1], position: [0.4725, 0, 0], surface: 0 },
    { size: [1, 1, 0.08], position: [0, 0, 0.46], surface: 1 },
    { size: [0.89, 0.94, 0.9], position: [0, 0, -0.03], surface: 2 },
  ].map(({ size, position, surface }) => {
    const part = new THREE.BoxGeometry(size[0], size[1], size[2]);
    part.translate(position[0], position[1], position[2]);
    const normals = part.getAttribute("normal");
    const surfaces = new Float32Array(normals.count);
    for (let i = 0; i < normals.count; i++) surfaces[i] = surface === 1 ? (normals.getZ(i) > 0.5 ? 1 : 0) : surface;
    part.setAttribute("bookSurface", new THREE.BufferAttribute(surfaces, 1));
    return part;
  });
  const geometry = mergeGeometries(parts)!;
  parts.forEach(part => part.dispose());
  geometry.setAttribute("spineUvRect", new THREE.InstancedBufferAttribute(spineUvs, 4));
  return geometry;
}

function shelfLabelTexture(row: number) {
  const canvas = document.createElement("canvas"); canvas.width = 1024; canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#eee4c9"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#b7a886"; ctx.lineWidth = 4; ctx.strokeRect(5, 5, 1014, 118);
  ctx.fillStyle = "#564831"; ctx.textBaseline = "middle";
  ctx.font = "48px Georgia"; ctx.fillText(collectionForRow(row), 45, 65, 790);
  ctx.font = "38px Arial"; ctx.textAlign = "right"; ctx.fillText(String(row + 1).padStart(2, "0"), 978, 65);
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

function BackgroundBooks({ onSelect }: { onSelect: (b: Book) => void }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const { texture, regions, pageRegion } = useMemo(spineTexture, []);
  const spineUvs = useMemo(() => new Float32Array(ROWS * 880 * 4), []);
  const geometry = useMemo(() => bookGeometry(spineUvs), [spineUvs]);
  const catalog = useRef<Book[]>([]);
  const hovered = useRef<number | null>(null);
  useEffect(() => () => { texture.dispose(); geometry.dispose(); document.body.style.cursor = ""; }, [texture, geometry]);
  function highlight(instanceId: number | null) {
    const mesh = ref.current;
    if (!mesh || hovered.current === instanceId) return;
    if (hovered.current !== null) mesh.setColorAt(hovered.current, new THREE.Color("#ffffff"));
    hovered.current = instanceId;
    if (instanceId !== null) mesh.setColorAt(instanceId, new THREE.Color().setRGB(1.3, 1.3, 1.3));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    document.body.style.cursor = instanceId === null ? "" : "pointer";
  }
  useLayoutEffect(() => {
    if (!ref.current) return;
    const dummy = new THREE.Object3D(), white = new THREE.Color("#ffffff"); let i = 0;
    for (const { row, side, lane, placements } of shelfCatalog) {
      for (const face of [1, -1]) for (const { shelf, slot: b, book } of placements) {
        const hash = (b * 17 + shelf * 31 + row * 23 + (side + 1) * 11 + lane * 13);
        catalog.current[i] = book;
        spineUvs.set(regions.get(book.id)!, i * 4);
        const height = 0.76 + (hash % 9) * 0.043;
        // The spines must sit in front of the shelf lip to receive pointer hits.
        dummy.position.set(side * (4.7 + lane * SIDE_AISLE) + face * (-1.77 + b * 0.167), 0.3 + shelf * 1.3 + height / 2, 3 - row * SPACING + face * 0.48);
        dummy.scale.set(0.11 + (hash % 3) * 0.013, height, 0.57);
        dummy.rotation.set(0, face === 1 ? 0 : Math.PI, (b + row + lane) % 11 === 0 ? (side < 0 ? 0.07 : -0.07) : 0); dummy.updateMatrix();
        ref.current.setMatrixAt(i, dummy.matrix); ref.current.setColorAt(i, white); i++;
      }
    }
    ref.current.count = i;
    ref.current.instanceMatrix.needsUpdate = true; if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    ref.current.geometry.getAttribute("spineUvRect").needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [regions, spineUvs]);
  return <instancedMesh ref={ref} args={[undefined, undefined, ROWS * 880]}
    onClick={e => { if (e.instanceId !== undefined && e.delta < 6) { e.stopPropagation(); onSelect(catalog.current[e.instanceId]); } }}
    onPointerMove={e => { e.stopPropagation(); highlight(e.instanceId ?? null); }}
    onPointerOut={() => highlight(null)}>
    <primitive object={geometry} attach="geometry" />
    <meshStandardMaterial map={texture} roughness={0.88} customProgramCacheKey={() => "solibrary-book-pages"} onBeforeCompile={shader => {
      shader.uniforms.pageUvRect = { value: pageRegion };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 spineUvRect;\nattribute float bookSurface;\nuniform vec4 pageUvRect;")
        .replace("#include <uv_vertex>", `#include <uv_vertex>
          #ifdef USE_MAP
            if (bookSurface > 1.5) {
              vMapUv = vMapUv * pageUvRect.zw + pageUvRect.xy;
            } else if (bookSurface > 0.5) {
              vMapUv = vMapUv * spineUvRect.zw + spineUvRect.xy;
            } else {
              vMapUv = spineUvRect.xy + spineUvRect.zw * vec2(0.04, 0.5);
            }
          #endif`);
    }} />
  </instancedMesh>;
}

function ReadingChair({ material }: { material: THREE.MeshStandardMaterial }) {
  return <group>
    <mesh position={[0, 0.92, 0]} material={material}><boxGeometry args={[0.86, 0.14, 0.86]} /></mesh>
    {[-0.32, 0.32].flatMap(x => [-0.32, 0.32].map(z => <mesh key={`${x}-${z}`} position={[x, 0.44, z]} material={material}><boxGeometry args={[0.12, 0.88, 0.12]} /></mesh>))}
    {[-0.32, 0.32].map(x => <mesh key={x} position={[x, 1.48, 0.35]} material={material}><boxGeometry args={[0.12, 1.08, 0.12]} /></mesh>)}
    <mesh position={[0, 1.91, 0.35]} material={material}><boxGeometry args={[0.86, 0.17, 0.14]} /></mesh>
    {[-0.2, 0, 0.2].map(x => <mesh key={x} position={[x, 1.49, 0.35]} material={material}><boxGeometry args={[0.1, 0.69, 0.1]} /></mesh>)}
    <mesh position={[0, 0.42, 0]} material={material}><boxGeometry args={[0.68, 0.09, 0.09]} /></mesh>
  </group>;
}

function ReadingDesks({ texture }: { texture: THREE.Texture }) {
  const material = useMemo(() => new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85 }), [texture]);
  useEffect(() => () => material.dispose(), [material]);
  return <group>
    {[0, 1, 2].flatMap(row => [-1, 1].map(side => <group key={`${row}-${side}`} position={[side * 4.7, 0, 7.5 + row * 5.5]}>
      <mesh position={[0, 1.72, 0]} material={material}><boxGeometry args={[2.9, 0.18, 1.65]} /></mesh>
      {[-1.23, 1.23].flatMap(x => [-0.59, 0.59].map(z => <mesh key={`${x}-${z}`} position={[x, 0.82, z]} material={material}><boxGeometry args={[0.17, 1.64, 0.17]} /></mesh>))}
      {[-0.62, 0.62].map(z => <mesh key={z} position={[0, 1.48, z]} material={material}><boxGeometry args={[2.6, 0.3, 0.12]} /></mesh>)}
      {[-1.26, 1.26].map(x => <mesh key={x} position={[x, 1.48, 0]} material={material}><boxGeometry args={[0.12, 0.3, 1.25]} /></mesh>)}
      {[-0.73, 0.73].flatMap(x => [-1, 1].map(face => <group key={`${x}-${face}`} position={[x, 0, face * 1.38]} rotation={[0, face === 1 ? 0 : Math.PI, 0]}><ReadingChair material={material} /></group>))}
    </group>))}
  </group>;
}

function Shelves({ onSelect }: { onSelect: (b: Book) => void }) {
  const texture = useMemo(woodTexture, []);
  const labels = useMemo(() => Array.from({ length: ROWS }, (_, row) => shelfLabelTexture(row)), []);
  useEffect(() => () => { texture.dispose(); labels.forEach(label => label.dispose()); }, [texture, labels]);
  return <>
    {shelfCatalog.map(shelf => { const { row, side, lane } = shelf; return <group key={`${row}-${side}-${lane}`} position={[side * (4.7 + lane * SIDE_AISLE), 0, 3 - row * SPACING]}>
      <mesh position={[0, 3.5, 0]}><boxGeometry args={[4.1, 7.1, 0.12]} /><meshStandardMaterial map={texture} color="#9d8063" /></mesh>
      {[-2, 2].map(x => <mesh key={x} position={[x, 3.45, 0]}><boxGeometry args={[0.18, 7.1, 1.35]} /><meshStandardMaterial map={texture} /></mesh>)}
      {Array.from({ length: 6 }, (_, s) => <group key={s} position={[0, 0.24 + s * 1.3, 0]}>
        <mesh><boxGeometry args={[4.1, 0.15, 1.3]} /><meshStandardMaterial map={texture} /></mesh>
        {[-1, 1].map(face => <mesh key={face} position={[0, 0.04, face * 0.66]}><boxGeometry args={[3.76, 0.022, 0.016]} /><meshStandardMaterial color="#d9b982" emissive="#c29255" emissiveIntensity={0.4} /></mesh>)}
      </group>)}
      <mesh position={[0, 7.15, 0]}><boxGeometry args={[4.28, 0.23, 1.5]} /><meshStandardMaterial map={texture} /></mesh>
      {[-1, 1].map(face => <mesh key={face} position={[0, 6.87, face * 0.78]} rotation={[0, face === 1 ? 0 : Math.PI, 0]}><planeGeometry args={[3.45, 0.44]} /><meshBasicMaterial map={labels[row]} /></mesh>)}
    </group>; })}
    <BackgroundBooks onSelect={onSelect} />
    <ReadingDesks texture={texture} />
  </>;
}

function ReadingRoomQuote() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2048; canvas.height = 768;
    const ctx = canvas.getContext("2d")!;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#57422f";
    ctx.font = "italic 144px Georgia, 'Times New Roman', serif";
    ctx.fillText("So many books,", 1024, 290);
    ctx.fillText("so little time.", 1024, 470);
    ctx.strokeStyle = "#92754d";
    ctx.lineWidth = 2;
    for (const y of [140, 620]) {
      ctx.beginPath(); ctx.moveTo(710, y); ctx.lineTo(980, y);
      ctx.moveTo(1068, y); ctx.lineTo(1338, y); ctx.stroke();
      ctx.save(); ctx.translate(1024, y); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#92754d"; ctx.fillRect(-7, -7, 14, 14); ctx.restore();
    }
    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    return result;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return <group>
    <mesh position={[0, 4.5, 28]}><boxGeometry args={[40, 9, 0.2]} /><meshStandardMaterial color="#d8cfb9" /></mesh>
    <mesh position={[0, 5.1, 27.88]} rotation={[0, Math.PI, 0]}>
      <planeGeometry args={[16, 6]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  </group>;
}

function Room({ progress, lateral, heading, look, onSelect }: SceneProps) {
  const direction = useRef({ x: 0, y: 0 });
  useFrame(({ camera }, dt) => {
    camera.position.x = THREE.MathUtils.damp(camera.position.x, lateral, 4, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, 12 - progress * TRAVEL, 3, dt);
    direction.current.x = THREE.MathUtils.damp(direction.current.x, heading.current + look.current.x, 4, dt);
    direction.current.y = THREE.MathUtils.damp(direction.current.y, look.current.y, 4, dt);
    camera.lookAt(camera.position.x + Math.sin(direction.current.x) * 14, 3.15 - direction.current.y * 14, camera.position.z - Math.cos(direction.current.x) * 14);
  });
  return <>
    <color attach="background" args={["#c5bda9"]} /><fog attach="fog" args={["#cec7b6", 28, 105]} />
    <ambientLight intensity={0.7} /><hemisphereLight args={["#fff3d4", "#695743", 1.2]} />
    <directionalLight position={[0, 12, 10]} intensity={1.7} color="#fff2d7" />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, -40]}><planeGeometry args={[42, 140]} /><meshStandardMaterial color="#a59b87" roughness={0.85} /></mesh>
    {Array.from({ length: 65 }, (_, i) => [-SIDE_AISLE, 0, SIDE_AISLE].map(x => <mesh key={`${i}-${x}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.002, 20 - i * 2]}><planeGeometry args={[4.8, 0.016]} /><meshStandardMaterial color="#827967" /></mesh>))}
    {[-11.95, -6.85, -2.55, 2.55, 6.85, 11.95].map(x => <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.008, -40]}><planeGeometry args={[0.035, 140]} /><meshStandardMaterial color="#c6ad78" /></mesh>)}
    <mesh position={[0, 9, -40]}><boxGeometry args={[42, 0.2, 140]} /><meshStandardMaterial color="#d8cfbb" /></mesh>
    {Array.from({ length: ROWS + 1 }, (_, i) => [-SIDE_AISLE, 0, SIDE_AISLE].map(x => <group key={`${i}-${x}`} position={[x, 8.65, 6 - i * SPACING]}>
      <mesh><boxGeometry args={[3, 0.12, 1.6]} /><meshStandardMaterial color="#ffedcc" emissive="#ffdeb0" emissiveIntensity={1.5} /></mesh>
      {i % 3 === 0 && <pointLight position={[0, -1, 0]} color="#ffe0aa" intensity={27} distance={22} decay={2} />}
    </group>))}
    {[-20, 20].map(x => <mesh key={x} position={[x, 4.5, -40]}><boxGeometry args={[0.2, 9, 140]} /><meshStandardMaterial color="#b9af99" /></mesh>)}
    <mesh position={[0, 4.4, -100]}><boxGeometry args={[40, 9, 0.3]} /><meshStandardMaterial color="#d8cfb9" /></mesh>
    <mesh position={[0, 4.5, -99.8]}><planeGeometry args={[3.5, 6]} /><meshStandardMaterial color="#fff3d3" emissive="#fff0cc" emissiveIntensity={1} /></mesh>
    <Html position={[0, 7.5, -99.6]} transform occlude distanceFactor={8} zIndexRange={[2, 1]} style={{ pointerEvents: "none" }}><div className="end-sign">Solibrary<span>THERE IS ALWAYS ANOTHER STORY</span></div></Html>
    {CROSSINGS.flatMap(row => [-1, 1].map(side => <group key={`${row}-${side}`} position={[side * 4.7, 8.2, 3 - row * SPACING]}>
      <mesh><boxGeometry args={[4, 0.9, 0.13]} /><meshStandardMaterial color="#e1d2b1" /></mesh>
      <Html position={[0, 0, 0.09]} transform occlude distanceFactor={7} zIndexRange={[2, 1]} style={{ pointerEvents: "none" }}><div className="crossing-sign">{side < 0 ? "← LEFT AISLE" : "RIGHT AISLE →"}</div></Html>
    </group>))}
    <Shelves onSelect={onSelect} />
    <ReadingRoomQuote />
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
  return <SceneBoundary onBrowse={props.onBrowse}><Canvas fallback={<SceneFallback onBrowse={props.onBrowse} />} camera={{ position: [0, 3.25, 12], fov: 62 }} dpr={[1, 1.3]} gl={{ antialias: true, powerPreference: "high-performance" }}><Room {...props} /></Canvas></SceneBoundary>;
}
