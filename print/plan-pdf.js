import { weeklyGrayPalette } from './weekly-grayscale.js';
import { annotationPanel, annotationPanelLayout, drawAnnotationPanel, groupAnnotationWorks } from './pdf-annotations.js';
import { weeklyAnchors, WEEK_DATE_STYLE } from './weekly-volumes.js';
import { gridForView, layoutGridLabels } from './coordinate-grid.js';
import { projectMiningPlan, PRINT_PLAN_OPACITY } from './mining-geometry.js';
import { projectTopography } from './topography-lines.js';
import { combineWorkLegend, layoutWorkMarkers, dateLabelObstacles } from './work-markers.js';

export const PAPER = { letter: [279.4, 215.9], tabloid: [431.8, 279.4], a3: [420, 297], archd: [900, 600] };
export function printColor(color, monochrome = false) { return monochrome || color === 0xffffff ? 0x000000 : color; }
export function applyMonochromePalette(doc) {
  const draw = doc.setDrawColor.bind(doc), text = doc.setTextColor.bind(doc), fill = doc.setFillColor.bind(doc);
  doc.setDrawColor = () => draw(0); doc.setTextColor = () => text(0);
  doc.setFillColor = (...args) => fill(args.length === 1 && typeof args[0] === 'number' ? args[0] : args.length === 3 && args.every(value => value === args[0]) ? args[0] : 0);
}
const rgb = color => [(color >> 16) & 255, (color >> 8) & 255, color & 255];
const name = id => id === 'plan' ? 'Vista en planta' : 'Vista longitudinal';
export const TITLE_BLOCK_HEIGHT = 24;
export function titleBlockLayout(width,height,legendWidth=(width-20)*.27,annotationWidth=0,blockHeight=TITLE_BLOCK_HEIGHT) {
  const x=10,w=width-20,h=blockHeight,rightWidth=(w-annotationWidth)*.28,centerWidth=w-legendWidth-rightWidth-annotationWidth;
  return {x,y:height-10-h,w,h,legendWidth,centerX:x+legendWidth,centerWidth,rightX:x+w-rightWidth,rightWidth,annotationX:x+w-rightWidth-annotationWidth,annotationWidth,plotHeight:height-10-h-6-8};
}
export function bottomWorkLayout(doc,cards,width,height) {
  if(cards.length!==1)return {width:0,height:TITLE_BLOCK_HEIGHT};
  const w=Math.min(145,Math.max(100,(width-20)*.18));
  const layout=annotationPanelLayout(doc,cards,{w,h:height*.3},{large:true});
  return {width:w,height:Math.max(TITLE_BLOCK_HEIGHT,layout.height)};
}
export function legendLayout(doc, legend, width) {
  doc.setFont('helvetica', 'normal'); doc.setFontSize(5.6);
  function pack(fraction, columns, availableHeight) {
    const legendWidth = (width - 20) * fraction, columnWidth = (legendWidth - 6) / columns, textWidth = columnWidth - 9;
    if (textWidth < 20) return null;
    let column = 0, y = 0; const entries = [];
    for (const item of legend) {
      const lines = doc.splitTextToSize(item.text, textWidth), height = Math.max(3, lines.length * 2.22 + .5);
      if (y + height > availableHeight) { column++; y = 0; }
      if (column >= columns || height > availableHeight) break;
      entries.push({ item, lines, x: column * columnWidth, y }); y += height;
    }
    return { legendWidth, entries, columns, overflow: entries.length < legend.length };
  }
  for (const fraction of [.27, .36, .44]) for (let columns = 1; columns <= 4; columns++) {
    const layout = pack(fraction, columns, TITLE_BLOCK_HEIGHT - 7);
    if (layout && !layout.overflow) return layout;
  }
  return pack(.44, Math.max(1, Math.min(4, Math.floor(((width - 20) * .44 - 6) / 29))), TITLE_BLOCK_HEIGHT - 9);
}
export function proportionalViewBoxes(sources,area,gap=4) {
  const weights=sources.map(source=>Number.isFinite(source.height)&&source.height>0?source.height:1);
  const total=weights.reduce((sum,value)=>sum+value,0),usable=area.h-gap*Math.max(0,sources.length-1);
  let y=area.y;
  return sources.map((source,i)=>{const h=usable*weights[i]/total,box={x:area.x,y,w:area.w,h};y+=h+gap;return box;});
}
export function viewInterior(box) {
  const padding=Math.min(18,box.h*.6);
  return {x:box.x+3,y:box.y+padding*8/18,w:box.w-6,h:box.h-padding};
}
export function fitRectangle(source, box, factor) {
  const scale = factor ?? Math.min(box.w / source.width, box.h / source.height);
  const w = source.width * scale, h = source.height * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}
