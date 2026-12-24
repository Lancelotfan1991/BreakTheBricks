const CACHE = 'bbr-v3';
const SHELL = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest', 'icon.svg',
  'src/main.js', 'src/ui.js', 'src/game.js', 'src/fx.js', 'src/audio.js', 'src/boardMist.js', 'src/mapCamera.js',
  'src/i18n.js', 'src/locales/zh-CN.js',
  'src/locales/zh-CN/ui.js', 'src/locales/zh-CN/world.js', 'src/locales/zh-CN/log.js',
  'src/game/core.js', 'src/game/rng.js', 'src/game/geometry.js', 'src/game/combatMath.js', 'src/game/spiral.js',
  'src/game/content/config.js', 'src/game/content/monsters.js', 'src/game/content/relics.js',
  'src/game/content/events.js', 'src/game/content/logs.js', 'src/game/content/levels.js', 'src/game/content/index.js',
  'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bbr-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 网络优先：联网时永远取最新部署，断网才回落缓存，避免玩家卡在旧版本
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});