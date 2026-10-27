// Runs before React so even a failed framework chunk has a recovery path.
export const startupRecovery = `(() => {
  const deadline = performance.now() + 20000;
  const hydrated = () => document.documentElement.dataset.solibraryReady === 'true';
  const show = () => {
    const message = document.getElementById('startup-recovery');
    if (!hydrated() && message) message.hidden = false;
  };
  let failed = false;
  const handled = new WeakSet();
  const retryScript = (script) => {
    if (hydrated() || !(script instanceof HTMLScriptElement) || !script.src.includes('/_next/static/')) return;
    // Dynamic chunks belong to LibraryLoader/Webpack's retry policy, even if
    // they start downloading before the root hydration effect has run.
    if ((script.getAttribute('data-webpack') || '').includes(':chunk-')) return;
    if (handled.has(script)) return;
    handled.add(script);
    failed = true;
    if (performance.now() >= deadline) { show(); return; }
    const attempt = Number(script.dataset.startupRetry || 0);
    if (attempt < 2) {
      const retry = document.createElement('script');
      retry.src = script.src;
      retry.async = true;
      retry.dataset.startupRetry = String(attempt + 1);
      if (script.nonce) retry.nonce = script.nonce;
      setTimeout(() => {
        if (!hydrated() && performance.now() < deadline) document.head.appendChild(retry);
      }, 500 * (attempt + 1));
    } else show();
  };
  const onError = (event) => retryScript(event.target);
  window.addEventListener('error', onError, true);
  let observer;
  const stop = () => {
    window.removeEventListener('error', onError, true);
    observer?.disconnect();
  };
  window.addEventListener('solibrary:ready', stop, { once: true });
  // Next places async framework scripts before this inline script. Buffered
  // resource timing also catches failures that happened before our listener.
  if (typeof PerformanceObserver !== 'undefined') {
    observer = new PerformanceObserver((list) => {
      if (hydrated()) { observer.disconnect(); return; }
      for (const entry of list.getEntries()) {
        if (entry.initiatorType !== 'script' || entry.responseStatus !== 0) continue;
        const script = Array.from(document.scripts).reverse().find(item => item.src === entry.name);
        if (script) retryScript(script);
      }
    });
    observer.observe({ type: 'resource', buffered: true });
  }
  document.addEventListener('DOMContentLoaded', () => { if (failed) show(); });
  setTimeout(() => { stop(); show(); }, 20000);
})();`;
