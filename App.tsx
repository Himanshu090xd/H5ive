import { useEffect, useState } from 'react';
import { HomeDashboard } from './components/HomeDashboard';
import { WhiteboardWorkspace } from './components/WhiteboardWorkspace';
import {
  deleteProjectById,
  getAllProjects,
  getFolders,
  saveFolders,
  saveProject,
} from './storage/indexedDb';
import { Language, Project, SaveStatus, TemplateId } from './types/h5ive';
import { createProjectFromTemplate, uid } from './utils/templates';

export function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [folders, setFolders] = useState<string[]>(['General', 'Mathematics', 'Science', 'Lectures']);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [lang, setLang] = useState<Language>('en');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');

  useEffect(() => {
    Promise.all([getAllProjects(), getFolders()]).then(([loadedProjects, loadedFolders]) => {
      if (loadedProjects.length === 0) {
        const starter = createProjectFromTemplate('blank', 'Welcome to H5IVE', 'General');
        saveProject(starter).then(() => setProjects([starter]));
      } else {
        setProjects(loadedProjects);
      }
      setFolders(loadedFolders);
    });
  }, []);

  const handleCreateProject = async (template: TemplateId, folder: string) => {
    const proj = createProjectFromTemplate(template, undefined, folder);
    await saveProject(proj);
    setProjects((prev) => [proj, ...prev]);
    setActiveProject(proj);
  };

  const handleUpdateProject = async (updated: Project) => {
    setSaveStatus('saving');
    setActiveProject(updated);
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    try {
      await saveProject(updated);
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  };

  const handleRenameProject = async (id: string, title: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const updated = { ...target, title, updatedAt: Date.now() };
    await saveProject(updated);
    setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
  };

  const handleDuplicateProject = async (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const copy: Project = {
      ...JSON.parse(JSON.stringify(target)),
      id: uid('proj'),
      title: `${target.title} (Copy)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await saveProject(copy);
    setProjects((prev) => [copy, ...prev]);
  };

  const handleDeleteProject = async (id: string) => {
    await deleteProjectById(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (activeProject?.id === id) setActiveProject(null);
  };

  const handleCreateFolder = async (name: string) => {
    if (folders.includes(name)) return;
    const next = [...folders, name];
    setFolders(next);
    await saveFolders(next);
  };

  const handleImportProject = async (proj: Project) => {
    await saveProject(proj);
    setProjects((prev) => [proj, ...prev]);
    setActiveProject(proj);
  };

  if (!activeProject) {
    return (
      <HomeDashboard
        projects={projects}
        folders={folders}
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
        onCreateProject={handleCreateProject}
        onOpenProject={(p) => setActiveProject(p)}
        onRenameProject={handleRenameProject}
        onDuplicateProject={handleDuplicateProject}
        onDeleteProject={handleDeleteProject}
        onCreateFolder={handleCreateFolder}
        onImportProject={handleImportProject}
      />
    );
  }

  return (
    <WhiteboardWorkspace
      project={activeProject}
      lang={lang}
      saveStatus={saveStatus}
      onToggleLang={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
      onUpdateProject={handleUpdateProject}
      onGoHome={() => setActiveProject(null)}
    />
  );
}

export default App;
