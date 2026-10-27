"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, Compass, Maximize, Minimize, Minus, Mouse, Plus, Search, ShoppingBag, SlidersHorizontal, X } from "lucide-react";
import { Book, books, money, sections } from "@/lib/books";
import BookCover from "./book-cover";
import LibraryLoader from "./library-loader";

type Cart = Record<number, number>;
type Panel = "browse" | "search" | "cart" | "help" | null;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const SIDE_LIMIT = 11.5;
const CROSSINGS = [2, 5, 8, 10];
function sideways(current: number, target: number, progress: number) {
  const next = clamp(target, -SIDE_LIMIT, SIDE_LIMIT);
  const z = 12 - progress * 88;
  const shelfBlocksCrossing = Array.from({ length: 12 }, (_, row) => row).some(row =>
    !CROSSINGS.includes(row) && Math.abs(z - (3 - row * 8)) < 1.2);
  if (!shelfBlocksCrossing) return next;
  if (current >= 7 && next < 7) return 7;
  if (current <= -7 && next > -7) return -7;
  if (Math.abs(current) <= 2.4 && Math.abs(next) > 2.4) return Math.sign(next) * 2.4;
  return next;
}

export default function Bookstore() {
  const [progress, setProgress] = useState(0);
  const [lateral, setLateral] = useState(0);
  const [active, setActive] = useState("All books");
  const [selected, setSelected] = useState<Book | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [query, setQuery] = useState("");
  const [shelfQuery, setShelfQuery] = useState("");
  const [shelfSearchFocused, setShelfSearchFocused] = useState(false);
  const [targetBookId, setTargetBookId] = useState<number | null>(null);
  const [cart, setCart] = useState<Cart>({});
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState("");
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [sort, setSort] = useState("curated");
  const [fullscreen, setFullscreen] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const look = useRef({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; lateral: number; progress: number; touch: boolean } | null>(null);
  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  const total = books.reduce((sum, book) => sum + book.price * (cart[book.id] || 0), 0);
  const currentSection = Math.min(3, Math.floor(progress * 4));
  const aisleNumber = Math.min(12, Math.floor(progress * 12) + 1);

  useEffect(() => {
    document.documentElement.dataset.solibraryReady = "true";
    window.dispatchEvent(new Event("solibrary:ready"));
    const recoveryMessage = document.getElementById("startup-recovery");
    if (recoveryMessage) recoveryMessage.hidden = true;
    try {
      const saved = localStorage.getItem("solibrary-cart") ?? localStorage.getItem("reading-room-cart");
      const stored: unknown = JSON.parse(saved || "{}");
      if (stored && typeof stored === "object" && !Array.isArray(stored)) {
        const safe: Cart = {};
        Object.entries(stored).forEach(([id, qty]) => {
          if (books.some(b => b.id === Number(id)) && typeof qty === "number" && Number.isInteger(qty) && qty > 0 && qty <= 99) safe[Number(id)] = qty;
        });
        setCart(safe);
      }
    } catch { /* Shopping still works when browser storage is unavailable. */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) {
      try { localStorage.setItem("solibrary-cart", JSON.stringify(cart)); } catch { /* Keep the bag in memory. */ }
    }
  }, [cart, loaded]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const node = scene.current;
    if (!node) return;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
         setLateral(x => sideways(x, x + (e.deltaX || e.deltaY) * scale * 0.012, progress));
      } else setProgress(p => clamp(p + e.deltaY * scale * 0.00022, 0, 1));
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
   }, [progress]);
  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    if (!panel && !selected) return;
    look.current = { x: 0, y: 0 };
    const previous = document.activeElement as HTMLElement | null;
    const modal = document.querySelector<HTMLElement>("[role=dialog]");
    const timer = setTimeout(() => modal?.querySelector<HTMLElement>("input, button")?.focus(), 30);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setPanel(null); setSelected(null); }
      if (e.key === "Tab" && modal) {
        const items = Array.from(modal.querySelectorAll<HTMLElement>('button, input, select, a[href]')).filter(el => !el.hasAttribute("disabled"));
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener("keydown", key);
    return () => { clearTimeout(timer); window.removeEventListener("keydown", key); previous?.isConnected ? previous.focus() : scene.current?.focus(); };
  }, [panel, selected]);
  useEffect(() => {
    if (panel !== "browse" || targetBookId === null) return;
    const container = rail.current;
    const card = container?.querySelector<HTMLElement>(`[data-book-id="${targetBookId}"]`);
    if (container && card) {
      container.scrollTo({ left: container.scrollLeft + card.getBoundingClientRect().left - container.getBoundingClientRect().left - (container.clientWidth - card.clientWidth) / 2 });
    }
  }, [panel, active, targetBookId]);

  function add(book: Book) {
    setCart(c => ({ ...c, [book.id]: Math.min(99, (c[book.id] || 0) + 1) }));
    setNotice(`${book.title} added to your bag`);
    setOrderPlaced(false);
  }
  function changeQty(id: number, delta: number) {
    setCart(c => {
      const next = { ...c };
      next[id] = Math.min(99, (next[id] || 0) + delta);
      if (next[id] <= 0) delete next[id];
      return next;
    });
  }
  function chooseSection(name: string) {
    setActive(name);
    setTargetBookId(null);
    const index = sections.findIndex(s => s === name);
    if (index >= 0) { setProgress(index / 4 + 0.03); setLateral(0); }
    rail.current?.scrollTo({ left: 0, behavior: "smooth" });
  }
  function openBrowse(name: string) { chooseSection(name); setPanel("browse"); }
  function goToShelf(book: Book) {
    chooseSection(book.section);
    setTargetBookId(book.id);
    setShelfSearchFocused(false);
    setShelfQuery("");
    setPanel("browse");
  }
  function closeDialog() { setSelected(null); setPanel(null); }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { setNotice("Your browser doesn’t support fullscreen. The library already fills your window."); }
  }
  const filtered = books.filter(b => active === "All books" || b.section === active).sort((a, b) => sort === "price" ? a.price - b.price : sort === "title" ? a.title.localeCompare(b.title) : a.id - b.id);
  const results = books.filter(b => `${b.title} ${b.author} ${b.section}`.toLowerCase().includes(query.toLowerCase()));
  const shelfMatches = shelfQuery.trim() ? books.filter(b => `${b.title} ${b.author}`.toLowerCase().includes(shelfQuery.trim().toLowerCase())).slice(0, 6) : [];

  return <main className="immersive-library">
    <h1 className="sr-only">Solibrary — explore a world of books</h1>
    <section className="library-shell" aria-label="Interactive three-dimensional library">
      <div ref={scene} className="library-scene" tabIndex={0}
        aria-label="3D library. Scroll to walk, move your mouse to look around, drag to move sideways. Arrow keys also navigate. Select books to see details."
        onKeyDown={e => {
          if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d", "Home"].includes(e.key)) e.preventDefault();
          if (e.key === "ArrowDown" || e.key === "w") setProgress(p => clamp(p + 0.025, 0, 1));
          if (e.key === "ArrowUp" || e.key === "s") setProgress(p => clamp(p - 0.025, 0, 1));
          if (e.key === "ArrowLeft" || e.key === "a") setLateral(x => sideways(x, x - 0.55, progress));
          if (e.key === "ArrowRight" || e.key === "d") setLateral(x => sideways(x, x + 0.55, progress));
          if (e.key === "Home") { setProgress(0); setLateral(0); look.current = { x: 0, y: 0 }; }
        }}
        onPointerDown={e => { scene.current?.focus(); drag.current = { x: e.clientX, y: e.clientY, lateral, progress, touch: e.pointerType === "touch" }; }}
        onPointerMove={e => {
          if (drag.current && (e.buttons || drag.current.touch)) {
            const gesture = drag.current;
            setLateral(x => sideways(x, gesture.lateral - (e.clientX - gesture.x) * 0.025, progress));
            if (drag.current.touch) setProgress(clamp(drag.current.progress + (drag.current.y - e.clientY) * 0.001, 0, 1));
          } else if (e.pointerType === "mouse") {
            const bounds = e.currentTarget.getBoundingClientRect();
            look.current = { x: ((e.clientX - bounds.left) / bounds.width - 0.5) * 0.9, y: ((e.clientY - bounds.top) / bounds.height - 0.5) * 0.28 };
          }
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onPointerLeave={() => { drag.current = null; look.current = { x: 0, y: 0 }; }}>
        <LibraryLoader progress={progress} lateral={lateral} look={look} onSelect={setSelected} onBrowse={() => openBrowse("All books")} />
      </div>
      <div className="scene-vignette" />
    </section>

    <header className="library-header">
      <a className="brand" href="/" aria-label="Solibrary home"><BookOpen size={28} strokeWidth={1.3} /><span>Solibrary<small>A WORLD WAITING TO BE READ</small></span></a>
      <div className="header-location"><span className="live-dot" /> INSIDE THE LIBRARY <span className="location-divider">/</span> {lateral < -7 ? "LEFT" : lateral > 7 ? "RIGHT" : "CENTRAL"} AISLE {String(aisleNumber).padStart(2, "0")}</div>
      <div className="header-actions">
        <button className="header-browse" onClick={() => openBrowse("All books")}><BookOpen size={16} />All books</button>
        <button className="icon-button" aria-label="Search books" onClick={() => setPanel("search")}><Search size={20} /></button>
        <button className="bag-button" onClick={() => { setPanel("cart"); setOrderPlaced(false); }}><ShoppingBag size={19} /><span>Your bag</span><b>{count}</b></button>
      </div>
    </header>

    <div className="environment-title"><p className="eyebrow">TAKE THE LONG WAY TO YOUR NEXT STORY</p><p className="environment-tagline">A little wandering.<br />A wonderful discovery.</p>
      <div className="shelf-search" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setShelfSearchFocused(false); }}>
        <div className="shelf-search-field"><Search size={17} aria-hidden="true" /><input aria-label="Find a book by title or author" aria-expanded={shelfSearchFocused && !!shelfQuery.trim()} aria-controls="shelf-search-results" placeholder="Find a book or author…" value={shelfQuery} onFocus={() => setShelfSearchFocused(true)} onChange={e => setShelfQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && shelfMatches.length) { e.preventDefault(); goToShelf(shelfMatches[0]); } if (e.key === "Escape") { setShelfSearchFocused(false); e.currentTarget.blur(); } }} /></div>
        {shelfSearchFocused && shelfQuery.trim() && <div className="shelf-search-results" id="shelf-search-results" role="status">{shelfMatches.length ? shelfMatches.map(book => <button key={book.id} onClick={() => goToShelf(book)}><span><strong>{book.title}</strong><small>by {book.author} · {book.section}</small></span><ArrowRight size={15} aria-hidden="true" /></button>) : <p>No matches. Try another title or author.</p>}</div>}
      </div>
    </div>
    <nav className="aisle-navigation" aria-label="Library sections">
      <span className="nav-caption">THE COLLECTIONS</span>
      {sections.map((s, i) => <button key={s} className={currentSection === i ? "active" : ""} aria-label={`Walk to ${s}`} aria-current={currentSection === i ? "location" : undefined}
        onClick={() => { setProgress(i / 4 + 0.03); setLateral(0); look.current = { x: 0, y: 0 }; }}>
        <span className="aisle-name">{s}</span><span className="aisle-index">0{i + 1}</span><i />
      </button>)}
    </nav>
    <div className="aisle-card">
      <span className="eyebrow">COLLECTION 0{currentSection + 1} / 04</span>
      <h2>{sections[currentSection]}</h2>
      <p>{["Stories that stay with you.", "A different way of seeing.", "Make room for a slower life.", "Follow your curiosity outside."][currentSection]}</p>
      <button onClick={() => openBrowse(sections[currentSection])}>Explore this shelf <ArrowRight size={16} /></button>
    </div>
    <div className="library-utilities">
      <button className="icon-button" aria-label="How to explore the library" onClick={() => setPanel("help")}><Compass size={19} /></button>
      <button className="icon-button" aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"} onClick={toggleFullscreen}>{fullscreen ? <Minimize size={18} /> : <Maximize size={18} />}</button>
    </div>

    <div className="navigation-dock">
      <div className="navigation-hint"><Mouse size={18} /><span>Scroll to walk <i /> Mouse to look</span></div>
      <div className="journey-control"><button aria-label="Return to the library entrance" onClick={() => { setProgress(0); setLateral(0); look.current = { x: 0, y: 0 }; }}>Entrance</button><input aria-label="Position in library" type="range" min="0" max="1" step="0.001" value={progress} onChange={e => setProgress(Number(e.target.value))} /><span>Go deeper <ArrowDown size={13} /></span></div>
      <div className="sideways-control"><button className="icon-button" aria-label="Walk into the left aisle" onClick={() => setLateral(x => sideways(x, x - 1.2, progress))}><ArrowLeft size={17} /></button><span>EXPLORE SIDE AISLES</span><button className="icon-button" aria-label="Walk into the right aisle" onClick={() => setLateral(x => sideways(x, x + 1.2, progress))}><ArrowRight size={17} /></button></div>
    </div>

    {notice && <div className="toast" role="status"><Check size={17} />{notice}</div>}
    {(selected || panel) && <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) closeDialog(); }}>
      <section className={`modal ${!selected && panel === "browse" ? "shelf-modal" : ""} ${!selected && panel === "cart" ? "cart-modal" : ""} ${selected ? "detail-modal" : ""}`} role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <button className="modal-close icon-button" aria-label="Close dialog" onClick={closeDialog}><X size={22} /></button>
        {selected ? <>
          <div className="detail-cover"><BookCover book={selected} /></div>
          <div className="detail-content">
            {panel === "browse" && <button className="back-to-shelf" onClick={() => setSelected(null)}><ArrowLeft size={14} />Back to the shelf</button>}
            <p className="eyebrow">{selected.section} · SOLIBRARY SELECTION</p>
            <h2 id="dialog-title">{selected.title}</h2><p className="detail-author">by {selected.author}</p>
            <span className="detail-rating">★★★★★ <span>A bookseller favorite</span></span>
            <p className="description">{selected.description}</p>
            <div className="book-specs"><span>Hardcover</span>{selected.pages > 0 && <span>{selected.pages} pages</span>}<span>{selected.year}</span></div>
            <div className="detail-purchase"><strong>{money(selected.price)}</strong><button className="primary-button" onClick={() => add(selected)}><ShoppingBag size={18} />Add to your bag</button></div>
            <p className="fine-print">Carefully chosen. Ready for your bookshelf.</p>
          </div>
        </> : panel === "browse" ? <>
          <p className="eyebrow">SOLIBRARY · TAKE A CLOSER LOOK</p><h2 id="dialog-title">A shelf for every curiosity.</h2>
          <div className="collection-bar">
            <div className="tabs" role="group" aria-label="Filter books by collection">{["All books", ...sections].map(s => <button className={active === s ? "active" : ""} key={s} onClick={() => chooseSection(s)}>{s}</button>)}</div>
            <label className="sort"><SlidersHorizontal size={15} /><select aria-label="Sort books" value={sort} onChange={e => setSort(e.target.value)}><option value="curated">Curated for you</option><option value="price">Price: low to high</option><option value="title">Title: A to Z</option></select></label>
          </div>
          <div className="book-rail" ref={rail}>{filtered.map((book, i) => <article className={`book-card${targetBookId === book.id ? " found-book" : ""}`} data-book-id={book.id} key={book.id}>
            <button className="book-display" onClick={() => setSelected(book)} aria-label={`View ${book.title} by ${book.author}`}><span className="book-tag">{i === 0 ? "STAFF PICK" : i === 2 ? "A TIMELESS CLASSIC" : ""}</span><BookCover book={book} /><span className="book-hover">Take a closer look <Plus size={15} /></span></button>
            <div className="book-meta"><span>{book.section}</span><button onClick={() => setSelected(book)}><h3>{book.title}</h3></button><p>{book.author}</p><div className="book-price"><strong>{money(book.price)}</strong><button aria-label={`Add ${book.title} to bag`} onClick={() => add(book)}><Plus size={17} /></button></div></div>
          </article>)}</div>
          <div className="rail-footer"><span>{filtered.length} books on this shelf · Scroll sideways to discover more</span><div><button aria-label="Previous books" onClick={() => rail.current?.scrollBy({ left: -500, behavior: "smooth" })}><ArrowLeft size={19} /></button><button aria-label="Next books" onClick={() => rail.current?.scrollBy({ left: 500, behavior: "smooth" })}><ArrowRight size={19} /></button></div></div>
        </> : panel === "search" ? <>
          <p className="eyebrow">FOLLOW YOUR CURIOSITY</p><h2 id="dialog-title">Find your next chapter.</h2>
          <div className="search-field"><Search size={20} /><input autoFocus aria-label="Search the Solibrary catalog" placeholder="Search by title, author, or collection…" value={query} onChange={e => setQuery(e.target.value)} /></div>
          <p className="result-count">{results.length} {results.length === 1 ? "book" : "books"} to discover</p>
          <div className="search-results">{results.map(book => <button className="search-result" key={book.id} onClick={() => { setPanel(null); setSelected(book); }}><BookCover book={book} small /><span><strong>{book.title}</strong><small>{book.author} · {book.section}</small></span><b>{money(book.price)}</b><ChevronRight size={16} /></button>)}{!results.length && <div className="empty-state"><BookOpen size={30} /><h3>No books on this shelf yet.</h3><p>Try a different title, author, or collection.</p></div>}</div>
        </> : panel === "cart" ? <>
          <p className="eyebrow">A FEW GOOD COMPANIONS</p><h2 id="dialog-title">Your book bag <span className="cart-count">{count}</span></h2>
          {orderPlaced ? <div className="empty-state"><Check size={40} /><h3>Your demo order is complete.</h3><p>Thanks for exploring Solibrary. This is a demonstration checkout; no payment was collected and no books will be shipped.</p><button className="primary-button" onClick={closeDialog}>Keep exploring <ArrowRight size={16} /></button></div>
            : count === 0 ? <div className="empty-state"><ShoppingBag size={36} /><h3>A little room for a good story.</h3><p>Your bag is empty. Browse the shelves and find something that speaks to you.</p><button className="primary-button" onClick={closeDialog}>Back to the library <ArrowRight size={16} /></button></div>
              : <><div className="cart-items">{books.filter(b => cart[b.id]).map(book => <div className="cart-item" key={book.id}><BookCover book={book} small /><div><h3>{book.title}</h3><p>{book.author}</p><div className="quantity"><button aria-label={`Remove one ${book.title}`} onClick={() => changeQty(book.id, -1)}><Minus size={13} /></button><span>{cart[book.id]}</span><button aria-label={`Add one ${book.title}`} onClick={() => changeQty(book.id, 1)} disabled={cart[book.id] >= 99}><Plus size={13} /></button></div></div><strong>{money(book.price * cart[book.id])}</strong></div>)}</div><div className="cart-summary"><div><span>Subtotal</span><strong>{money(total)}</strong></div><p>Demo store · Shipping and payment are not connected.</p><button className="primary-button" onClick={() => { setCart({}); setOrderPlaced(true); }}>Complete demo order <ArrowRight size={17} /></button></div></>}
        </> : <>
          <p className="eyebrow">WELCOME TO SOLIBRARY</p><h2 id="dialog-title">The whole world is a library.</h2>
          <p className="description">Twelve aisles, four collections, and thousands of books. Take your time, look around, and follow the shelves to your next story. Everything happens right here, inside the library.</p>
          <div className="help-grid"><div><Mouse /><h3>Walk through the aisles</h3><p>Scroll to walk forward or back. On touchscreens, swipe up or down. The journey slider and collection markers take you directly to a section.</p></div><div><Compass /><h3>Explore the side aisles</h3><p>Walk left or right through the openings in the shelves with a horizontal trackpad scroll, shift-scroll, drag, or the arrow buttons. Each side has another aisle of books to explore.</p></div><div><BookOpen /><h3>Pull out a book</h3><p>Click books in the 3D room to open their details. “Explore this shelf” opens a sideways collection over the library. Search finds any title or author.</p></div><div><ShoppingBag /><h3>Keep your discoveries</h3><p>Your bag stays saved on this browser. Checkout is a demo. With the room focused, use arrow keys or WASD to move and Home to return to the entrance.</p></div></div>
          <button className="primary-button" onClick={closeDialog}>Let’s get a little lost <ArrowRight size={17} /></button>
        </>}
      </section>
    </div>}
  </main>;
}
