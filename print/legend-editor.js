export function createLegendEditor() {
  const el = id => document.getElementById(id), dialog = el('legend-dialog'), rows = el('legend-rows');
  let drawing = '', entries = [];
  function addRow(entry = { color: 0x00aacc, text: '' }) {
    const row = document.createElement('div'); row.className = 'legend-row';
    const color = document.createElement('input'); color.type = 'color';
    color.value = '#' + entry.color.toString(16).padStart(6, '0'); color.setAttribute('aria-label', 'Color de leyenda');
    const text = document.createElement('input'); text.type = 'text'; text.maxLength = 160;
    text.value = entry.text; text.placeholder = 'Texto de la leyenda'; text.setAttribute('aria-label', 'Texto de leyenda');
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '×';
    remove.setAttribute('aria-label', 'Eliminar fila'); remove.addEventListener('click', () => row.remove());
    row.append(color, text, remove); rows.append(row);
  }
  function render() { rows.replaceChildren(); (entries.length ? entries : [{ color: 0x00aacc, text: '' }]).forEach(addRow); }
  el('legend').addEventListener('click', () => { render(); dialog.showModal(); });
  el('legend-add').addEventListener('click', () => addRow());
  el('legend-cancel').addEventListener('click', () => dialog.close());
  el('legend-form').addEventListener('submit', event => {
    event.preventDefault();
    entries = [...rows.children].map(row => ({ color: parseInt(row.children[0].value.slice(1), 16), text: row.children[1].value.trim() })).filter(entry => entry.text);
    try { window.localStorage.setItem('minecad-legend:' + drawing, JSON.stringify(entries)); } catch {}
    dialog.close();
  });
  return {
    setDrawing(value) {
      drawing = value; entries = [];
      try {
        const stored = JSON.parse(window.localStorage.getItem('minecad-legend:' + drawing) || '[]');
        if (Array.isArray(stored)) entries = stored.filter(item => Number.isInteger(item.color) && item.color >= 0 && item.color <= 0xffffff && typeof item.text === 'string').map(item => ({ color: item.color, text: item.text.slice(0, 160) })).filter(item => item.text.trim());
      } catch {}
      dialog.close();
    },
    getEntries() { return entries.map(entry => ({ ...entry })); }
  };
}
