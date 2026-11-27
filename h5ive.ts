export type Language = 'en' | 'hi';

export type ToolType =
  | 'select'
  | 'lasso'
  | 'hand'
  | 'pen'
  | 'pencil'
  | 'highlighter'
  | 'eraser'
  | 'laser'
  | 'shape'
  | 'text'
  | 'sticky'
  | 'image'
  | 'math';

export type ShapeKind =
  | 'circle'
  | 'rectangle'
  | 'square'
  | 'triangle'
  | 'polygon'
  | 'line'
  | 'arrow'
  | 'double-arrow'
  | 'curved-arrow'
  | 'speech-bubble'
  | 'freeform';

export type BackgroundStyle =
  | 'white'
  | 'blackboard'
  | 'dark-grey'
  | 'cream'
  | 'ruled'
  | 'graph'
  | 'dotted'
  | 'square'
  | 'engineering';

export type TemplateId =
  | 'blank'
  | 'blackboard'
  | 'ruled'
  | 'math-grid'
  | 'science-diagram'
  | 'mind-map'
  | 'flowchart'
  | 'lesson-presentation';

export interface Point {
  x: number;
  y: number;
  pressure?: number;
  t?: number;
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface BaseObject {
  id: string;
  groupId?: string;
  rotation?: number;
}

export interface StrokeObject extends BaseObject {
  type: 'stroke';
  tool: 'pen' | 'pencil' | 'highlighter';
  points: Point[];
  color: string;
  width: number;
  opacity: number;
  pressureSensitive: boolean;
}

export interface ShapeObject extends BaseObject {
  type: 'shape';
  shape: ShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  points?: Point[];
}

export interface TextObject extends BaseObject {
  type: 'text';
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontFamily: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
  color: string;
  backgroundColor: string;
  isFormula?: boolean;
}

export interface StickyNoteObject extends BaseObject {
  type: 'sticky';
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  color: string;
}

export interface ImageObject extends BaseObject {
  type: 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  src: string;
  naturalWidth: number;
  naturalHeight: number;
}

export interface TableObject extends BaseObject {
  type: 'table';
  x: number;
  y: number;
  width: number;
  height: number;
  rows: number;
  cols: number;
  cells: string[][];
  headerBg: string;
  borderColor: string;
  textColor: string;
}

export interface GraphObject extends BaseObject {
  type: 'graph';
  x: number;
  y: number;
  width: number;
  height: number;
  expression: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  xLabel: string;
  yLabel: string;
  lineColor: string;
  points: { x: number; y: number }[];
}

export type BoardObject =
  | StrokeObject
  | ShapeObject
  | TextObject
  | StickyNoteObject
  | ImageObject
  | TableObject
  | GraphObject;

export interface BackgroundConfig {
  style: BackgroundStyle;
  color: string;
  gridColor: string;
  gridSize: number;
}

export interface Page {
  id: string;
  name: string;
  background: BackgroundConfig;
  objects: BoardObject[];
  pdfPageImage?: string;
  pdfWidth?: number;
  pdfHeight?: number;
}

export interface Project {
  id: string;
  title: string;
  folder: string;
  template: TemplateId;
  createdAt: number;
  updatedAt: number;
  activePageId: string;
  pages: Page[];
}

export interface ToolSettings {
  color: string;
  width: number;
  opacity: number;
  pressureSensitive: boolean;
  smartShape: boolean;
  eraserMode: 'stroke' | 'object';
  eraserSize: number;
  shapeKind: ShapeKind;
  shapeFill: string;
  fontFamily: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
  textBg: string;
  stickyColor: string;
}

export interface MathInstrumentState {
  ruler: { visible: boolean; x: number; y: number; angle: number; length: number };
  protractor: { visible: boolean; x: number; y: number; angle: number; measureAngle: number };
  compass: { visible: boolean; x: number; y: number; radius: number; angle: number };
}

export interface RecordingSegment {
  id: string;
  url: string;
  blob: Blob;
  mimeType: string;
  durationSec: number;
  createdAt: number;
}

export type SaveStatus = 'saved' | 'saving' | 'error';
