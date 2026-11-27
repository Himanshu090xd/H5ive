import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Download,
  Eraser,
  FileUp,
  Grid,
  Hand,
  Highlighter,
  Home,
  Image as ImageIcon,
  Lasso,
  Layers,
  Mic,
  MicOff,
  MousePointer2,
  Pen,
  Pencil,
  Plus,
  Presentation,
  Redo2,
  Ruler,
  Shapes,
  Sparkles,
  StickyNote,
  Table as TableIcon,
  Trash2,
  Type,
  Undo2,
  Users,
  Video,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BackgroundStyle,
  BoardObject,
  Camera,
  Language,
  MathInstrumentState,
  Page,
  Point,
  Project,
  RecordingSegment,
  SaveStatus,
  ShapeKind,
  ToolSettings,
  ToolType,
} from '../types/h5ive';
import { TRANSLATIONS } from '../i18n/translations';
import { getObjectBounds, renderFullPage, screenToWorld } from '../engine/CanvasRenderer';
import { recognizeSmartShape } from '../engine/shapeRecognition';
import { BACKGROUND_PRESETS, createBlankPage, uid } from '../utils/templates';
import { exportPagesToPdf, exportProjectJson, importPdfToPages } from '../utils/pdfUtils';
import { formatDuration, getSupportedRecordingMimeType } from '../utils/recordingUtils';

interface WhiteboardWorkspaceProps {
  project: Project;
  lang: Language;
  saveStatus: SaveStatus;
  onToggleLang: () => void;
  onUpdateProject: (updated: Project) => void;
  onGoHome: () => void;
}

const COLORS = ['#0F172A', '#FFFFFF', '#7C3AED', '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#EC4899'];

