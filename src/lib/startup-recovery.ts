// Runs before React so even a failed framework chunk has a recovery path.
export const startupRecovery = `(() => {
  const hydrated = () => document.documentElement.dataset.solibraryReady === 'true';
  const show = () => {
    const message = document.getElementById('startup-recovery');
    if (!hydrated() && message) message.hidden = false;
  };
  let failed = false;
  const handled = new WeakSet();
  const retryScript = (script) => {
    if (hydrated() || !(script instanceof HTMLScriptElement) || !script.src.includes('/_next/static/')) return;
    if (handled.has(script)) return;
    handled.add(script);
    failed = true;
    const attempt = Number(script.dataset.startupRetry || 0);
    if (attempt < 2) {
      const retry = document.createElement('script');
      retry.src = script.src;
      retry.async = true;
      retry.dataset.startupRetry = String(attempt + 1);
      if (script.nonce) retry.nonce = script.nonce;
      setTimeout(() => { if (!hydrated()) document.head.appendChild(retry); }, 500 * (attempt + 1));
    } else show();
  };
  window.addEventListener('error', (event) => retryScript(event.target), true);
  // Next places async framework scripts before this inline script. Buffered
  // resource timing also catches failures that happened before our listener.
  if (typeof PerformanceObserver !== 'undefined') {
    const observer = new PerformanceObserver((list) => {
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
  setTimeout(show, 20000);
})();`;
