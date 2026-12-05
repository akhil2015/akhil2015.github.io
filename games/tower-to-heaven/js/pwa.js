/* Registers the service worker (installable + offline) where the page is allowed one. */
(function () {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { }); });
})();