export const WhiteboardWorkspace: React.FC<WhiteboardWorkspaceProps> = ({
  project,
  lang,
  saveStatus,
  onToggleLang,
  onUpdateProject,
  onGoHome,
}) => {
  const t = TRANSLATIONS[lang];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileImageInputRef = useRef<HTMLInputElement>(null);
  const filePdfInputRef = useRef<HTMLInputElement>(null);

  const [activeTool, setActiveTool] = useState<ToolType>('pen');
  const [settings, setSettings] = useState<ToolSettings>({
    color: project.template === 'blackboard' ? '#FFFFFF' : '#0F172A',
    width: 4,
    opacity: 1,
    pressureSensitive: true,
    smartShape: false,
    eraserMode: 'stroke',
    eraserSize: 20,
    shapeKind: 'rectangle',
    shapeFill: 'transparent',
    fontFamily: 'Inter, sans-serif',
    fontSize: 20,
    bold: false,
    italic: false,
    align: 'left',
    textBg: 'transparent',
    stickyColor: '#FEF08A',
  });

  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 1 });
  const cameraRef = useRef<Camera>(camera);
  cameraRef.current = camera;

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const selectedIdsRef = useRef<Set<string>>(selectedIds);
  selectedIdsRef.current = selectedIds;

  const [mathState, setMathState] = useState<MathInstrumentState>({
    ruler: { visible: false, x: -180, y: -40, angle: 0, length: 360 },
    protractor: { visible: false, x: 0, y: 80, angle: 0, measureAngle: 45 },
    compass: { visible: false, x: 0, y: 0, radius: 100, angle: 0 },
  });
  const mathRef = useRef(mathState);
  mathRef.current = mathState;

  const [presentationMode, setPresentationMode] = useState(false);
  const [slideSorterOpen, setSlideSorterOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [collabOpen, setCollabOpen] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const historyRef = useRef<Record<string, { past: BoardObject[][]; future: BoardObject[][] }>>({});

  const [recStatus, setRecStatus] = useState<'idle' | 'recording'>('idle');
  const [recSeconds, setRecSeconds] = useState(0);
  const [micEnabled, setMicEnabled] = useState(true);
  const [segments, setSegments] = useState<RecordingSegment[]>([]);
  const [recError, setRecError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);

  const activePage = useMemo(
    () => project.pages.find((p) => p.id === project.activePageId) || project.pages[0],
    [project]
  );
  const activePageRef = useRef<Page>(activePage);
  activePageRef.current = activePage;

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; midX: number; midY: number } | null>(null);
  const drawingObjRef = useRef<BoardObject | null>(null);
  const dragStateRef = useRef<{
    mode: 'none' | 'pan' | 'draw' | 'move' | 'erase';
    startWorld: Point;
    lastScreen: { x: number; y: number };
  }>({ mode: 'none', startWorld: { x: 0, y: 0 }, lastScreen: { x: 0, y: 0 } });
  const laserPointsRef = useRef<{ x: number; y: number; t: number }[]>([]);
  const dirtyRef = useRef(true);
  const saveTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3000);
  }, []);

  const commitPageObjects = useCallback(
    (nextObjects: BoardObject[], recordHistory = true) => {
      const pageId = activePageRef.current.id;
      if (recordHistory) {
        if (!historyRef.current[pageId]) {
          historyRef.current[pageId] = { past: [], future: [] };
        }
        historyRef.current[pageId].past.push(JSON.parse(JSON.stringify(activePageRef.current.objects)));
        historyRef.current[pageId].future = [];
      }

      const nextPages = project.pages.map((p) =>
        p.id === pageId ? { ...p, objects: nextObjects } : p
      );
      const updated: Project = { ...project, pages: nextPages, updatedAt: Date.now() };
      dirtyRef.current = true;

      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        onUpdateProject(updated);
      }, 450);
    },
    [project, onUpdateProject]
  );

  const handleUndo = useCallback(() => {
    const pageId = activePageRef.current.id;
    const h = historyRef.current[pageId];
    if (!h || h.past.length === 0) return;
    const prev = h.past.pop()!;
    h.future.push(JSON.parse(JSON.stringify(activePageRef.current.objects)));
    const nextPages = project.pages.map((p) => (p.id === pageId ? { ...p, objects: prev } : p));
    onUpdateProject({ ...project, pages: nextPages, updatedAt: Date.now() });
    dirtyRef.current = true;
  }, [project, onUpdateProject]);

  const handleRedo = useCallback(() => {
    const pageId = activePageRef.current.id;
    const h = historyRef.current[pageId];
    if (!h || h.future.length === 0) return;
    const next = h.future.pop()!;
    h.past.push(JSON.parse(JSON.stringify(activePageRef.current.objects)));
    const nextPages = project.pages.map((p) => (p.id === pageId ? { ...p, objects: next } : p));
    onUpdateProject({ ...project, pages: nextPages, updatedAt: Date.now() });
    dirtyRef.current = true;
  }, [project, onUpdateProject]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      dirtyRef.current = true;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    const renderLoop = () => {
      const now = performance.now();
      const hasActiveLaser = laserPointsRef.current.some((p) => now - p.t < 1100);
      if (dirtyRef.current || hasActiveLaser) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
          const viewW = canvas.width / dpr;
          const viewH = canvas.height / dpr;
          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const previewPage: Page = drawingObjRef.current
            ? { ...activePageRef.current, objects: [...activePageRef.current.objects, drawingObjRef.current] }
            : activePageRef.current;
          renderFullPage(
            ctx,
            previewPage,
            cameraRef.current,
            viewW,
            viewH,
            selectedIdsRef.current,
            laserPointsRef.current,
            mathRef.current,
            () => {
              dirtyRef.current = true;
            }
          );
          ctx.restore();
        }
        dirtyRef.current = false;
      }
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);

    return () => {
      ro.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    dirtyRef.current = true;
  }, [activePage, camera, selectedIds, mathState]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIdsRef.current.size > 0) {
          e.preventDefault();
          const next = activePageRef.current.objects.filter((o) => !selectedIdsRef.current.has(o.id));
          setSelectedIds(new Set());
          commitPageObjects(next);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, commitPageObjects]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    activePointersRef.current.set(e.pointerId, { x: sx, y: sy });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      pinchRef.current = {
        dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
      };
      drawingObjRef.current = null;
      dragStateRef.current.mode = 'none';
      return;
    }

    const w = screenToWorld(sx, sy, cameraRef.current, rect.width, rect.height);

    if (activeTool === 'hand' || e.button === 1) {
      dragStateRef.current = { mode: 'pan', startWorld: w, lastScreen: { x: sx, y: sy } };
      return;
    }

    if (activeTool === 'laser') {
      laserPointsRef.current.push({ x: w.x, y: w.y, t: performance.now() });
      dragStateRef.current = { mode: 'draw', startWorld: w, lastScreen: { x: sx, y: sy } };
      dirtyRef.current = true;
      return;
    }

    if (activeTool === 'pen' || activeTool === 'pencil' || activeTool === 'highlighter') {
      drawingObjRef.current = {
        id: uid('str'),
        type: 'stroke',
        tool: activeTool,
        points: [{ x: w.x, y: w.y, pressure: e.pressure || 0.5 }],
        color: settings.color,
        width: activeTool === 'highlighter' ? Math.max(14, settings.width * 2.5) : settings.width,
        opacity: activeTool === 'pencil' ? Math.min(0.75, settings.opacity) : settings.opacity,
        pressureSensitive: settings.pressureSensitive,
      };
      dragStateRef.current = { mode: 'draw', startWorld: w, lastScreen: { x: sx, y: sy } };
      dirtyRef.current = true;
      return;
    }

    if (activeTool === 'eraser') {
      dragStateRef.current = { mode: 'erase', startWorld: w, lastScreen: { x: sx, y: sy } };
      const hit = activePageRef.current.objects.find((obj) => {
        const b = getObjectBounds(obj);
        return w.x >= b.x && w.x <= b.x + b.width && w.y >= b.y && w.y <= b.y + b.height;
      });
      if (hit) {
        commitPageObjects(activePageRef.current.objects.filter((o) => o.id !== hit.id));
      }
      return;
    }

    if (activeTool === 'shape') {
      drawingObjRef.current = {
        id: uid('shp'),
        type: 'shape',
        shape: settings.shapeKind,
        x: w.x,
        y: w.y,
        width: 1,
        height: 1,
        strokeColor: settings.color,
        fillColor: settings.shapeFill,
        strokeWidth: Math.max(2, settings.width),
      };
      dragStateRef.current = { mode: 'draw', startWorld: w, lastScreen: { x: sx, y: sy } };
      dirtyRef.current = true;
      return;
    }

    if (activeTool === 'text') {
      const txt: BoardObject = {
        id: uid('txt'),
        type: 'text',
        x: w.x,
        y: w.y,
        width: 240,
        height: 48,
        text: 'Editable text',
        fontFamily: settings.fontFamily,
        fontSize: settings.fontSize,
        bold: settings.bold,
        italic: settings.italic,
        align: settings.align,
        color: settings.color,
        backgroundColor: settings.textBg,
      };
      commitPageObjects([...activePageRef.current.objects, txt]);
      setSelectedIds(new Set([txt.id]));
      setActiveTool('select');
      return;
    }

    if (activeTool === 'sticky') {
      const note: BoardObject = {
        id: uid('stk'),
        type: 'sticky',
        x: w.x - 90,
        y: w.y - 70,
        width: 180,
        height: 140,
        text: 'Key teaching point...',
        color: settings.stickyColor,
      };
      commitPageObjects([...activePageRef.current.objects, note]);
      setSelectedIds(new Set([note.id]));
      setActiveTool('select');
      return;
    }

    if (activeTool === 'select' || activeTool === 'lasso') {
      const hit = [...activePageRef.current.objects].reverse().find((obj) => {
        const b = getObjectBounds(obj);
        return w.x >= b.x && w.x <= b.x + b.width && w.y >= b.y && w.y <= b.y + b.height;
      });
      if (hit) {
        if (!selectedIdsRef.current.has(hit.id)) {
          setSelectedIds(new Set([hit.id]));
        }
        dragStateRef.current = { mode: 'move', startWorld: w, lastScreen: { x: sx, y: sy } };
      } else {
        setSelectedIds(new Set());
        dragStateRef.current = { mode: 'pan', startWorld: w, lastScreen: { x: sx, y: sy } };
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: sx, y: sy });
    }

    if (activePointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const scale = dist / (pinchRef.current.dist || dist);
      const dx = midX - pinchRef.current.midX;
      const dy = midY - pinchRef.current.midY;
      setCamera((c) => ({
        x: c.x - dx / c.zoom,
        y: c.y - dy / c.zoom,
        zoom: Math.min(6, Math.max(0.15, c.zoom * scale)),
      }));
      pinchRef.current = { dist, midX, midY };
      return;
    }

    const mode = dragStateRef.current.mode;
    if (mode === 'none') return;

    if (mode === 'pan') {
      const dx = sx - dragStateRef.current.lastScreen.x;
      const dy = sy - dragStateRef.current.lastScreen.y;
      dragStateRef.current.lastScreen = { x: sx, y: sy };
      setCamera((c) => ({ ...c, x: c.x - dx / c.zoom, y: c.y - dy / c.zoom }));
      return;
    }

    const nativeEvt = e.nativeEvent as PointerEvent;
    const coalesced = typeof nativeEvt.getCoalescedEvents === 'function' ? nativeEvt.getCoalescedEvents() : [nativeEvt];

    for (const ce of coalesced) {
      const cx = ce.clientX - rect.left;
      const cy = ce.clientY - rect.top;
      const w = screenToWorld(cx, cy, cameraRef.current, rect.width, rect.height);

      if (activeTool === 'laser') {
        laserPointsRef.current.push({ x: w.x, y: w.y, t: performance.now() });
        dirtyRef.current = true;
      } else if (drawingObjRef.current?.type === 'stroke') {
        drawingObjRef.current.points.push({ x: w.x, y: w.y, pressure: ce.pressure || 0.5 });
        dirtyRef.current = true;
      } else if (drawingObjRef.current?.type === 'shape') {
        const s = dragStateRef.current.startWorld;
        drawingObjRef.current.width = w.x - s.x;
        drawingObjRef.current.height = w.y - s.y;
        dirtyRef.current = true;
      }
    }

    if (mode === 'move' && selectedIdsRef.current.size > 0) {
      const w = screenToWorld(sx, sy, cameraRef.current, rect.width, rect.height);
      const dx = w.x - dragStateRef.current.startWorld.x;
      const dy = w.y - dragStateRef.current.startWorld.y;
      dragStateRef.current.startWorld = w;
      const moved = activePageRef.current.objects.map((obj) => {
        if (!selectedIdsRef.current.has(obj.id)) return obj;
        if (obj.type === 'stroke') {
          return { ...obj, points: obj.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) };
        }
        return { ...obj, x: obj.x + dx, y: obj.y + dy };
      });
      commitPageObjects(moved, false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    if (drawingObjRef.current) {
      let finalObj: BoardObject = drawingObjRef.current;
      if (finalObj.type === 'stroke' && settings.smartShape && activeTool === 'pen') {
        const recognized = recognizeSmartShape(finalObj.points, finalObj.color, finalObj.width);
        if (recognized) finalObj = recognized;
      }
      drawingObjRef.current = null;
      commitPageObjects([...activePageRef.current.objects, finalObj]);
    } else if (dragStateRef.current.mode === 'move') {
      commitPageObjects(activePageRef.current.objects, true);
    }
    dragStateRef.current.mode = 'none';
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setCamera((c) => {
      const nextZoom = Math.min(6, Math.max(0.15, c.zoom * factor));
      const wx = (sx - rect.width / 2) / c.zoom + c.x;
      const wy = (sy - rect.height / 2) / c.zoom + c.y;
      return {
        zoom: nextZoom,
        x: wx - (sx - rect.width / 2) / nextZoom,
        y: wy - (sy - rect.height / 2) / nextZoom,
      };
    });
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const pdfPages = await importPdfToPages(file);
      const nextPages = [...project.pages, ...pdfPages];
      onUpdateProject({
        ...project,
        pages: nextPages,
        activePageId: pdfPages[0].id,
        updatedAt: Date.now(),
      });
      showToast(`Imported ${pdfPages.length} PDF page(s)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF import failed');
    } finally {
      e.target.value = '';
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const src = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 360 / img.width);
        const obj: BoardObject = {
          id: uid('img'),
          type: 'image',
          x: camera.x - (img.width * scale) / 2,
          y: camera.y - (img.height * scale) / 2,
          width: img.width * scale,
          height: img.height * scale,
          src,
          naturalWidth: img.width,
          naturalHeight: img.height,
        };
        commitPageObjects([...activePageRef.current.objects, obj]);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const renderPageOffscreen = async (page: Page): Promise<{ dataUrl: string; width: number; height: number }> => {
    const w = 1440;
    const h = 900;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d')!;
    renderFullPage(ctx, page, { x: 0, y: 0, zoom: 1 }, w, h, new Set(), [], mathRef.current);
    return { dataUrl: off.toDataURL('image/png'), width: w, height: h };
  };

  const handleExportImage = async (format: 'png' | 'jpeg') => {
    const { dataUrl } = await renderPageOffscreen(activePage);
    const a = document.createElement('a');
    a.href = format === 'png' ? dataUrl : dataUrl.replace('image/png', 'image/jpeg');
    a.download = `${project.title}_${activePage.name}.${format === 'png' ? 'png' : 'jpg'}`;
    a.click();
    showToast(`Exported ${format.toUpperCase()}`);
  };

  const handleExportPdf = async () => {
    await exportPagesToPdf(project.pages, renderPageOffscreen, project.title);
    showToast('Exported Multipage PDF');
  };

  const startRecording = async () => {
    setRecError(null);
    const canvas = canvasRef.current;
    const mime = getSupportedRecordingMimeType();
    if (!canvas || typeof canvas.captureStream !== 'function' || !mime) {
      setRecError('Canvas/MediaRecorder recording is not supported in this browser.');
      return;
    }
    try {
      const stream = canvas.captureStream(30);
      if (micEnabled && navigator.mediaDevices?.getUserMedia) {
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          audioStream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
        } catch {
          setRecError('Microphone permission denied — recording board visuals only.');
        }
      }
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      recChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recChunksRef.current, { type: mime });
        const url = URL.createObjectURL(blob);
        setSegments((prev) => [
          {
            id: uid('rec'),
            url,
            blob,
            mimeType: mime,
            durationSec: recSeconds,
            createdAt: Date.now(),
          },
          ...prev,
        ]);
      };
      recorder.start(500);
      mediaRecorderRef.current = recorder;
      setRecStatus('recording');
      setRecSeconds(0);
      recTimerRef.current = window.setInterval(() => setRecSeconds((s) => s + 1), 1000);
    } catch (err) {
      setRecError(err instanceof Error ? err.message : 'Unable to start recording');
    }
  };

  const stopRecording = () => {
    if (recTimerRef.current) window.clearInterval(recTimerRef.current);
    mediaRecorderRef.current?.stop();
    setRecStatus('idle');
  };

  const activePageIndex = project.pages.findIndex((p) => p.id === activePage.id);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#13151B] text-slate-100">
      {!presentationMode && (
        <header className="z-20 flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-[#181A22] px-3">
          <div className="flex items-center gap-2">
            <button
              onClick={onGoHome}
              title={t.home}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <Home className="h-4 w-4" />
            </button>
            <div className="hidden sm:block">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-white">{project.title}</span>
                <span className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-slate-400">
                  {saveStatus === 'saving' ? t.saving : saveStatus === 'error' ? t.saveFailed : t.saved}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button onClick={handleUndo} title={t.undo} className="rounded-xl p-2 text-slate-300 hover:bg-white/10">
              <Undo2 className="h-4 w-4" />
            </button>
            <button onClick={handleRedo} title={t.redo} className="rounded-xl p-2 text-slate-300 hover:bg-white/10">
              <Redo2 className="h-4 w-4" />
            </button>

            <div className="mx-1 hidden h-5 w-px bg-white/10 md:block" />

            <button
              onClick={() => setCamera((c) => ({ ...c, zoom: Math.max(0.2, c.zoom * 0.85) }))}
              className="hidden rounded-xl p-2 text-slate-300 hover:bg-white/10 sm:inline-flex"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              onClick={() => setCamera({ x: 0, y: 0, zoom: 1 })}
              className="rounded-lg bg-white/5 px-2 py-1 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              {Math.round(camera.zoom * 100)}%
            </button>
            <button
              onClick={() => setCamera((c) => ({ ...c, zoom: Math.min(6, c.zoom * 1.15) }))}
              className="hidden rounded-xl p-2 text-slate-300 hover:bg-white/10 sm:inline-flex"
            >
              <ZoomIn className="h-4 w-4" />
            </button>

            <input ref={filePdfInputRef} type="file" accept=".pdf,application/pdf" onChange={handlePdfUpload} className="hidden" />
            <button
              onClick={() => filePdfInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-xl bg-blue-600/20 px-2.5 py-1.5 text-xs font-medium text-blue-300 hover:bg-blue-600/30"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">{t.pdfImport}</span>
            </button>

            <button
              onClick={() => setRecordOpen((v) => !v)}
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium ${
                recStatus === 'recording' ? 'bg-red-600 text-white' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Video className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">
                {recStatus === 'recording' ? formatDuration(recSeconds) : t.record}
              </span>
            </button>

            <button
              onClick={() => setExportOpen(true)}
              className="flex items-center gap-1.5 rounded-xl bg-violet-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.export}</span>
            </button>

            <button
              onClick={() => setPresentationMode(true)}
              title={t.present}
              className="rounded-xl bg-white/5 p-2 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <Presentation className="h-4 w-4" />
            </button>

            <button
              onClick={() => setCollabOpen(true)}
              title={t.collab}
              className="hidden rounded-xl bg-white/5 p-2 text-slate-300 hover:bg-white/10 sm:inline-flex"
            >
              <Users className="h-4 w-4" />
            </button>

            <button
              onClick={onToggleLang}
              className="hidden rounded-xl bg-white/5 px-2 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 md:inline-flex"
            >
              {lang === 'en' ? 'EN' : 'हिन्दी'}
            </button>
          </div>
        </header>
      )}

      <div className="relative flex flex-1 overflow-hidden">
        {!presentationMode && (
          <aside className="z-10 hidden w-14 shrink-0 flex-col items-center gap-1.5 overflow-y-auto border-r border-white/10 bg-[#181A22] py-3 md:flex">
            {[
              { id: 'select', icon: MousePointer2, label: t.select },
              { id: 'lasso', icon: Lasso, label: t.lasso },
              { id: 'hand', icon: Hand, label: t.hand },
              { id: 'pen', icon: Pen, label: t.pen },
              { id: 'pencil', icon: Pencil, label: t.pencil },
              { id: 'highlighter', icon: Highlighter, label: t.highlighter },
              { id: 'eraser', icon: Eraser, label: t.eraser },
              { id: 'laser', icon: Sparkles, label: t.laser },
              { id: 'shape', icon: Shapes, label: t.shapes },
              { id: 'text', icon: Type, label: t.text },
              { id: 'sticky', icon: StickyNote, label: t.sticky },
              { id: 'image', icon: ImageIcon, label: t.image },
              { id: 'math', icon: Compass, label: t.mathStudio },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTool === item.id;
              return (
                <button
                  key={item.id}
                  title={item.label}
                  onClick={() => {
                    if (item.id === 'image') fileImageInputRef.current?.click();
                    else setActiveTool(item.id as ToolType);
                  }}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
                    active ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/30' : 'text-slate-400 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </aside>
        )}

        <input ref={fileImageInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />

        <div ref={containerRef} className="relative flex-1 overflow-hidden bg-[#0D0E12]">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            className="ink-canvas block h-full w-full"
          />

          {presentationMode && (
            <div className="fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-white/15 bg-[#181A22]/90 px-4 py-2 shadow-2xl backdrop-blur-md">
              <button
                onClick={() => {
                  if (activePageIndex > 0) {
                    onUpdateProject({ ...project, activePageId: project.pages[activePageIndex - 1].id });
                  }
                }}
                className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-medium text-slate-200">
                {activePageIndex + 1} / {project.pages.length}
              </span>
              <button
                onClick={() => {
                  if (activePageIndex < project.pages.length - 1) {
                    onUpdateProject({ ...project, activePageId: project.pages[activePageIndex + 1].id });
                  }
                }}
                className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                onClick={() => setActiveTool('laser')}
                className={`rounded-lg px-2.5 py-1 text-xs ${activeTool === 'laser' ? 'bg-red-600 text-white' : 'text-slate-300'}`}
              >
                {t.laser}
              </button>
              <button
                onClick={() => setPresentationMode(false)}
                className="rounded-lg bg-violet-600 px-3 py-1 text-xs font-semibold text-white"
              >
                {t.exitPresent}
              </button>
            </div>
          )}

          {toast && (
            <div className="fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-xl border border-white/10 bg-[#1C1F28] px-4 py-2 text-xs font-medium text-white shadow-xl">
              {toast}
            </div>
          )}
        </div>

        {!presentationMode && (
          <aside className="hidden w-64 shrink-0 flex-col gap-4 overflow-y-auto border-l border-white/10 bg-[#181A22] p-4 lg:flex">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t.properties}</span>
              <button onClick={() => setClearConfirmOpen(true)} className="text-xs text-red-400 hover:underline">
                {t.clearPage}
              </button>
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-slate-300">{t.color}</label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setSettings((s) => ({ ...s, color: c }))}
                    className={`h-6 w-6 rounded-full border ${
                      settings.color === c ? 'ring-2 ring-violet-500 ring-offset-2 ring-offset-[#181A22]' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-300">
                <span>{t.thickness}</span>
                <span>{settings.width}px</span>
              </div>
              <input
                type="range"
                min={1}
                max={32}
                value={settings.width}
                onChange={(e) => setSettings((s) => ({ ...s, width: Number(e.target.value) }))}
                className="w-full accent-violet-500"
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center justify-between text-xs text-slate-300">
                <span>{t.pressure}</span>
                <input
                  type="checkbox"
                  checked={settings.pressureSensitive}
                  onChange={(e) => setSettings((s) => ({ ...s, pressureSensitive: e.target.checked }))}
                  className="accent-violet-500"
                />
              </label>
              <label className="flex items-center justify-between text-xs text-slate-300">
                <span>{t.smartShape}</span>
                <input
                  type="checkbox"
                  checked={settings.smartShape}
                  onChange={(e) => setSettings((s) => ({ ...s, smartShape: e.target.checked }))}
                  className="accent-violet-500"
                />
              </label>
            </div>

            {activeTool === 'shape' && (
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-300">{t.shapes}</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      'rectangle',
                      'square',
                      'circle',
                      'triangle',
                      'polygon',
                      'line',
                      'arrow',
                      'double-arrow',
                      'curved-arrow',
                      'speech-bubble',
                    ] as ShapeKind[]
                  ).map((sk) => (
                    <button
                      key={sk}
                      onClick={() => setSettings((s) => ({ ...s, shapeKind: sk }))}
                      className={`rounded-lg px-2 py-1.5 text-[11px] capitalize ${
                        settings.shapeKind === sk ? 'bg-violet-600 text-white' : 'bg-white/5 text-slate-300'
                      }`}
                    >
                      {sk.replace('-', ' ')}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-white/10 pt-3">
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                {t.mathStudio}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() =>
                    setMathState((m) => ({ ...m, ruler: { ...m.ruler, visible: !m.ruler.visible } }))
                  }
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs ${
                    mathState.ruler.visible ? 'bg-blue-600 text-white' : 'bg-white/5 text-slate-300'
                  }`}
                >
                  <Ruler className="h-3.5 w-3.5" />
                  {t.ruler}
                </button>
                <button
                  onClick={() =>
                    setMathState((m) => ({
                      ...m,
                      protractor: { ...m.protractor, visible: !m.protractor.visible },
                    }))
                  }
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs ${
                    mathState.protractor.visible ? 'bg-blue-600 text-white' : 'bg-white/5 text-slate-300'
                  }`}
                >
                  <Compass className="h-3.5 w-3.5" />
                  {t.protractor}
                </button>
                <button
                  onClick={() => {
                    const tbl: BoardObject = {
                      id: uid('tbl'),
                      type: 'table',
                      x: camera.x - 150,
                      y: camera.y - 90,
                      width: 300,
                      height: 180,
                      rows: 3,
                      cols: 3,
                      cells: [
                        ['x', 'f(x)', 'Notes'],
                        ['0', '0', 'Origin'],
                        ['1', '2', 'Linear'],
                      ],
                      headerBg: '#7C3AED',
                      borderColor: '#CBD5E1',
                      textColor: '#0F172A',
                    };
                    commitPageObjects([...activePage.objects, tbl]);
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-2 text-xs text-slate-300 hover:bg-white/10"
                >
                  <TableIcon className="h-3.5 w-3.5" />
                  {t.insertTable}
                </button>
                <button
                  onClick={() => {
                    const grp: BoardObject = {
                      id: uid('graph'),
                      type: 'graph',
                      x: camera.x - 180,
                      y: camera.y - 140,
                      width: 360,
                      height: 280,
                      expression: 'x^2 - 2',
                      xMin: -5,
                      xMax: 5,
                      yMin: -4,
                      yMax: 6,
                      xLabel: 'x',
                      yLabel: 'y',
                      lineColor: '#3B82F6',
                      points: [{ x: 0, y: -2 }],
                    };
                    commitPageObjects([...activePage.objects, grp]);
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-2 text-xs text-slate-300 hover:bg-white/10"
                >
                  <Grid className="h-3.5 w-3.5" />
                  {t.insertGraph}
                </button>
              </div>
            </div>

            <div className="border-t border-white/10 pt-3">
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                {t.background}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(BACKGROUND_PRESETS) as BackgroundStyle[]).map((style) => (
                  <button
                    key={style}
                    onClick={() => {
                      const nextPages = project.pages.map((p) =>
                        p.id === activePage.id ? { ...p, background: { ...BACKGROUND_PRESETS[style] } } : p
                      );
                      onUpdateProject({ ...project, pages: nextPages, updatedAt: Date.now() });
                    }}
                    className={`rounded-lg px-2 py-1.5 text-[11px] capitalize ${
                      activePage.background.style === style
                        ? 'bg-violet-600 text-white'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>

      {!presentationMode && (
        <footer className="z-20 flex h-12 shrink-0 items-center justify-between border-t border-white/10 bg-[#181A22] px-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              onClick={() => setSlideSorterOpen(true)}
              className="flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10"
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.slideSorter}</span>
            </button>
            {project.pages.map((p, idx) => (
              <button
                key={p.id}
                onClick={() => onUpdateProject({ ...project, activePageId: p.id })}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                  p.id === activePage.id ? 'bg-violet-600 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {idx + 1}. {p.name}
              </button>
            ))}
            <button
              onClick={() => {
                const newP = createBlankPage(`Page ${project.pages.length + 1}`, activePage.background.style);
                onUpdateProject({
                  ...project,
                  pages: [...project.pages, newP],
                  activePageId: newP.id,
                  updatedAt: Date.now(),
                });
              }}
              className="flex items-center gap-1 rounded-lg border border-dashed border-white/20 px-2 py-1 text-xs text-slate-300 hover:border-violet-400"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.addPage}
            </button>
          </div>

          <div className="flex items-center gap-1 md:hidden">
            {(['pen', 'highlighter', 'eraser', 'select'] as ToolType[]).map((tool) => (
              <button
                key={tool}
                onClick={() => setActiveTool(tool)}
                className={`rounded-lg px-2 py-1 text-xs capitalize ${
                  activeTool === tool ? 'bg-violet-600 text-white' : 'bg-white/5 text-slate-300'
                }`}
              >
                {tool}
              </button>
            ))}
          </div>
        </footer>
      )}

      {exportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#1C1F28] p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-white">{t.export}</h3>
            <div className="mt-4 space-y-2.5">
              <button
                onClick={() => handleExportImage('png')}
                className="w-full rounded-xl bg-white/5 px-4 py-2.5 text-left text-sm text-slate-200 hover:bg-white/10"
              >
                {t.exportPng}
              </button>
              <button
                onClick={() => handleExportImage('jpeg')}
                className="w-full rounded-xl bg-white/5 px-4 py-2.5 text-left text-sm text-slate-200 hover:bg-white/10"
              >
                {t.exportJpg}
              </button>
              <button
                onClick={handleExportPdf}
                className="w-full rounded-xl bg-blue-600/20 px-4 py-2.5 text-left text-sm font-medium text-blue-300 hover:bg-blue-600/30"
              >
                {t.exportPdf}
              </button>
              <button
                onClick={() => {
                  exportProjectJson(project);
                  showToast('Exported .h5ive project');
                }}
                className="w-full rounded-xl bg-violet-600/20 px-4 py-2.5 text-left text-sm font-medium text-violet-300 hover:bg-violet-600/30"
              >
                {t.exportH5ive}
              </button>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setExportOpen(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {recordOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#1C1F28] p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-white">{t.record}</h3>
            {recError && (
              <p className="mt-2 rounded-lg bg-red-500/15 p-2.5 text-xs text-red-300">{recError}</p>
            )}
            <div className="mt-4 flex items-center justify-between rounded-xl bg-[#13151B] p-3">
              <span className="font-mono text-lg font-bold text-white">{formatDuration(recSeconds)}</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setMicEnabled((m) => !m)}
                  className={`rounded-lg p-2 ${micEnabled ? 'bg-blue-600/20 text-blue-300' : 'bg-white/5 text-slate-400'}`}
                >
                  {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                </button>
                {recStatus === 'idle' ? (
                  <button
                    onClick={startRecording}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {t.startRec}
                  </button>
                ) : (
                  <button
                    onClick={stopRecording}
                    className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {t.stopRec}
                  </button>
                )}
              </div>
            </div>
            {segments.length > 0 && (
              <div className="mt-4 max-h-48 space-y-2 overflow-y-auto">
                {segments.map((seg, i) => (
                  <div key={seg.id} className="rounded-xl bg-[#13151B] p-2.5">
                    <div className="mb-1 flex items-center justify-between text-xs text-slate-300">
                      <span>Recording #{segments.length - i} ({formatDuration(seg.durationSec)})</span>
                      <a href={seg.url} download={`h5ive_lesson_${i + 1}.webm`} className="text-violet-400 underline">
                        Download
                      </a>
                    </div>
                    <video src={seg.url} controls className="w-full rounded-lg" />
                  </div>
                ))}
              </div>
            )}
            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setRecordOpen(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {collabOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#1C1F28] p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-white">{t.collabNotice}</h3>
            <p className="mt-2 text-sm text-slate-300">{t.collabDesc}</p>
            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setCollabOpen(false)}
                className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {clearConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#1C1F28] p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-white">{t.confirmClearTitle}</h3>
            <p className="mt-2 text-sm text-slate-300">{t.confirmClearMsg}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setClearConfirmOpen(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => {
                  commitPageObjects([]);
                  setClearConfirmOpen(false);
                }}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white"
              >
                {t.clearPage}
              </button>
            </div>
          </div>
        </div>
      )}

      {slideSorterOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-white/10 bg-[#1C1F28] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">{t.slideSorter}</h3>
              <button onClick={() => setSlideSorterOpen(false)} className="text-xs text-slate-400 hover:text-white">
                {t.cancel}
              </button>
            </div>
            <div className="grid max-h-[60vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
              {project.pages.map((p, idx) => (
                <div
                  key={p.id}
                  className={`rounded-xl border p-3 ${
                    p.id === activePage.id ? 'border-violet-500 bg-violet-500/10' : 'border-white/10 bg-[#13151B]'
                  }`}
                >
                  <div
                    onClick={() => {
                      onUpdateProject({ ...project, activePageId: p.id });
                      setSlideSorterOpen(false);
                    }}
                    className="mb-2 flex h-24 cursor-pointer items-center justify-center rounded-lg border border-white/10 text-xs font-medium"
                    style={{ backgroundColor: p.background.color, color: p.background.style === 'blackboard' ? '#fff' : '#0f172a' }}
                  >
                    {idx + 1}. {p.name}
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <button
                      onClick={() => {
                        const copy: Page = { ...JSON.parse(JSON.stringify(p)), id: uid('page'), name: `${p.name} (Copy)` };
                        const next = [...project.pages];
                        next.splice(idx + 1, 0, copy);
                        onUpdateProject({ ...project, pages: next, activePageId: copy.id, updatedAt: Date.now() });
                      }}
                      className="text-slate-300 hover:text-white"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    {project.pages.length > 1 && (
                      <button
                        onClick={() => {
                          const next = project.pages.filter((x) => x.id !== p.id);
                          const nextActive = p.id === activePage.id ? next[0].id : activePage.id;
                          onUpdateProject({ ...project, pages: next, activePageId: nextActive, updatedAt: Date.now() });
                        }}
                        className="text-red-400 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
