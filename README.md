# Solibrary

A full-window Next.js library you explore by scrolling and moving your mouse. The entire application lives inside the 3D environment: search, shelves, book details, and shopping open as overlays without leaving the room. Built with TypeScript, React Three Fiber, Three.js, and custom CSS.

## Run locally

```sh
npm install
npm run dev
```

Open http://localhost:3000. For production, use `npm run build` and `npm start`.

## Explore

- Scroll to walk through twelve aisles and four collections, with individually selectable, instanced shelf books.
- Move your mouse to look around. Drag horizontally, shift-scroll, or use horizontal trackpad gestures to move along the shelves.
- On mobile, swipe vertically to walk and horizontally to move sideways.
- Focus the library and use arrow keys or WASD, use the journey slider, or jump directly to a collection. Home returns to the entrance.
- Select any shelf book to open its details. Every catalog title appears among the clickable spines.
- “All books” and “Explore this shelf” open a horizontal shelf over the room, with category filters and sorting. Search covers the full catalog, including works by Irvin D. Yalom, Fyodor Dostoevsky, Haruki Murakami, Elif Shafak, and Fredrik Backman.
- Use the fullscreen button for a window-free view where supported.
- Add books to the bag; quantities are persisted in browser local storage.

Checkout is a demo: no payment is collected, no order is transmitted, and no fulfillment occurs. Prices and cover artwork are illustrative; page counts for the added titles are omitted because they vary by edition. Production sales require a payment provider, server-validated catalog/prices, and order storage.

The library uses procedurally generated wood and book textures and does not need downloaded 3D assets. Google Fonts is optional; local serif and sans-serif fallbacks are provided. WebGL is required for the 3D scene; the book catalog and shopping overlays remain available if 3D rendering is unsupported. Saved bags from the previous brand are migrated to the `solibrary-cart` browser storage key.

## Cloudflare automatic deployment

The site is exported as static files in `out`. `wrangler.jsonc` configures the
`solibrary` Worker to serve these files directly.

In the Worker's Git build settings, use:

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Root directory: repository root
- Production branch: the branch you push releases to (usually `main`)

Commit and push the configuration to GitHub to trigger deployment. No OpenNext
adapter is needed. Ensure automatic builds are enabled for the production branch.

## Loading performance

`npm run build` also adds low-priority preload links for the scene's hashed chunks
to the exported homepage. These downloads overlap the main interface startup.
Each dynamic chunk has a 10-second timeout. The 3D loader allows one automatic
retry within a shared 20-second deadline, then offers browsing and a manual retry.
Initial framework script recovery is separate from the 3D retry policy.

## Checks

```sh
npm run typecheck
npm run build
npm run test:loading
```

Browser interaction tests: run `npx playwright install chromium`, build the app, then run `npm run test:e2e`. To use an installed Chrome or Edge browser instead, set `PLAYWRIGHT_CHANNEL` to `chrome` or `msedge`.

`test:loading` serves the production export directly and checks early preloads,
interrupted downloads, bounded timeouts, and catalog access during failures. It
uses the same `PLAYWRIGHT_CHANNEL` option and does not require Cloudflare access.