function wrapped(doc, text, x, y, width, size, maxLines = 2, align = 'left') {
  doc.setFontSize(size);
  const lines = doc.splitTextToSize(String(text || ''), width);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines.at(-1);
    while (last && doc.getTextWidth(last + '...') > width) last = last.slice(0, -1);
    lines[maxLines - 1] = last + '...';
  }
  doc.text(lines, x, y, { align, lineHeightFactor: 1.12 });
}
function titleBlock(doc, data, title, legend, width, height, scaleText, azimuth, cards=[],bottom={width:0,height:TITLE_BLOCK_HEIGHT}) {
  const legendPack=legendLayout(doc,legend,width-bottom.width),block=titleBlockLayout(width,height,legendPack.legendWidth,bottom.width,bottom.height);
  const {x,y,w,h,centerX,centerWidth,rightX,rightWidth,annotationX}=block;
  doc.setDrawColor(55);doc.setTextColor(25);doc.setLineWidth(.2);doc.rect(x,y,w,h);
  doc.line(centerX,y,centerX,y+h);doc.line(rightX,y,rightX,y+h);
  doc.setFont('helvetica','bold');doc.setFontSize(5.2);doc.text('LEYENDA',x+3,y+3.8);
  for(const entry of legendPack.entries){
    const xx=x+3+entry.x,yy=y+7+entry.y;legendSample(doc,entry.item,xx,yy-1,6);
    doc.setTextColor(25);doc.setFont('helvetica','normal');doc.setFontSize(5.6);doc.text(entry.lines,xx+8,yy,{lineHeightFactor:1.12});
  }
  if(legendPack.overflow){doc.setFontSize(5.2);doc.text('Leyenda completa en anexo.',x+3,y+h-1.5);}
  doc.setDrawColor(55);doc.line(centerX,y+11,annotationX,y+11);
  doc.setFont('helvetica','bold');doc.setFontSize(10);const companyWrap=doc.splitTextToSize(String(data.company||''),centerWidth-6).length>1;
  wrapped(doc,data.company,centerX+centerWidth/2,y+(companyWrap?5.3:7.2),centerWidth-6,10,2,'center');
  wrapped(doc,'Mina: '+data.mine+' · '+title,centerX+centerWidth/2,y+15.5,centerWidth-6,7,2,'center');
  const labelWidth=Math.min(18,rightWidth*.24);
  for(const [i,label,value] of [[0,'Dibujó',data.drawn],[1,'Revisó',data.reviewed],[2,'Autorizó',data.authorized]]){
    const rowY=y+i*5;
    doc.setFont('helvetica','normal');doc.setFontSize(5.2);doc.text(label,rightX+2,rowY+3.3);
    doc.setFontSize(5.8);const wrap=doc.splitTextToSize(String(value||''),rightWidth-labelWidth-4).length>1;
    wrapped(doc,value,rightX+labelWidth,rowY+(wrap?2:3.3),rightWidth-labelWidth-4,5.8,2);
    doc.setDrawColor(55);doc.line(rightX,rowY+5,x+w,rowY+5);
  }
  const date=data.date?data.date.split('-').reverse().join('/'):'';
  doc.setFont('helvetica','normal');doc.setFontSize(5.2);
  doc.text('Fecha: '+date,rightX+2,y+18.3);doc.text('Azimuth: '+Number(azimuth.toFixed(2))+'°',x+w-2,y+18.3,{align:'right'});
  doc.setDrawColor(55);doc.line(rightX,y+19.5,x+w,y+19.5);
  wrapped(doc,scaleText,rightX+2,y+22.5,rightWidth-4,5.2,1);
  if(bottom.width)drawAnnotationPanel(doc,cards,{x:annotationX,y,w:bottom.width,h},{large:true});
}
function addLegendAppendix(doc, legend, data, format, width, height,legendAvailableWidth=width) {
  if (!legendLayout(doc, legend, legendAvailableWidth).overflow) return;
  const colWidth = (width - 24) / 2;
  let column = 0, y = 25;
  const start = () => {
    doc.addPage(format, 'landscape'); doc.setTextColor(25); doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
    doc.text(data.company, 12, 12); doc.setFontSize(7); doc.text('Mina: ' + data.mine + ' · Leyenda completa', 12, 19);
    column = 0; y = 27;
  };
  start();
  for (const item of legend) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(5.2);
    const lines = doc.splitTextToSize(item.text, colWidth - 18), h = Math.max(6, lines.length * 3.5 + 2);
    if (y + h > height - 12) { if (column === 0) { column = 1; y = 27; } else start(); }
    const x = 12 + column * colWidth;
    legendSample(doc, item, x, y - 1, 8);
    doc.setTextColor(25); doc.text(lines, x + 11, y); y += h;
  }
}
function northArrow(doc, camera, x, y) {
  const north = { x: 0, y: 0, z: -1 };
  const e = camera.matrixWorld.elements;
  const dx = north.x * e[0] + north.y * e[1] + north.z * e[2];
  const dy = -(north.x * e[4] + north.y * e[5] + north.z * e[6]);
  const tx = x - dx * 4, ty = y - dy * 4, hx = x + dx * 4, hy = y + dy * 4;
  doc.setDrawColor(25); doc.setLineWidth(.35); doc.line(tx, ty, hx, hy);
  doc.line(hx, hy, hx - dx * 2 + dy, hy - dy * 2 - dx); doc.line(hx, hy, hx - dx * 2 - dy, hy - dy * 2 + dx);
  doc.setFontSize(8); doc.setTextColor(25); doc.text('N', x, y - 7, { align: 'center' });
}
function legendSample(doc, item, x, y, width) {
  if (item.number != null) {
    doc.setDrawColor(30); doc.setFillColor(255); doc.setTextColor(30); doc.setLineWidth(.18);
    doc.circle(x + width / 2, y, 1.4, 'FD'); doc.setFont('helvetica', 'bold'); doc.setFontSize(String(item.number).length > 2 ? 4.5 : 5.6);
    doc.text(String(item.number), x + width / 2, y, { align: 'center', baseline: 'middle' }); return;
  }
  doc.setDrawColor(...rgb(printColor(item.color))); doc.setLineWidth(item.hatch ? .18 : .4);
  if (!item.hatch) { if(item.dashed)doc.setLineDashPattern([1.5,1],0);doc.line(x, y, x + width, y);if(item.dashed)doc.setLineDashPattern([],0);return; }
  if (item.monochrome) doc.setFillColor(item.grayShade ?? 0); else doc.setFillColor(...rgb(item.color));
  doc.rect(x, y - 1, width, 2, 'F');
}
function miningPlanBands(doc, THREE, mining, source, origin, rect, monochrome) {
  if (!mining?.segments.length) return;
  const shades = weeklyGrayPalette(mining.legend);
  doc.saveGraphicsState();doc.setGState(new doc.GState({opacity:PRINT_PLAN_OPACITY}));
  const projected = projectMiningPlan(THREE, mining.segments, source.camera, origin, source.width, source.height, mining.elevation, source.id).sort((a,b) => a.week.localeCompare(b.week));
  for (const group of projected) {
    if(monochrome)doc.setFillColor(shades.get(group.week) ?? 145);else doc.setFillColor(...rgb(group.color));
    for (const polygon of group.polygons) {
      const points = polygon.map(p => [rect.x + p[0] * rect.w / source.width, rect.y + p[1] * rect.h / source.height]);
      doc.lines(points.slice(1).map((p,i) => [p[0]-points[i][0], p[1]-points[i][1]]), points[0][0], points[0][1], [1,1], 'F', true);
    }
  }
  doc.restoreGraphicsState();doc.setDrawColor(45);doc.setLineWidth(.12);
  for(const group of projected)for(const [a,b] of group.boundaries||[])doc.line(rect.x+a[0]*rect.w/source.width,rect.y+a[1]*rect.h/source.height,rect.x+b[0]*rect.w/source.width,rect.y+b[1]*rect.h/source.height);
}
function workMarkers(doc, THREE, mining, source, origin, rect) {
  if (!mining?.works?.length || source.id !== 'plan') return;
  const obstacles = projectMiningPlan(THREE, mining.segments, source.camera, origin, rect.w, rect.h, mining.elevation, source.id).flatMap(group => group.polygons);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(WEEK_DATE_STYLE.pdfPoints);
  if (mining.labels || mining.labelPlans?.length) obstacles.push(...dateLabelObstacles((mining.labelPlans || [mining]).flatMap(plan => weeklyAnchors(THREE, plan, origin, mining.elevation)), source.camera, rect.w, rect.h, text => doc.getTextWidth(text), WEEK_DATE_STYLE.pdfPoints * 25.4 / 72, 1));
  doc.setFont('helvetica', 'bold'); doc.setFontSize(6.5);
  const markers = layoutWorkMarkers(THREE, mining.works, source.camera, origin, rect.w, rect.h, { fontSize: 6.5 * 25.4 / 72, gap: .8, maxWidth: 38, measureText: text => doc.getTextWidth(text), elevation: mining.elevation, viewId: source.id, obstacles });
  doc.setDrawColor(60); doc.setTextColor(30); doc.setLineWidth(.15);
  for (const marker of markers) {
    const [a, b] = marker.leader; doc.line(rect.x + a[0], rect.y + a[1], rect.x + b[0], rect.y + b[1]);
  }
  for (const marker of markers) marker.lines.forEach((line, i) => doc.text(line, rect.x + marker.x, rect.y + marker.y + i * marker.lineHeight, { baseline: 'top' }));
}
function vectorGrid(doc, geometry, source, rect) {
  if (geometry.dense) throw Error('Aumenta la separación de la retícula antes de exportar.');
  const sx = rect.w / source.width, sy = rect.h / source.height;
  doc.setDrawColor(175); doc.setLineWidth(.1);
  for (const line of geometry.lines) doc.line(rect.x + line.a[0] * sx, rect.y + line.a[1] * sy, rect.x + line.b[0] * sx, rect.y + line.b[1] * sy);
  doc.setFont('helvetica','normal');doc.setFontSize(6.5);
  const scaled={lines:geometry.lines.map(line=>({...line,a:[line.a[0]*sx,line.a[1]*sy],b:[line.b[0]*sx,line.b[1]*sy]}))};
  const labels=layoutGridLabels(scaled,rect.w,rect.h,text=>doc.getTextWidth(text),{fontHeight:6.5*25.4/72,padding:.45,margin:.5,offset:.5});
  for (const label of labels) {
    const points=label.corners.map(p=>[rect.x+p[0],rect.y+p[1]]);
    doc.setFillColor(255);doc.lines(points.slice(1).map((p,i)=>[p[0]-points[i][0],p[1]-points[i][1]]),points[0][0],points[0][1],[1,1],'F',true);
    const c=Math.cos(label.angle),s=Math.sin(label.angle),half=doc.getTextWidth(label.text)/2,baseline=label.fontHeight*.32;
    doc.setTextColor(45);
    // Position the baseline explicitly; centered alignment in jsPDF shifts rotated text sideways.
    doc.text(label.text,rect.x+label.x-half*c-baseline*s,rect.y+label.y-half*s+baseline*c,{angle:-label.angle*180/Math.PI});
  }
}
export function scaleBarGeometry(source, rect, box) {
  const unitsPerMm = (source.camera.right - source.camera.left) / rect.w;
  const desired = unitsPerMm * 40, power = 10 ** Math.floor(Math.log10(desired));
  let units = Math.max(10, ([5, 2, 1].find(v => v * power <= desired) || 1) * power);
  while (units / unitsPerMm > box.w - 12) units /= 2;
  const values = new Set([0, 5, 10, units]);
  for (let decade = 10; decade <= units; decade *= 10) for (const n of [1, 2, 5]) if (n * decade <= units) values.add(n * decade);
  return { x: box.x + 4, y: box.y + box.h - 4, width: units / unitsPerMm, units, ticks: [...values].filter(v => v <= units).sort((a,b) => a-b).map(value => ({ value, offset: value / unitsPerMm })) };
}
function scaleBar(doc, source, rect, box) {
  const bar = scaleBarGeometry(source, rect, box), occupied = [];
  doc.setDrawColor(30); doc.setTextColor(30); doc.setLineWidth(.2); doc.line(bar.x, bar.y, bar.x + bar.width, bar.y);
  for (const tick of bar.ticks) doc.line(bar.x + tick.offset, bar.y - .8, bar.x + tick.offset, bar.y + .8);
  doc.setFont('helvetica','normal'); doc.setFontSize(5);
  // Place the fine 5/10 m labels first; stagger labels rather than lose these marks.
  const priority = [...bar.ticks].sort((a,b) => Number(![0,5,10,bar.units].includes(a.value)) - Number(![0,5,10,bar.units].includes(b.value)));
  for (const tick of priority) {
    const label = String(Number(tick.value.toFixed(4))) + (tick.value === bar.units ? ' m' : ''), w = doc.getTextWidth(label);
    const x = bar.x + tick.offset - (tick.value === 0 ? 0 : tick.value === bar.units ? w : w/2);
    for (const offset of [-1.8, 2.7, -4.8, -7.8]) {
      const y = bar.y + offset, r = { x, y: y-1.7, w, h: 1.9 };
      if (occupied.some(a => r.x < a.x+a.w+.3 && r.x+r.w+.3 > a.x && r.y < a.y+a.h && r.y+r.h > a.y)) continue;
      doc.text(label,x,y); occupied.push(r); break;
    }
  }
}

