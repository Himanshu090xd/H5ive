import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  FilePlus2,
  Folder,
  FolderPlus,
  Languages,
  LayoutGrid,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Language, Project, TemplateId } from '../types/h5ive';
import { TRANSLATIONS } from '../i18n/translations';
import { importProjectJson } from '../utils/pdfUtils';

interface HomeDashboardProps {
  projects: Project[];
  folders: string[];
  lang: Language;
  onToggleLang: () => void;
  onCreateProject: (template: TemplateId, folder: string) => void;
  onOpenProject: (project: Project) => void;
  onRenameProject: (id: string, title: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onCreateFolder: (name: string) => void;
  onImportProject: (project: Project) => void;
}

const TEMPLATES: { id: TemplateId; labelEn: string; labelHi: string; swatch: string; accent: string }[] = [
  { id: 'blank', labelEn: 'Blank Whiteboard', labelHi: 'सादा व्हाइटबोर्ड', swatch: '#FFFFFF', accent: '#3B82F6' },
  { id: 'blackboard', labelEn: 'Blackboard', labelHi: 'ब्लैकबोर्ड', swatch: '#14261C', accent: '#10B981' },
  { id: 'ruled', labelEn: 'Ruled Notebook', labelHi: 'रूलदार नोटबुक', swatch: '#FDFBF7', accent: '#64748B' },
  { id: 'math-grid', labelEn: 'Mathematics Grid', labelHi: 'गणित ग्रिड', swatch: '#FFFFFF', accent: '#7C3AED' },
  { id: 'science-diagram', labelEn: 'Science Diagram', labelHi: 'विज्ञान आरेख', swatch: '#FDF8EC', accent: '#0EA5E9' },
  { id: 'mind-map', labelEn: 'Mind Map Board', labelHi: 'माइंड मैप', swatch: '#F8FAFC', accent: '#8B5CF6' },
  { id: 'flowchart', labelEn: 'Flowchart Board', labelHi: 'फ़्लोचार्ट बोर्ड', swatch: '#FFFFFF', accent: '#2563EB' },
  { id: 'lesson-presentation', labelEn: 'Lesson Presentation', labelHi: 'पाठ प्रस्तुति', swatch: '#F1F5F9', accent: '#EC4899' },
];

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  projects,
  folders,
  lang,
  onToggleLang,
  onCreateProject,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onCreateFolder,
  onImportProject,
}) => {
  const t = TRANSLATIONS[lang];
  const [search, setSearch] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string>('ALL');
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [renameTarget, setRenameTarget] = useState<Project | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const matchesFolder = selectedFolder === 'ALL' || p.folder === selectedFolder;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q || p.title.toLowerCase().includes(q) || p.folder.toLowerCase().includes(q);
      return matchesFolder && matchesQuery;
    });
  }, [projects, selectedFolder, search]);

  const recentProjects = useMemo(() => projects.slice(0, 4), [projects]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const proj = await importProjectJson(file);
      onImportProject(proj);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import .h5ive file');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-[#13151B] text-slate-100">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#13151B]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-500 shadow-lg shadow-violet-600/25">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">{t.appName}</h1>
              <p className="text-xs text-slate-400">{t.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-64 rounded-xl border border-white/10 bg-[#1C1F28] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-400 outline-none focus:border-violet-500"
              />
            </div>

            <input
              ref={importInputRef}
              type="file"
              accept=".h5ive,.inkboard,.json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              onClick={() => importInputRef.current?.click()}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#1C1F28] px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-blue-500/50 hover:bg-[#232733]"
            >
              <Upload className="h-4 w-4 text-blue-400" />
              <span className="hidden md:inline">{t.importProject}</span>
            </button>

            <button
              onClick={onToggleLang}
              className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#1C1F28] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-violet-500/50"
            >
              <Languages className="h-4 w-4 text-violet-400" />
              <span>{lang === 'en' ? 'EN / हिन्दी' : 'हिन्दी / EN'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6">
        {errorMsg && (
          <div className="flex items-center justify-between rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg(null)} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        <div className="relative sm:hidden">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full rounded-xl border border-white/10 bg-[#1C1F28] py-2.5 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-400 outline-none focus:border-violet-500"
          />
        </div>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
              <FilePlus2 className="h-4 w-4 text-violet-400" />
              {t.templatesGallery}
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                onClick={() => onCreateProject(tpl.id, selectedFolder === 'ALL' ? 'General' : selectedFolder)}
                className="group flex flex-col items-start rounded-2xl border border-white/10 bg-[#191C24] p-3 text-left transition hover:-translate-y-0.5 hover:border-violet-500/60 hover:bg-[#1F232E]"
              >
                <div
                  className="mb-2.5 flex h-16 w-full items-center justify-center rounded-xl border border-black/10"
                  style={{ backgroundColor: tpl.swatch }}
                >
                  <div className="h-2.5 w-10 rounded-full" style={{ backgroundColor: tpl.accent }} />
                </div>
                <span className="line-clamp-2 text-xs font-medium text-slate-200 group-hover:text-white">
                  {lang === 'en' ? tpl.labelEn : tpl.labelHi}
                </span>
              </button>
            ))}
          </div>
        </section>

        {recentProjects.length > 0 && !search && selectedFolder === 'ALL' && (
          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
              {t.recentProjects}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {recentProjects.map((proj) => (
                <div
                  key={proj.id}
                  onClick={() => onOpenProject(proj)}
                  className="group cursor-pointer rounded-2xl border border-white/10 bg-[#191C24] p-4 transition hover:border-blue-500/60 hover:bg-[#1F232E]"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <span className="rounded-lg bg-violet-500/15 px-2 py-0.5 text-[11px] font-medium text-violet-300">
                      {proj.folder}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {proj.pages.length} {t.pagesCount}
                    </span>
                  </div>
                  <h3 className="truncate text-sm font-semibold text-white">{proj.title}</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    {t.lastEdited}: {new Date(proj.updatedAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <LayoutGrid className="h-4 w-4 text-blue-400" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">{t.allBoards}</h2>
              <div className="ml-2 flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => setSelectedFolder('ALL')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    selectedFolder === 'ALL'
                      ? 'bg-violet-600 text-white'
                      : 'bg-[#1C1F28] text-slate-300 hover:bg-[#252935]'
                  }`}
                >
                  {t.allFolders}
                </button>
                {folders.map((f) => (
                  <button
                    key={f}
                    onClick={() => setSelectedFolder(f)}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      selectedFolder === f
                        ? 'bg-violet-600 text-white'
                        : 'bg-[#1C1F28] text-slate-300 hover:bg-[#252935]'
                    }`}
                  >
                    <Folder className="h-3 w-3" />
                    {f}
                  </button>
                ))}
                <button
                  onClick={() => setNewFolderOpen(true)}
                  className="flex items-center gap-1 rounded-lg border border-dashed border-white/20 px-2.5 py-1 text-xs text-slate-300 hover:border-violet-400 hover:text-white"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  {t.newFolder}
                </button>
              </div>
            </div>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 bg-[#171A21] p-10 text-center text-sm text-slate-400">
              {t.noResults}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((proj) => (
                <div
                  key={proj.id}
                  className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#191C24] p-4 transition hover:border-white/20"
                >
                  <div onClick={() => onOpenProject(proj)} className="cursor-pointer">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="rounded-md bg-blue-500/15 px-2 py-0.5 text-[11px] font-medium text-blue-300">
                        {proj.folder}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {proj.pages.length} {t.pagesCount}
                      </span>
                    </div>
                    <h3 className="truncate text-base font-semibold text-white">{proj.title}</h3>
                    <p className="mt-1 text-xs text-slate-400">
                      {t.lastEdited}: {new Date(proj.updatedAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                    <button
                      onClick={() => onOpenProject(proj)}
                      className="rounded-lg bg-violet-600/90 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
                    >
                      {t.openBoard}
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        title={t.rename}
                        onClick={() => {
                          setRenameTarget(proj);
                          setRenameValue(proj.title);
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        title={t.duplicate}
                        onClick={() => onDuplicateProject(proj.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      <button
                        title={t.delete}
                        onClick={() => setDeleteTarget(proj)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/20 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#1C1F28] p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-white">{t.confirmDeleteTitle}</h3>
            <p className="mt-2 text-sm text-slate-300">
              {deleteTarget.title} — {t.confirmDeleteMsg}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => {
                  onDeleteProject(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500"
              >
                {t.delete}
              </button>
            </div>
          </div>
        </div>
      )}

      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#1C1F28] p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-white">{t.rename}</h3>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="mt-3 w-full rounded-xl border border-white/10 bg-[#13151B] px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setRenameTarget(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => {
                  if (renameValue.trim()) {
                    onRenameProject(renameTarget.id, renameValue.trim());
                  }
                  setRenameTarget(null);
                }}
                className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white"
              >
                {t.confirm}
              </button>
            </div>
          </div>
        </div>
      )}

      {newFolderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#1C1F28] p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-white">{t.newFolder}</h3>
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Physics, Grade 10..."
              className="mt-3 w-full rounded-xl border border-white/10 bg-[#13151B] px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setNewFolderOpen(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => {
                  if (newFolderName.trim()) {
                    onCreateFolder(newFolderName.trim());
                    setSelectedFolder(newFolderName.trim());
                  }
                  setNewFolderName('');
                  setNewFolderOpen(false);
                }}
                className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white"
              >
                {t.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
