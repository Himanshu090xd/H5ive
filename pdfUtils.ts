import * as pdfjsLib from 'pdfjs-dist';
import { jsPDF } from 'jspdf';
import { Page, Project } from '../types/h5ive';
import { BACKGROUND_PRESETS, uid } from './templates';

pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

export async function importPdfToPages(file: File): Promise<Page[]> {
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    throw new Error('Unsupported file format. Please select a valid .pdf document.');
  }
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;
  const pages: Page[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const pdfPage = await pdf.getPage(i);
    const viewport = pdfPage.getViewport({ scale: 2.0 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to initialize 2D canvas for PDF rendering.');
    await pdfPage.render({ canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/png');
    pages.push({
      id: uid('page'),
      name: `${file.name.replace(/\.pdf$/i, '')} - p.${i}`,
      background: { ...BACKGROUND_PRESETS.white },
      objects: [],
      pdfPageImage: dataUrl,
      pdfWidth: viewport.width / 2,
      pdfHeight: viewport.height / 2,
    });
  }
  return pages;
}

export function exportProjectJson(project: Project): void {
  const payload = JSON.stringify({ format: 'h5ive', version: 1, project }, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${project.title.replace(/[^a-z0-9-_]/gi, '_')}.h5ive`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importProjectJson(file: File): Promise<Project> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  const proj: Project = parsed.project || parsed;
  if (!proj || !Array.isArray(proj.pages) || proj.pages.length === 0) {
    throw new Error('Invalid or corrupted .h5ive project file.');
  }
  return {
    ...proj,
    id: uid('proj'),
    updatedAt: Date.now(),
  };
}

export async function exportPagesToPdf(
  pages: Page[],
  renderPageToDataUrl: (page: Page) => Promise<{ dataUrl: string; width: number; height: number }>,
  filename: string
): Promise<void> {
  let doc: jsPDF | null = null;
  for (let i = 0; i < pages.length; i++) {
    const { dataUrl, width, height } = await renderPageToDataUrl(pages[i]);
    const orientation = width >= height ? 'landscape' : 'portrait';
    if (!doc) {
      doc = new jsPDF({ orientation, unit: 'px', format: [width, height] });
    } else {
      doc.addPage([width, height], orientation);
    }
    doc.addImage(dataUrl, 'PNG', 0, 0, width, height);
  }
  if (doc) {
    doc.save(`${filename.replace(/[^a-z0-9-_]/gi, '_')}.pdf`);
  }
}
