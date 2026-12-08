const { chromium } = require(process.env.MINECAD_PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost'), pathname = decodeURIComponent(url.pathname), file = path.resolve(root, '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(fs.readFileSync(file));
  } catch (e) { res.writeHead(500); res.end(e.message); }
});
function cubeStl() {
  const points = [[428700,2983900,1780],[428900,2983900,1780],[428900,2984100,1780],[428700,2984100,1780],[428700,2983900,1800],[428900,2983900,1800],[428900,2984100,1800],[428700,2984100,1800]];
  const faces = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
  return 'solid test\n' + faces.map(f => 'facet normal 0 0 1\nouter loop\n' + f.map(i => 'vertex ' + points[i].join(' ')).join('\n') + '\nendloop\nendfacet').join('\n') + '\nendsolid';
}
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ executablePath: process.env.MINECAD_CHROMIUM_EXECUTABLE || undefined, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 }, serviceWorkers: 'block' }); const errors = [];
  page.on('pageerror', error => { errors.push(error.message); console.error('PAGEERROR', error.message); });
  if (!process.env.MINECAD_TEST_REAL) {
    await page.route('**/models.json', route => route.fulfill({ json: { models: ['synthetic.stl'] } }));
    await page.route('**/synthetic.stl', route => route.fulfill({ body: cubeStl() }));
  }
  await page.route('**/plan_mensual_*.xlsx', route => route.fulfill({ status: 404, body: 'No monthly fixture in this test.' }));
  await page.route('**/plan_diseno.json', route => route.fulfill({ json: { version: 1, lineas: [{ id: 'auto-R1', nombre: 'Rampa Negativa General', ancho: 3.5, alto: 3, vertices: [[428750,2984000,1790],[428850,2984000,1790]] }] } }));
  await page.route('**/vendor/three.min.js', route => {
    const instrument = `;(() => { const Renderer = THREE.WebGLRenderer; THREE.WebGLRenderer = function(...args) { const self = new Renderer(...args), render = self.render; self.render = function(scene, camera) { const meshes = []; scene.traverse(o => { if (o.userData.weeklyPlan) meshes.push(o); }); const result = render.call(this, scene, camera); if (meshes.length) window.__weeklyDraw = { count: meshes.length, vertices: meshes.reduce((n,m) => n+m.geometry.attributes.position.count,0), visible: meshes.map(m => m.visible), finite: meshes.every(m => Array.from(m.geometry.attributes.position.array).every(Number.isFinite)) }; return result; }; return self; }; THREE.WebGLRenderer.prototype = Renderer.prototype; })();`;
    route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(root, 'vendor/three.min.js'), 'utf8') + instrument });
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    await page.goto(base + '/');
    await page.waitForFunction(() => document.getElementById('loading-overlay').classList.contains('hidden'), { timeout: 45000 });
    console.log('LOADED', await page.locator('#zone-label').textContent(), await page.locator('#profile-azimuth').inputValue());
    assert.equal(await page.locator('#profile-azimuth').inputValue(), '345');
    await page.click('#mining');
    await page.waitForFunction(() => document.getElementById('mining-design-status').textContent.startsWith('1 líneas'));
    const [rootChooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#mining-load')]);
    await rootChooser.setFiles(process.env.MINECAD_TEST_EXCEL);
    await page.waitForFunction(() => document.getElementById('mining-file').textContent.includes('.xlsx'));
    await page.fill('#mining-year', '2026'); await page.locator('#mining-year').dispatchEvent('change');
    await page.selectOption('#mining-month', '2026-12'); await page.check('#mining-labels');
    assert((await page.locator('#mining-summary').textContent()).includes('43.50'));
    await page.click('#mining-close');
    await page.locator('#weekly-dates').evaluate(c => c.style.visibility = 'hidden');
    await page.screenshot({ path: path.join(root, 'tests/weekly-3d-no-labels.png') });
    await page.locator('#weekly-dates').evaluate(c => c.style.visibility = 'visible');
    await page.screenshot({ path: path.join(root, 'tests/weekly-3d.png') });
    console.log('ROOT VOLUMES', await page.evaluate(() => window.__weeklyDraw));
    assert((await page.evaluate(() => window.__weeklyDraw?.count || 0)) > 0, 'The root renderer draws weekly meshes.');
    const datePixels = await page.locator('#weekly-dates').evaluate(canvas => { const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; let n = 0; for (let i = 3; i < data.length; i += 4) if (data[i]) n++; return n; });
    assert(datePixels > 50, 'Weekly dates render in the 3D viewer.');
    await page.selectOption('#section-mode', 'transverse'); await page.waitForTimeout(800);
    console.log('TRANSVERSE', await page.locator('#section-reference').isVisible(), await page.locator('#canvas-container>canvas').boundingBox());
    await page.screenshot({ path: path.join(root, 'tests/section-transverse.png') });
    assert.equal(await page.locator('#section-pick').textContent(), 'Seleccionar punto en la planta');
    assert.equal(await page.locator('#section-x').isVisible(), false); assert.equal(await page.locator('#section-y').isVisible(), false);
    assert.equal(Number(await page.locator('#section-front-distance').inputValue()), .1); assert.equal(Number(await page.locator('#section-back-distance').inputValue()), .1);
    const left = await page.locator('#section-reference').boundingBox(), right = await page.locator('#canvas-container>canvas').boundingBox();
    const px = Math.round(left.x + left.width * .12), py = Math.round(left.y + left.height * .2);
    await page.click('#section-pick'); await page.mouse.click(right.x + right.width / 2, right.y + right.height / 2);
    assert.equal(await page.locator('#section-pick').getAttribute('aria-pressed'), 'true', 'Picking is limited to the plan window.');
    await page.mouse.click(px, py); assert.equal(await page.locator('#section-pick').getAttribute('aria-pressed'), 'false');
    const coordinate = async () => [Number(await page.locator('#section-x').inputValue()), Number(await page.locator('#section-y').inputValue())];
    const beforeZoom = await coordinate();
    await page.mouse.move(px, py); await page.mouse.wheel(0, -300); await page.waitForTimeout(200);
    await page.click('#section-pick'); await page.mouse.click(px, py); const afterZoom = await coordinate();
    console.log('ZOOM ANCHOR', beforeZoom, afterZoom);
    assert(beforeZoom.every((value, axis) => Math.abs(value - afterZoom[axis]) <= .002), 'The plan coordinate under the cursor stays fixed while zooming.');
    await page.selectOption('#section-mode', 'bank'); await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(root, 'tests/section-bank.png') });
    await page.click('#btn-prepare-print');
    const frame = await (await page.waitForSelector('#print-workspace')).contentFrame();
    await frame.waitForFunction(() => document.getElementById('status').textContent.includes('sólidos visibles'), { timeout: 45000 });
    await frame.waitForFunction(() => document.getElementById('mining-summary').textContent.includes('43.50'));
    assert.equal(await frame.locator('#mining-labels').isChecked(), true);
    console.log('PRINT VOLUMES', await frame.evaluate(() => window.__weeklyDraw));
    assert((await frame.evaluate(() => window.__weeklyDraw?.count || 0)) > 0, 'The print renderer draws weekly meshes.');
    console.log('PRINT', await frame.locator('#status').textContent(), await frame.locator('#azimuth').inputValue());
    await page.screenshot({ path: path.join(root, 'tests/print-workspace.png') });
    await frame.click('#mining');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), frame.click('#mining-load')]);
    if (!process.env.MINECAD_TEST_EXCEL) throw Error('Define MINECAD_TEST_EXCEL con el libro flexible de referencia.');
    await chooser.setFiles(process.env.MINECAD_TEST_EXCEL);
    await frame.waitForFunction(() => document.getElementById('mining-file').textContent.includes('.xlsx'));
    await frame.fill('#mining-year', '2026'); await frame.locator('#mining-year').dispatchEvent('change');
    await frame.selectOption('#mining-month', '2026-12');
    console.log('PLAN', await frame.locator('#mining-summary').textContent());
    assert((await frame.locator('#mining-summary').textContent()).includes('198.50'));
    const [jsonChooser] = await Promise.all([page.waitForEvent('filechooser'), frame.click('#load-design')]);
    await jsonChooser.setFiles({ name: 'minecad_obrasdata.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([{ id: 'R1', nombre: 'Rampa Negativa General', ancho: 3.5, alto: 3, vertices: [[428750,2984000,1790],[428850,2984000,1790]] }])) });
    await frame.waitForFunction(() => document.getElementById('mining-summary').textContent.includes('1 obras'));
    assert((await frame.locator('#mining-summary').textContent()).includes('43.50'));
    await frame.check('#mining-labels'); await frame.click('#mining-close');
    await page.screenshot({ path: path.join(root, 'tests/weekly-print.png') });
    await frame.click('#data'); await frame.fill('#data-company', 'Prueba MineCAD'); await frame.fill('#data-mine', 'Unificación'); await frame.selectOption('#paper', 'archd'); await frame.locator('#plan-data-form button[type=submit]').click();
    const [colorDownload] = await Promise.all([page.waitForEvent('download'), frame.click('#export-pdf')]); await colorDownload.saveAs(path.join(root, 'tests/weekly-color.pdf'));
    await frame.click('#monochrome'); await frame.click('#data');
    await frame.fill('#data-company', 'Prueba MineCAD'); await frame.fill('#data-mine', 'Unificación'); await frame.selectOption('#pdf-layout', 'mosaic');
    await frame.locator('#plan-data-form button[type=submit]').click();
    const [download] = await Promise.all([page.waitForEvent('download'), frame.click('#export-pdf')]);
    await download.saveAs(path.join(root, 'tests/browser-plan-mosaic.pdf'));
    console.log('PDF', download.suggestedFilename());
    if (process.env.MINECAD_TEST_ANNUAL) {
      const encoded = fs.readFileSync(process.env.MINECAD_TEST_ANNUAL).toString('base64');
      const annual = await frame.evaluate(async base64 => {
        const { readMiningWorkbook } = await import('./xlsx-reader.js');
        const result = await readMiningWorkbook(new File([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], 'annual.xlsx'));
        return { count: result.days.length, december: result.days.filter(d => d.name === 'Rampa Negativa General' && d.date.startsWith('2026-12')).reduce((sum, d) => sum + d.metres, 0) };
      }, encoded);
      assert.equal(annual.december, 39); assert.equal(annual.count, 1755); console.log('ANNUAL', annual);
    }
    await frame.click('#close-print'); await page.click('#mining');
    assert((await page.locator('#mining-summary').textContent()).includes('43.50')); assert.equal(await page.locator('#mining-labels').isChecked(), true); await page.click('#mining-close');
    await page.getByText('Santa-María', { exact: true }).click();
    await page.waitForFunction(() => document.getElementById('loading-overlay').classList.contains('hidden') && document.getElementById('profile-azimuth').value === '90');
    assert.equal(await page.locator('#section-azimuth').inputValue(), '90');
    await page.click('#mining'); assert.equal(await page.locator('#mining-file').textContent(), ''); await page.click('#mining-close');
    await page.setViewportSize({ width: 430, height: 900 });
    await page.click('#btn-tools-toggle'); await page.selectOption('#section-mode', 'transverse'); await page.click('#btn-tools-toggle'); await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(root, 'tests/mobile-section.png') });
    const reference = await page.locator('#section-reference').boundingBox(), result = await page.locator('#canvas-container>canvas').boundingBox();
    assert(Math.abs(reference.width - result.width) < 3); console.log('MOBILE', reference.width, result.width);
    console.log('ERRORS', errors); if (errors.length) throw Error(errors.join('\n'));
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
