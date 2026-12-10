export async function refreshViewer({ base = new URL('./', location.href), navigator: nav = navigator, cacheStorage = globalThis.caches, fetcher = fetch, navigate = url => location.replace(url), now = Date.now } = {}) {
  const target = new URL(location.href); target.searchParams.set('actualizar', String(now()));
  // Check connectivity before discarding the offline copy. Unique URL bypasses HTTP caches.
  const check = new URL('index.html', base); check.searchParams.set('actualizar', target.searchParams.get('actualizar'));
  const response = await fetcher(check.href, { cache: 'no-store' });
  if (!response.ok) throw new Error('No se pudo obtener la versión publicada. Intenta de nuevo con conexión.');
  if (nav.serviceWorker) {
    const registrations = await nav.serviceWorker.getRegistrations();
    for (const registration of registrations) if (registration.scope === base.href) await registration.unregister();
  }
  if (cacheStorage) {
    const keys = await cacheStorage.keys();
    await Promise.all(keys.filter(key => key.startsWith('visor-mina-')).map(key => cacheStorage.delete(key)));
  }
  navigate(target.href);
}
export function bindViewerRefresh(button) {
  button.addEventListener('click', async () => {
    const label = button.innerHTML; button.disabled = true; button.textContent = '…';
    try { await refreshViewer(); }
    catch (error) { window.alert('No se pudo actualizar el visor. ' + error.message); button.innerHTML = label; button.disabled = false; }
  });
}