// Images are captured by the viewer; all labels, grid lines, legend and title block remain vector PDF elements.
export async function createPlanPdf({ THREE, jsPDF, data, options, sources, legend, origin, azimuth, capture, mining = null, topography = [], annotations = null }) {
  legend = combineWorkLegend(legend, mining?.works);
  const cards = annotations?.enabled ? groupAnnotationWorks(annotations.works || []) : [];
  const mosaic = options.layout === 'mosaic', margin = 10;
  const [width, height] = mosaic ? [(PAPER.letter[0] - margin * 2) * 2, (PAPER.letter[1] - margin * 2) * 2] : PAPER[options.paper] || PAPER.letter;
  const format = mosaic ? PAPER.letter : [width, height];
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format, compress: true });
  const bottom=bottomWorkLayout(doc,cards,width,height);
  if (options.monochrome) { const shades = weeklyGrayPalette(mining?.legend || legend); applyMonochromePalette(doc); legend = legend.map(item => ({ ...item, color: 0, monochrome: true, grayShade: shades.get(item.week) })); }
  doc.setProperties({ title: data.mine + ' · Planta y longitudinal', author: data.drawn, creator: 'MineCAD' });
  if (mosaic) {
    if (legendLayout(doc, legend, width-bottom.width).overflow) throw Error('La leyenda no cabe en el mosaico de cuatro hojas. Reduce las entradas manuales o usa una hoja mayor.');
    doc.advancedAPI();
    doc.beginFormObject(0, 0, width * doc.internal.scaleFactor, height * doc.internal.scaleFactor, new doc.Matrix(1, 0, 0, 1, 0, 0));
  }
  const pages = mosaic || options.layout === 'combined' ? [[sources.profile, sources.plan]] : [[sources.profile], [sources.plan]];
  for (let page = 0; page < pages.length; page++) {
    if (page) doc.addPage(format, 'landscape');
    const list = pages[page], available = titleBlockLayout(width,height,undefined,bottom.width,bottom.height).plotHeight;
    const annotationsLayout = cards.length>1 ? annotationPanel(width, height, available) : null;
    const boxes = proportionalViewBoxes(list,{x:10,y:8,w:annotationsLayout?.mainWidth ?? width-20,h:available});
    const interiors = boxes.map(viewInterior);
    const factor = Math.min(...list.map((source, i) => Math.min(interiors[i].w / source.width, interiors[i].h / source.height)));
    const scales = [];
    for (let i = 0; i < list.length; i++) {
      const source = list[i], box = boxes[i], rect = fitRectangle(source, interiors[i], factor);
      const image = await capture(source, rect);
      if (source.grid.enabled) vectorGrid(doc, gridForView(THREE, source, origin), source, rect);
      miningPlanBands(doc, THREE, mining, source, origin, rect, options.monochrome);
      doc.addImage(image, 'PNG', rect.x, rect.y, rect.w, rect.h, undefined, 'FAST');
      for (const group of projectTopography(THREE, topography, source.camera, source.width, source.height, source.id)) {
        doc.setDrawColor(...rgb(printColor(group.color))); doc.setLineWidth(.18);
        const at = p => [rect.x + p[0] * rect.w / source.width, rect.y + p[1] * rect.h / source.height];
        for (const [a, b] of group.segments) doc.line(...at(a), ...at(b));
      }
      if ((mining?.labels || mining?.labelPlans?.length) && !mining.blocked) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(WEEK_DATE_STYLE.pdfPoints);
        for (const anchor of (mining.labelPlans || [mining]).flatMap(plan => weeklyAnchors(THREE, plan, origin, mining.elevation))) {
          const p = anchor.point.project(source.camera);
          if (p.z < -1 || p.z > 1 || Math.abs(p.x) > .98 || Math.abs(p.y) > .9) continue;
          doc.setTextColor(...rgb(options.monochrome ? 0 : anchor.color));
          doc.text(anchor.text, rect.x + (p.x + 1) * rect.w / 2 + 1, rect.y + (1 - p.y) * rect.h / 2, { angle: 90, align: 'center' });
        }
      }
      workMarkers(doc, THREE, mining, source, origin, rect);
      doc.setDrawColor(65); doc.setLineWidth(.15); doc.rect(box.x, box.y, box.w, box.h);
      doc.setTextColor(25); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text(name(source.id) + (mining ? ' · ' + mining.title : ''), box.x + 3, box.y + 5);
      if (source.id === 'plan') northArrow(doc, source.camera, box.x + box.w - 12, box.y + 13);
      scaleBar(doc, source, rect, box);
      scales.push(Number(((source.camera.right - source.camera.left) * 1000 / rect.w).toFixed(1)));
    }
    if (annotationsLayout) drawAnnotationPanel(doc, cards, annotationsLayout.panel);
    const title = (list.length === 2 ? 'Vista longitudinal y vista en planta' : name(list[0].id)) + (mining ? ' · ' + mining.title : '');
    const scaleText = scales.every(n => n === scales[0]) ? 'Escala 1:' + scales[0] : 'Long. 1:' + scales[0] + ' · Planta 1:' + scales[1];
    titleBlock(doc, data, title, legend, width, height, scaleText, azimuth,bottom.width?cards:[],bottom);
    doc.setFontSize(6); doc.setTextColor(80); doc.text('Imprimir al 100% para conservar la escala · Coordenadas WCS · Unidades: m', width - 10, height - 5, { align: 'right' });
    if (mining) doc.text(mining.calendarNote || 'Plan: solo días del mes indicado; semanas de lunes a domingo.', 10, height - 5);
  }
  if (mosaic) {
    doc.endFormObject('plan-mosaic');
    doc.compatAPI();
    const [pw, ph] = PAPER.letter, tw = width / 2, th = height / 2;
    for (let tile = 0; tile < 4; tile++) {
      if (tile) doc.addPage(PAPER.letter, 'landscape');
      doc.advancedAPI();
      const col = tile % 2, row = Math.floor(tile / 2);
      doc.saveGraphicsState(); doc.rect(margin, margin, tw, th); doc.clip(); doc.discardPath();
      doc.doFormObject('plan-mosaic', new doc.Matrix(1, 0, 0, 1, margin - col * tw, margin - row * th));
      doc.restoreGraphicsState();
      doc.setDrawColor(0); doc.setTextColor(0); doc.setLineWidth(.15);
      for (const x of [margin, pw - margin]) for (const y of [margin, ph - margin]) {
        const sx = x === margin ? -1 : 1, sy = y === margin ? -1 : 1;
        doc.line(x + sx, y, x + sx * 4, y); doc.line(x, y + sy, x, y + sy * 4);
      }
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
      doc.text('Hoja ' + (tile + 1) + '/4 · ' + (row ? 'Inferior' : 'Superior') + ' ' + (col ? 'derecha' : 'izquierda') + ' · Imprimir al 100% y recortar por las marcas', margin, ph - 4);
      doc.compatAPI();
    }
  } else addLegendAppendix(doc, legend, data, format, width, height,width-bottom.width);
  return doc;
}
