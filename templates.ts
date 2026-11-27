import { BackgroundConfig, BackgroundStyle, Page, Project, TemplateId } from '../types/h5ive';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export const BACKGROUND_PRESETS: Record<BackgroundStyle, BackgroundConfig> = {
  white: { style: 'white', color: '#FFFFFF', gridColor: '#E2E8F0', gridSize: 32 },
  blackboard: { style: 'blackboard', color: '#14261C', gridColor: '#244030', gridSize: 32 },
  'dark-grey': { style: 'dark-grey', color: '#1E2129', gridColor: '#2E3340', gridSize: 32 },
  cream: { style: 'cream', color: '#FDF8EC', gridColor: '#E8DFC5', gridSize: 32 },
  ruled: { style: 'ruled', color: '#FDFBF7', gridColor: '#CBD5E1', gridSize: 36 },
  graph: { style: 'graph', color: '#FFFFFF', gridColor: '#CBD5E1', gridSize: 28 },
  dotted: { style: 'dotted', color: '#FFFFFF', gridColor: '#94A3B8', gridSize: 28 },
  square: { style: 'square', color: '#FFFFFF', gridColor: '#CBD5E1', gridSize: 40 },
  engineering: { style: 'engineering', color: '#F4F9F4', gridColor: '#A7D7B8', gridSize: 24 },
};

export function createBlankPage(name = 'Page 1', style: BackgroundStyle = 'white'): Page {
  return {
    id: uid('page'),
    name,
    background: { ...BACKGROUND_PRESETS[style] },
    objects: [],
  };
}

export function createProjectFromTemplate(template: TemplateId, title?: string, folder = 'General'): Project {
  const now = Date.now();
  let page: Page;
  let defaultTitle = 'Untitled Board';

  switch (template) {
    case 'blackboard':
      defaultTitle = 'Blackboard Lecture';
      page = createBlankPage('Board 1', 'blackboard');
      page.objects.push({
        id: uid('txt'),
        type: 'text',
        x: -260,
        y: -180,
        width: 520,
        height: 60,
        text: 'Lecture Notes — Today’s Topic',
        fontFamily: 'Inter, sans-serif',
        fontSize: 28,
        bold: true,
        italic: false,
        align: 'center',
        color: '#F8FAFC',
        backgroundColor: 'transparent',
      });
      break;
    case 'ruled':
      defaultTitle = 'Ruled Notebook';
      page = createBlankPage('Notes 1', 'ruled');
      break;
    case 'math-grid':
      defaultTitle = 'Mathematics Grid';
      page = createBlankPage('Math Grid', 'graph');
      page.objects.push({
        id: uid('graph'),
        type: 'graph',
        x: -220,
        y: -170,
        width: 440,
        height: 340,
        expression: 'sin(x) * 2',
        xMin: -6,
        xMax: 6,
        yMin: -4,
        yMax: 4,
        xLabel: 'x',
        yLabel: 'f(x)',
        lineColor: '#7C3AED',
        points: [],
      });
      break;
    case 'science-diagram':
      defaultTitle = 'Science Diagram';
      page = createBlankPage('Diagram 1', 'dotted');
      page.objects.push({
        id: uid('txt'),
        type: 'text',
        x: -220,
        y: -220,
        width: 440,
        height: 50,
        text: 'Experiment & Observation Diagram',
        fontFamily: 'Inter, sans-serif',
        fontSize: 22,
        bold: true,
        italic: false,
        align: 'center',
        color: '#0F172A',
        backgroundColor: 'transparent',
      });
      break;
    case 'mind-map':
      defaultTitle = 'Mind Map';
      page = createBlankPage('Mind Map', 'dotted');
      page.objects.push(
        {
          id: uid('shp'),
          type: 'shape',
          shape: 'circle',
          x: -90,
          y: -45,
          width: 180,
          height: 90,
          strokeColor: '#7C3AED',
          fillColor: '#EDE9FE',
          strokeWidth: 2.5,
        },
        {
          id: uid('txt'),
          type: 'text',
          x: -75,
          y: -20,
          width: 150,
          height: 40,
          text: 'Central Concept',
          fontFamily: 'Inter, sans-serif',
          fontSize: 18,
          bold: true,
          italic: false,
          align: 'center',
          color: '#4C1D95',
          backgroundColor: 'transparent',
        }
      );
      break;
    case 'flowchart':
      defaultTitle = 'Flowchart';
      page = createBlankPage('Flowchart', 'square');
      page.objects.push(
        {
          id: uid('shp'),
          type: 'shape',
          shape: 'rectangle',
          x: -100,
          y: -160,
          width: 200,
          height: 64,
          strokeColor: '#3B82F6',
          fillColor: '#EFF6FF',
          strokeWidth: 2,
        },
        {
          id: uid('txt'),
          type: 'text',
          x: -85,
          y: -145,
          width: 170,
          height: 36,
          text: 'Start Process',
          fontFamily: 'Inter, sans-serif',
          fontSize: 16,
          bold: true,
          italic: false,
          align: 'center',
          color: '#1E3A8A',
          backgroundColor: 'transparent',
        },
        {
          id: uid('shp'),
          type: 'shape',
          shape: 'arrow',
          x: 0,
          y: -90,
          width: 0,
          height: 80,
          strokeColor: '#475569',
          fillColor: 'transparent',
          strokeWidth: 2.5,
        }
      );
      break;
    case 'lesson-presentation':
      defaultTitle = 'Lesson Presentation';
      page = createBlankPage('Slide 1', 'white');
      page.objects.push(
        {
          id: uid('shp'),
          type: 'shape',
          shape: 'rectangle',
          x: -440,
          y: -250,
          width: 880,
          height: 500,
          strokeColor: '#CBD5E1',
          fillColor: '#FFFFFF',
          strokeWidth: 2,
        },
        {
          id: uid('txt'),
          type: 'text',
          x: -340,
          y: -70,
          width: 680,
          height: 80,
          text: 'Lesson Title & Learning Objectives',
          fontFamily: 'Inter, sans-serif',
          fontSize: 32,
          bold: true,
          italic: false,
          align: 'center',
          color: '#0F172A',
          backgroundColor: 'transparent',
        }
      );
      break;
    case 'blank':
    default:
      defaultTitle = 'Blank Whiteboard';
      page = createBlankPage('Page 1', 'white');
      break;
  }

  return {
    id: uid('proj'),
    title: title || defaultTitle,
    folder,
    template,
    createdAt: now,
    updatedAt: now,
    activePageId: page.id,
    pages: [page],
  };
}
