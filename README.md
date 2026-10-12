# Solibrary

A full-window Next.js library you explore by scrolling and moving your mouse. The entire application lives inside the 3D environment: search, shelves, book details, and shopping open as overlays without leaving the room. Built with TypeScript, React Three Fiber, Three.js, and custom CSS.

## Run locally

```sh
npm install
npm run dev
```

Open http://localhost:3000. For production, use `npm run build` and `npm start`.

## Explore

- Scroll to walk through twelve aisles and four collections, with 2,640 instanced shelf books.
- Move your mouse to look around. Drag horizontally, shift-scroll, or use horizontal trackpad gestures to move along the shelves.
- On mobile, swipe vertically to walk and horizontally to move sideways.
- Focus the library and use arrow keys or WASD, use the journey slider, or jump directly to a collection. Home returns to the entrance.
- Select any shelf book to open its details. Both featured books and instanced spines map to the catalog.
- “All books” and “Explore this shelf” open a horizontal shelf over the room, with category filters and sorting. Search covers all 24 catalog titles.
- Use the fullscreen button for a window-free view where supported.
- Add books to the bag; quantities are persisted in browser local storage.

Checkout is a demo: no payment is collected, no order is transmitted, and no fulfillment occurs. Prices and cover artwork are illustrative. Production sales require a payment provider, server-validated catalog/prices, and order storage.

The library uses procedurally generated wood and book textures and does not need downloaded 3D assets. Google Fonts is optional; local serif and sans-serif fallbacks are provided. WebGL is required for the 3D scene; the book catalog and shopping overlays remain available if 3D rendering is unsupported. Saved bags from the previous brand are migrated to the `solibrary-cart` browser storage key.

## Checks

```sh
npm run typecheck
npm run build
```

Browser interaction tests: run `npx playwright install chromium`, build the app, then run `npm run test:e2e`. To use an installed Chrome or Edge browser instead, set `PLAYWRIGHT_CHANNEL` to `chrome` or `msedge`.
