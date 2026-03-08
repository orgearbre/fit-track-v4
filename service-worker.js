// ═══════════════════════════════════════════════════════
//  FeedTrack — Service Worker
//  Stratégie : Cache First pour assets, Network First pour data
// ═══════════════════════════════════════════════════════

const CACHE_NAME = 'feedtrack-v1';
const STATIC_CACHE = 'feedtrack-static-v1';

// Assets à mettre en cache immédiatement lors de l'installation
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/style.css',
  '/script.js',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  // Google Fonts (sera mis en cache lors du premier accès)
  'https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&display=swap',
];

// ── INSTALL ──────────────────────────────────────────────
self.addEventListener('install', (event) => {
  console.log('[SW] Installing FeedTrack Service Worker...');
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      console.log('[SW] Caching static assets');
      // Cache les assets locaux, ignore les erreurs pour les fonts externes
      return Promise.allSettled(
        ASSETS_TO_CACHE.map(url =>
          cache.add(url).catch(err => console.warn('[SW] Failed to cache:', url, err))
        )
      );
    }).then(() => {
      console.log('[SW] Installation complete');
      return self.skipWaiting();
    })
  );
});

// ── ACTIVATE ─────────────────────────────────────────────
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating...');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter(name => name !== STATIC_CACHE && name !== CACHE_NAME)
          .map(name => {
            console.log('[SW] Deleting old cache:', name);
            return caches.delete(name);
          })
      );
    }).then(() => {
      console.log('[SW] Activation complete — claiming clients');
      return self.clients.claim();
    })
  );
});

// ── FETCH ─────────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Ignore les requêtes non-GET et les extensions Chrome
  if (event.request.method !== 'GET') return;
  if (url.protocol === 'chrome-extension:') return;

  // Stratégie Cache First pour les assets statiques locaux
  if (url.origin === self.location.origin) {
    event.respondWith(cacheFirst(event.request));
    return;
  }

  // Stratégie Stale-While-Revalidate pour Google Fonts
  if (url.origin.includes('fonts.googleapis.com') || url.origin.includes('fonts.gstatic.com')) {
    event.respondWith(staleWhileRevalidate(event.request));
    return;
  }

  // Réseau par défaut pour le reste
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});

// ── STRATÉGIES ────────────────────────────────────────────

// Cache First: cherche dans le cache, sinon réseau + mise en cache
async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(STATIC_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    // Hors ligne et pas en cache → page d'erreur offline
    console.warn('[SW] Fetch failed, offline:', request.url);
    return new Response(offlinePage(), {
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  }
}

// Stale While Revalidate: retourne le cache immédiatement, met à jour en arrière-plan
async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);

  const fetchPromise = fetch(request).then(response => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => null);

  return cached || fetchPromise;
}

// ── PAGE HORS-LIGNE DE FALLBACK ────────────────────────────
function offlinePage() {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>FeedTrack — Hors ligne</title>
  <style>
    body {
      font-family: -apple-system, sans-serif;
      background: #0F1117; color: #F1F5F9;
      display: flex; align-items: center; justify-content: center;
      height: 100vh; margin: 0; flex-direction: column; gap: 16px;
      text-align: center; padding: 20px;
    }
    .icon { font-size: 64px; }
    h1 { font-size: 22px; font-weight: 800; margin: 0; color: #4ECDC4; }
    p { font-size: 14px; color: #64748B; margin: 0; line-height: 1.6; }
    button {
      margin-top: 10px; padding: 14px 28px;
      background: #4ECDC4; color: #0F1117;
      border: none; border-radius: 14px;
      font-size: 14px; font-weight: 700; cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="icon">📡</div>
  <h1>Pas de connexion</h1>
  <p>FeedTrack fonctionne hors ligne.<br/>Reconnecte-toi pour synchroniser.</p>
  <button onclick="location.reload()">Réessayer</button>
</body>
</html>`;
}

// ── MESSAGE HANDLER ───────────────────────────────────────
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data === 'CLEAR_CACHE') {
    caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))));
  }
});
