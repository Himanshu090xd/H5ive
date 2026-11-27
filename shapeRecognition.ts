import { Point, ShapeObject } from '../types/h5ive';
import { uid } from '../utils/templates';

export function recognizeSmartShape(
  points: Point[],
  strokeColor: string,
  strokeWidth: number
): ShapeObject | null {
  if (points.length < 6) return null;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let pathLen = 0;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) {
      pathLen += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
    }
  }

  const w = maxX - minX;
  const h = maxY - minY;
  if (w < 16 && h < 16) return null;

  const start = points[0];
  const end = points[points.length - 1];
  const directDist = Math.hypot(end.x - start.x, end.y - start.y);

  if (directDist > 24 && pathLen / directDist < 1.12) {
    return {
      id: uid('shp'),
      type: 'shape',
      shape: 'line',
      x: start.x,
      y: start.y,
      width: end.x - start.x,
      height: end.y - start.y,
      strokeColor,
      fillColor: 'transparent',
      strokeWidth,
    };
  }

  const diag = Math.hypot(w, h);
  if (directDist >= diag * 0.35 || w < 24 || h < 24) return null;

  const cx = minX + w / 2;
  const cy = minY + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  let ellipseErr = 0;
  for (const p of points) {
    ellipseErr += Math.abs(Math.hypot((p.x - cx) / rx, (p.y - cy) / ry) - 1);
  }
  ellipseErr /= points.length;

  if (ellipseErr < 0.16) {
    return {
      id: uid('shp'),
      type: 'shape',
      shape: 'circle',
      x: minX,
      y: minY,
      width: w,
      height: h,
      strokeColor,
      fillColor: 'transparent',
      strokeWidth,
    };
  }

  const rectPerimeter = 2 * (w + h);
  if (Math.abs(pathLen - rectPerimeter) / rectPerimeter < 0.24) {
    const isSquare = Math.abs(w - h) < Math.max(w, h) * 0.18;
    const size = (w + h) / 2;
    return {
      id: uid('shp'),
      type: 'shape',
      shape: isSquare ? 'square' : 'rectangle',
      x: minX,
      y: minY,
      width: isSquare ? size : w,
      height: isSquare ? size : h,
      strokeColor,
      fillColor: 'transparent',
      strokeWidth,
    };
  }

  const triPerimeter = w + Math.hypot(w / 2, h) * 2;
  if (Math.abs(pathLen - triPerimeter) / triPerimeter < 0.25) {
    return {
      id: uid('shp'),
      type: 'shape',
      shape: 'triangle',
      x: minX,
      y: minY,
      width: w,
      height: h,
      strokeColor,
      fillColor: 'transparent',
      strokeWidth,
    };
  }

  return null;
}
