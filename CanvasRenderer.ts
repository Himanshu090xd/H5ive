import {
  BackgroundConfig,
  BoardObject,
  Camera,
  GraphObject,
  MathInstrumentState,
  Page,
  Point,
  ShapeObject,
  StickyNoteObject,
  StrokeObject,
  TableObject,
  TextObject,
} from '../types/h5ive';
import { evaluateMathExpression } from '../utils/mathEval';

const imageCache = new Map<string, HTMLImageElement>();

export function getCachedImage(src: string, onLoad?: () => void): HTMLImageElement | null {
  const existing = imageCache.get(src);
  if (existing) {
    return existing.complete ? existing : null;
  }
  const img = new Image();
  img.onload = () => onLoad?.();
  img.src = src;
  imageCache.set(src, img);
  return img.complete ? img : null;
}

export function screenToWorld(sx: number, sy: number, camera: Camera, width: number, height: number): Point {
  return {
    x: (sx - width / 2) / camera.zoom + camera.x,
    y: (sy - height / 2) / camera.zoom + camera.y,
  };
}

export function getObjectBounds(obj: BoardObject): { x: number; y: number; width: number; height: number } {
  if (obj.type === 'stroke') {
    if (obj.points.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of obj.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const pad = obj.width / 2 + 4;
    return { x: minX - pad, y: minY - pad, width: maxX - minX + pad * 2, height: maxY - minY + pad * 2 };
  }
  if (obj.type === 'shape' && (obj.shape === 'line' || obj.shape === 'arrow' || obj.shape === 'double-arrow' || obj.shape === 'curved-arrow')) {
    return {
      x: Math.min(obj.x, obj.x + obj.width) - 8,
      y: Math.min(obj.y, obj.y + obj.height) - 8,
      width: Math.abs(obj.width) + 16,
      height: Math.abs(obj.height) + 16,
    };
  }
  return { x: obj.x, y: obj.y, width: obj.width, height: obj.height };
}

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  bg: BackgroundConfig,
  camera: Camera,
  viewWidth: number,
  viewHeight: number
): void {
  ctx.fillStyle = bg.color;
  ctx.fillRect(0, 0, viewWidth, viewHeight);

  if (bg.style === 'white' || bg.style === 'blackboard' || bg.style === 'dark-grey' || bg.style === 'cream') {
    return;
  }

  const topLeft = screenToWorld(0, 0, camera, viewWidth, viewHeight);
  const bottomRight = screenToWorld(viewWidth, viewHeight, camera, viewWidth, viewHeight);
  const step = bg.gridSize || 32;

  ctx.save();
  ctx.translate(viewWidth / 2, viewHeight / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  const startX = Math.floor(topLeft.x / step) * step;
  const endX = Math.ceil(bottomRight.x / step) * step;
  const startY = Math.floor(topLeft.y / step) * step;
  const endY = Math.ceil(bottomRight.y / step) * step;

  ctx.strokeStyle = bg.gridColor;
  ctx.fillStyle = bg.gridColor;
  const lineWidth = Math.max(0.5, 1 / camera.zoom);

  if (bg.style === 'ruled') {
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (let y = startY; y <= endY; y += step) {
      ctx.moveTo(topLeft.x, y);
      ctx.lineTo(bottomRight.x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
    ctx.beginPath();
    ctx.moveTo(-360, topLeft.y);
    ctx.lineTo(-360, bottomRight.y);
    ctx.stroke();
  } else if (bg.style === 'dotted') {
    const r = Math.max(1, 1.4 / camera.zoom);
    for (let x = startX; x <= endX; x += step) {
      for (let y = startY; y <= endY; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += step) {
      ctx.moveTo(x, topLeft.y);
      ctx.lineTo(x, bottomRight.y);
    }
    for (let y = startY; y <= endY; y += step) {
      ctx.moveTo(topLeft.x, y);
      ctx.lineTo(bottomRight.x, y);
    }
    ctx.stroke();

    if (bg.style === 'engineering') {
      ctx.lineWidth = lineWidth * 2;
      ctx.beginPath();
      for (let x = Math.floor(topLeft.x / (step * 5)) * step * 5; x <= endX; x += step * 5) {
        ctx.moveTo(x, topLeft.y);
        ctx.lineTo(x, bottomRight.y);
      }
      for (let y = Math.floor(topLeft.y / (step * 5)) * step * 5; y <= endY; y += step * 5) {
        ctx.moveTo(topLeft.x, y);
        ctx.lineTo(bottomRight.x, y);
      }
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawStroke(ctx: CanvasRenderingContext2D, stroke: StrokeObject): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke.color;
  ctx.globalAlpha = stroke.tool === 'highlighter' ? 0.34 : stroke.opacity;

  if (pts.length === 1) {
    ctx.fillStyle = stroke.color;
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (stroke.pressureSensitive && stroke.tool === 'pen') {
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const pressure = p1.pressure && p1.pressure > 0 ? p1.pressure : 0.5;
      ctx.lineWidth = Math.max(1, stroke.width * (0.45 + pressure * 1.1));
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  } else {
    ctx.lineWidth = stroke.width;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawArrowHead(ctx: CanvasRenderingContext2D, fromX: number, fromY: number, toX: number, toY: number, size: number): void {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(toX - size * Math.cos(angle - Math.PI / 6), toY - size * Math.sin(angle - Math.PI / 6));
  ctx.moveTo(toX, toY);
  ctx.lineTo(toX - size * Math.cos(angle + Math.PI / 6), toY - size * Math.sin(angle + Math.PI / 6));
  ctx.stroke();
}

export function drawShape(ctx: CanvasRenderingContext2D, s: ShapeObject): void {
  ctx.save();
  ctx.strokeStyle = s.strokeColor;
  ctx.fillStyle = s.fillColor || 'transparent';
  ctx.lineWidth = s.strokeWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const { x, y, width: w, height: h } = s;

  if (s.rotation) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.translate(cx, cy);
    ctx.rotate(s.rotation);
    ctx.translate(-cx, -cy);
  }

  ctx.beginPath();
  switch (s.shape) {
    case 'rectangle':
    case 'square':
      ctx.rect(x, y, w, h);
      if (s.fillColor && s.fillColor !== 'transparent') ctx.fill();
      ctx.stroke();
      break;
    case 'circle':
      ctx.ellipse(x + w / 2, y + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
      if (s.fillColor && s.fillColor !== 'transparent') ctx.fill();
      ctx.stroke();
      break;
    case 'triangle':
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      if (s.fillColor && s.fillColor !== 'transparent') ctx.fill();
      ctx.stroke();
      break;
    case 'polygon': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rx = Math.abs(w / 2);
      const ry = Math.abs(h / 2);
      for (let i = 0; i < 6; i++) {
        const a = (i * 2 * Math.PI) / 6 - Math.PI / 2;
        const px = cx + rx * Math.cos(a);
        const py = cy + ry * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (s.fillColor && s.fillColor !== 'transparent') ctx.fill();
      ctx.stroke();
      break;
    }
    case 'line':
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.stroke();
      break;
    case 'arrow':
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.stroke();
      drawArrowHead(ctx, x, y, x + w, y + h, Math.max(10, s.strokeWidth * 4));
      break;
    case 'double-arrow':
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.stroke();
      drawArrowHead(ctx, x, y, x + w, y + h, Math.max(10, s.strokeWidth * 4));
      drawArrowHead(ctx, x + w, y + h, x, y, Math.max(10, s.strokeWidth * 4));
      break;
    case 'curved-arrow': {
      const cx = x + w / 2;
      const cy = y - Math.abs(w) * 0.25;
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(cx, cy, x + w, y + h);
      ctx.stroke();
      drawArrowHead(ctx, cx, cy, x + w, y + h, Math.max(10, s.strokeWidth * 4));
      break;
    }
    case 'speech-bubble': {
      ctx.roundRect(x, y, w, Math.max(20, h - 14), 10);
      if (s.fillColor && s.fillColor !== 'transparent') ctx.fill();
      ctx.stroke();
      break;
    }
    case 'freeform':
      if (s.points && s.points.length > 1) {
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
        ctx.closePath();
        if (s.fillColor && s.fillColor !== 'transparent') ctx.fill();
        ctx.stroke();
      }
      break;
  }
  ctx.restore();
}

export function drawTextObject(ctx: CanvasRenderingContext2D, t: TextObject): void {
  ctx.save();
  if (t.backgroundColor && t.backgroundColor !== 'transparent') {
    ctx.fillStyle = t.backgroundColor;
    ctx.fillRect(t.x, t.y, t.width, t.height);
  }
  ctx.fillStyle = t.color;
  ctx.font = `${t.italic ? 'italic ' : ''}${t.bold ? 'bold ' : ''}${t.fontSize}px ${t.fontFamily}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = t.align;
  const lines = t.text.split('\n');
  const lineH = t.fontSize * 1.3;
  const xPos = t.align === 'center' ? t.x + t.width / 2 : t.align === 'right' ? t.x + t.width - 6 : t.x + 6;
  lines.forEach((line, idx) => ctx.fillText(line, xPos, t.y + 6 + idx * lineH, t.width - 12));
  ctx.restore();
}

export function drawStickyNote(ctx: CanvasRenderingContext2D, s: StickyNoteObject): void {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.22)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = s.color;
  ctx.beginPath();
  ctx.roundRect(s.x, s.y, s.width, s.height, 8);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#1E293B';
  ctx.font = '500 15px Inter, sans-serif';
  ctx.textBaseline = 'top';
  const words = s.text.split(/\s+/);
  let line = '';
  let yOff = s.y + 14;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > s.width - 24) {
      ctx.fillText(line, s.x + 12, yOff);
      line = w;
      yOff += 22;
    } else line = test;
  }
  if (line) ctx.fillText(line, s.x + 12, yOff);
  ctx.restore();
}

export function drawTableObject(ctx: CanvasRenderingContext2D, tbl: TableObject): void {
  ctx.save();
  const cellW = tbl.width / tbl.cols;
  const cellH = tbl.height / tbl.rows;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(tbl.x, tbl.y, tbl.width, tbl.height);
  for (let r = 0; r < tbl.rows; r++) {
    for (let c = 0; c < tbl.cols; c++) {
      const cx = tbl.x + c * cellW;
      const cy = tbl.y + r * cellH;
      if (r === 0) {
        ctx.fillStyle = tbl.headerBg;
        ctx.fillRect(cx, cy, cellW, cellH);
      }
      ctx.strokeStyle = tbl.borderColor;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cx, cy, cellW, cellH);
      ctx.fillStyle = r === 0 ? '#FFFFFF' : tbl.textColor;
      ctx.font = r === 0 ? 'bold 13px Inter, sans-serif' : '13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tbl.cells[r]?.[c] ?? '', cx + cellW / 2, cy + cellH / 2, cellW - 8);
    }
  }
  ctx.restore();
}

export function drawGraphObject(ctx: CanvasRenderingContext2D, g: GraphObject): void {
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.fillRect(g.x, g.y, g.width, g.height);
  ctx.strokeRect(g.x, g.y, g.width, g.height);

  const mapX = (vx: number) => g.x + ((vx - g.xMin) / (g.xMax - g.xMin)) * g.width;
  const mapY = (vy: number) => g.y + g.height - ((vy - g.yMin) / (g.yMax - g.yMin)) * g.height;

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = Math.ceil(g.xMin); gx <= Math.floor(g.xMax); gx++) {
    ctx.moveTo(mapX(gx), g.y);
    ctx.lineTo(mapX(gx), g.y + g.height);
  }
  for (let gy = Math.ceil(g.yMin); gy <= Math.floor(g.yMax); gy++) {
    ctx.moveTo(g.x, mapY(gy));
    ctx.lineTo(g.x + g.width, mapY(gy));
  }
  ctx.stroke();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (g.yMin <= 0 && g.yMax >= 0) {
    ctx.moveTo(g.x, mapY(0));
    ctx.lineTo(g.x + g.width, mapY(0));
  }
  if (g.xMin <= 0 && g.xMax >= 0) {
    ctx.moveTo(mapX(0), g.y);
    ctx.lineTo(mapX(0), g.y + g.height);
  }
  ctx.stroke();

  ctx.fillStyle = '#334155';
  ctx.font = 'bold 12px Inter, sans-serif';
  ctx.fillText(`y = ${g.expression}`, g.x + 10, g.y + 18);

  ctx.beginPath();
  ctx.rect(g.x, g.y, g.width, g.height);
  ctx.clip();
  ctx.strokeStyle = g.lineColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= 160; i++) {
    const vx = g.xMin + (i / 160) * (g.xMax - g.xMin);
    const vy = evaluateMathExpression(g.expression, vx);
    if (!Number.isFinite(vy)) {
      started = false;
      continue;
    }
    if (!started) {
      ctx.moveTo(mapX(vx), mapY(vy));
      started = true;
    } else ctx.lineTo(mapX(vx), mapY(vy));
  }
  ctx.stroke();
  ctx.restore();
}

export function drawBoardObject(ctx: CanvasRenderingContext2D, obj: BoardObject, onAssetLoad?: () => void): void {
  switch (obj.type) {
    case 'stroke': drawStroke(ctx, obj); break;
    case 'shape': drawShape(ctx, obj); break;
    case 'text': drawTextObject(ctx, obj); break;
    case 'sticky': drawStickyNote(ctx, obj); break;
    case 'table': drawTableObject(ctx, obj); break;
    case 'graph': drawGraphObject(ctx, obj); break;
    case 'image': {
      const img = getCachedImage(obj.src, onAssetLoad);
      if (img) ctx.drawImage(img, obj.x, obj.y, obj.width, obj.height);
      break;
    }
  }
}

export function drawMathInstruments(ctx: CanvasRenderingContext2D, math: MathInstrumentState): void {
  if (math.ruler.visible) {
    ctx.save();
    ctx.translate(math.ruler.x, math.ruler.y);
    ctx.rotate((math.ruler.angle * Math.PI) / 180);
    const len = math.ruler.length;
    ctx.fillStyle = 'rgba(254, 243, 199, 0.88)';
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 1.5;
    ctx.fillRect(0, 0, len, 46);
    ctx.strokeRect(0, 0, len, 46);
    ctx.fillStyle = '#78350F';
    ctx.font = '10px Inter, sans-serif';
    for (let x = 0; x <= len; x += 10) {
      const h = x % 50 === 0 ? 14 : 7;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      if (x % 50 === 0) ctx.fillText(`${x / 10}`, x + 2, 24);
    }
    ctx.restore();
  }
  if (math.protractor.visible) {
    ctx.save();
    ctx.translate(math.protractor.x, math.protractor.y);
    ctx.rotate((math.protractor.angle * Math.PI) / 180);
    const r = 130;
    ctx.fillStyle = 'rgba(219, 234, 254, 0.72)';
    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

export function renderFullPage(
  ctx: CanvasRenderingContext2D,
  page: Page,
  camera: Camera,
  viewWidth: number,
  viewHeight: number,
  selectedIds: Set<string>,
  laserPoints: { x: number; y: number; t: number }[],
  math: MathInstrumentState,
  onAssetLoad?: () => void
): void {
  drawBackground(ctx, page.background, camera, viewWidth, viewHeight);
  ctx.save();
  ctx.translate(viewWidth / 2, viewHeight / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  if (page.pdfPageImage) {
    const img = getCachedImage(page.pdfPageImage, onAssetLoad);
    if (img) {
      const w = page.pdfWidth || img.width / 2;
      const h = page.pdfHeight || img.height / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 18;
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }

  for (const obj of page.objects) drawBoardObject(ctx, obj, onAssetLoad);

  if (selectedIds.size > 0) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const obj of page.objects) {
      if (!selectedIds.has(obj.id)) continue;
      const b = getObjectBounds(obj);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.width);
      maxY = Math.max(maxY, b.y + b.height);
    }
    if (minX < Infinity) {
      const invZ = 1 / camera.zoom;
      ctx.strokeStyle = '#7C3AED';
      ctx.lineWidth = 1.8 * invZ;
      ctx.setLineDash([5 * invZ, 4 * invZ]);
      ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);
      ctx.setLineDash([]);
    }
  }

  drawMathInstruments(ctx, math);

  const now = performance.now();
  const activeLaser = laserPoints.filter((p) => now - p.t < 1100);
  if (activeLaser.length > 1) {
    for (let i = 1; i < activeLaser.length; i++) {
      const age = (now - activeLaser[i].t) / 1100;
      ctx.save();
      ctx.strokeStyle = '#EF4444';
      ctx.shadowColor = '#EF4444';
      ctx.shadowBlur = 10;
      ctx.globalAlpha = Math.max(0, 1 - age);
      ctx.lineWidth = (1 - age * 0.6) * 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(activeLaser[i - 1].x, activeLaser[i - 1].y);
      ctx.lineTo(activeLaser[i].x, activeLaser[i].y);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}
