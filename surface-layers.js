import { fetchMineData, mappedFile } from './minecad-data.js';
export function createSurfaceLayers(THREE, sceneGroup, cadToScene, onReady) {
  const states = new WeakMap();
  const group = new THREE.Group();
  sceneGroup.add(group);
  const panel = document.createElement('details');
  panel.className = 'model-category';
  const summary = document.createElement('summary');
  const title = document.createElement('span');
  title.textContent = 'Superficie';
  const toggleAll = document.createElement('button');
  toggleAll.type = 'button';
  toggleAll.className = 'ctrl-btn category-toggle';
  summary.append(title, toggleAll);
  const content = document.createElement('div');
  panel.append(summary, content);
  let active = null;
  let abort = null;
  let worker = null;

  function clearGeometry() {
    for (const line of group.children.slice()) {
      group.remove(line);
      line.geometry.dispose();
      line.material.dispose();
    }
  }

  function render() {
    content.replaceChildren();
    const state = active?.state;
    const anyVisible = state?.layers ? state.layers.some(layer => layer.visible) : Boolean(state?.loading && state.show);
    toggleAll.textContent = anyVisible ? 'Apagar todo' : 'Encender todo';
    toggleAll.disabled = !active || state?.layers?.length === 0;
    toggleAll.setAttribute('aria-label', toggleAll.textContent + ' en Superficie');
    if (!state?.layers) {
      const message = document.createElement('p');
      message.className = 'category-empty';
      message.setAttribute('role', 'status');
      message.textContent = state?.message || 'Abre para cargar las curvas de nivel.';
      content.appendChild(message);
      if (state?.error) {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'ctrl-btn';
        retry.textContent = 'Reintentar';
        retry.addEventListener('click', load);
        content.appendChild(retry);
      }
      return;
    }
    title.textContent = 'Superficie (' + state.layers.length + ')';
    if (!state.layers.length) {
      const message = document.createElement('p');
      message.className = 'category-empty';
      message.textContent = 'Sin curvas de nivel.';
      content.appendChild(message);
    }
    for (const layer of state.layers) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'ctrl-btn';
      row.style.margin = '4px 10px';
      row.style.width = 'calc(100% - 20px)';
      row.textContent = layer.nombre + ' (' + layer.curvas + ' curvas)';
      row.setAttribute('aria-pressed', String(layer.visible));
      row.classList.toggle('active', layer.visible);
      row.addEventListener('click', () => {
        layer.visible = !layer.visible;
        layer.line.visible = layer.visible;
        render();
      });
      content.appendChild(row);
    }
  }

  function build() {
    clearGeometry();
    for (const layer of active.state.layers) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(layer.positions, 3));
      const material = new THREE.LineBasicMaterial({
        color: 0xb08050, transparent: true, opacity: 0.8, depthWrite: false
      });
      layer.line = new THREE.LineSegments(geometry, material);
      layer.line.visible = layer.visible;
      group.add(layer.line);
    }
    render();
  }

  async function load() {
    if (!active || active.state.layers || active.state.loading) return;
    const context = active;
    context.state.loading = true;
    context.state.error = false;
    context.state.message = 'Cargando curvas de nivel…';
    abort = new AbortController();
    const request = abort;
    render();
    try {
      const filename = context.zone.superficie || 'superficie.json';
      const response = await fetchMineData(context.zone.path + mappedFile(context.zone,filename), { signal: request.signal, cache: 'no-store' });
      if (!response.ok) throw new Error(response.status === 404 ? 'Falta ' + filename + ' en esta mina.' : 'HTTP ' + response.status);
      const buffer = await response.arrayBuffer();
      if (active !== context) return;
      context.state.message = 'Preparando curvas de nivel…';
      render();
      worker = new Worker(new URL('./surface-worker.js?v=13', import.meta.url), { type: 'module' });
      worker.onmessage = event => {
        if (active !== context) return;
        worker.terminate();
        worker = null;
        context.state.loading = false;
        if (event.data.error) {
          context.state.error = true;
          context.state.message = event.data.error;
          render();
          return;
        }
        context.state.layers = event.data.result.layers.map(layer => ({
          ...layer, visible: context.state.show
        }));
        build();
        onReady(event.data.result.origin);
      };
      worker.onerror = () => {
        if (active !== context) return;
        worker.terminate();
        worker = null;
        context.state.loading = false;
        context.state.error = true;
        context.state.message = 'No se pudo preparar la superficie. Pulsa Reintentar.';
        render();
      };
      worker.postMessage({
        buffer, matrix: cadToScene.elements, origin: context.origin?.toArray()
      }, [buffer]);
    } catch (error) {
      if (active !== context) return;
      context.state.loading = false;
      context.state.error = true;
      context.state.message = error.message;
      render();
    }
  }

  panel.addEventListener('toggle', () => {
    if (!active || !panel.isConnected) return;
    active.state.open = panel.open;
    if (panel.open) load();
  });

  function setAllVisible(visible) {
    if (!active) return;
    active.state.show = visible;
    for (const layer of active.state.layers || []) {
      layer.visible = visible;
      layer.line.visible = visible;
    }
    render();
  }

  toggleAll.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    if (!active) return;
    const state = active.state;
    const anyVisible = state.layers ? state.layers.some(layer => layer.visible) : Boolean(state.loading && state.show);
    setAllVisible(!anyVisible);
    if (!anyVisible) load();
  });

  return {
    panel,
    get printLines() { return (active?.state.layers || []).map(layer => ({ name: layer.nombre, visible: layer.visible, positions: layer.positions, color: 0xb08050 })); },
    setZone(zone, origin) {
      abort?.abort();
      worker?.terminate();
      worker = null;
      if (active) active.state.loading = false;
      clearGeometry();
      if (zone && !states.has(zone)) states.set(zone, { open: false, show: true, layers: null });
      active = zone ? { zone, origin, state: states.get(zone) } : null;
      panel.open = Boolean(active?.state.open);
      title.textContent = 'Superficie';
      if (active?.state.layers) build();
      else render();
      if (panel.open) load();
    },
    expandBounds(box) {
      let expanded = false;
      for (const line of group.children) {
        if (line.visible && line.geometry.attributes.position.count) {
          box.expandByObject(line);
          expanded = true;
        }
      }
      return expanded;
    },
    setAllVisible
  };
}
