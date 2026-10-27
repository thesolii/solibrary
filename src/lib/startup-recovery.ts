// Runs before React so even a failed framework chunk has a recovery path.
export const startupRecovery = `(() => {
  const hydrated = () => document.documentElement.dataset.solibraryReady === 'true';
  const show = () => {
    const message = document.getElementById('startup-recovery');
    if (!hydrated() && message) message.hidden = false;
  };
  let failed = false;
  window.addEventListener('error', (event) => {
    const script = event.target;
    if (hydrated() || !(script instanceof HTMLScriptElement) || !script.src.includes('/_next/static/')) return;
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
  }, true);
  document.addEventListener('DOMContentLoaded', () => { if (failed) show(); });
  setTimeout(show, 20000);
})();`;
