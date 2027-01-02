const CACHE = 'visor-mina-v89-dxf-wcs-metros';

const PRECACHE = [
  './minecad-core.js',
  './dxf-imports.js?v=89',
  './dxf-geometry.js',
  './dxf-worker.js',
  './vendor/dxf-parser.js',
  './minecad-auth.js',
  './minecad-vault.js',
  './minecad-data.js',
  './design-bundle.js',
  './minecad-data.js?v=87',
  './minecad-auth.css',
  './minecad-theme.css?v=77',
  './section-controls.js?v=78',
  './minecad-theme.css?v=76',
  './section-dual-view.js?v=89',
  './bl-zone-editor.js?v=73',
  './bl-zone-editor.css?v=73',
  './bl-blast-exchange.js',
  './bl-rebaje-geometry.js',
  './bl-section-contour.js',
  './bl-zone-geometry.js',
  './bl-zone-worker.js',
  './bl-zone-sections.js',
  './',
  './index.html',
  './dashboard-activity.js?v=70',
  './viewer-update.js?v=41',
  './pointer-navigation.js?v=35',
  './rock-material.js?v=38',
  './orthographic-depth.js?v=36',
  './view-layout.js?v=24',
  './section-dual-view.js?v=75',
  './viewer-print.js?v=89',
  './weekly-plan-layer.js?v=87',
  './print/monthly-plan-package.js',
  './print/design-lines.js',
  './print/plan-file.js',
  './production-catalog.js?v=86',
  './annual-projects.js?v=87',
  './print/xlsx-reader.js?v=61',
  './print/saved-scenario.js?v=61',
  './print/design-lines.js?v=30',
  './project-schedule.js',
  './blast-hole.js',
  './project-animation.js?v=64',
  './project-sweep.js?v=60',
  './project-profile.js?v=60',
  './print/production-data.js',
  './print/weekly-volumes.js',
  './print/weekly-grayscale.js',
  './print/align-views.js',
  './print/browser-bridge.js',
  './print/cad-receiver.js',
  './print/coordinate-grid.js',
  './print/index.html',
  './print/legend-editor.js',
  './print/mining-geometry.js',
  './print/mining-plan.js',
  './print/plan-pdf.js',
  './print/pdf-annotations.js',
  './print/work-annotations.js',
  './project-profile.js',
  './print/plan-tools.js',
  './print/pdf-preview.js',
  './print/vendor/pdfjs/pdf.mjs',
  './print/vendor/pdfjs/pdf.worker.mjs',
  './print/silhouette-renderer.js',
  './print/topography-lines.js',
  './print/views.js',
  './print/views.js?v=80',
  './print/elevation-filter.js',
  './section-contours.js',
  './print/work-markers.js',
  './print/xlsx-reader.js',
  './print/vendor/jspdf.umd.min.js',
  './print/vendor/three.min.js',

  './logo-minecad.png',
  './manifest.json',
  './zones.json',
  './utility-layers.js?v=81',
  './utility-label-layout.js',
  './dashboard-embed.js?v=70',
  './dashboard-camera.js?v=65',
  './dashboard-views.json',
  './section-controls.js?v=25',
  './section-contours.js?v=22',
  './surface-layers.js?v=81',
  './surface-worker.js?v=13',
  './vendor/three.min.js',
  './vendor/LineSegmentsGeometry.js',
  './vendor/LineMaterial.js',
  './vendor/LineSegments2.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(PRECACHE.map(url => new Request(url, { cache: 'reload' }))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k.startsWith('visor-mina-') && k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  if (url.pathname.endsWith('.xlsx') || /\/Proy_Diseno_(?:General|Semanal)(?:_\d{4}-\d{2})?\.json$/i.test(url.pathname) || url.pathname.endsWith('models.json') || url.pathname.endsWith('zones.json')) {
    event.respondWith(caches.open(CACHE).then(async cache => {
      try {
        const response = await fetch(event.request, { cache: 'no-cache' });
        if (response.ok) await cache.put(event.request, response.clone());
        return response;
      } catch (error) {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        throw error;
      }
    }));
    return;
  }

  // MCD response bytes stay encrypted; never cache the decrypted synthetic response.
  if (/\.mcd$/i.test(url.pathname)) {
    event.respondWith(caches.open(CACHE).then(async cache=>{
      try {
        const response=await fetch(event.request,{cache:'no-cache'});
        if(response.ok)await cache.put(event.request,response.clone());
        return response;
      }catch(error){const cached=await cache.match(event.request);if(cached)return cached;throw error;}
    }));
    return;
  }

  // Cache STL geometry; load manifests from the network so category changes appear on reload.
  if (url.pathname.endsWith('.stl')) {
    event.respondWith(
      caches.open(CACHE).then(cache =>
        cache.match(event.request).then(cached => {
          if (cached) return cached;
          return fetch(event.request, { cache: 'no-cache' }).then(response => {
            if (response.ok) cache.put(event.request, response.clone());
            return response;
          });
        })
      )
    );
    return;
  }

  // Network-first for everything else
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' }).catch(() =>
      caches.match(event.request)
    )
  );
});
