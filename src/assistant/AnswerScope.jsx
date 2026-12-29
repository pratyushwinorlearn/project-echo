import React, { useEffect, useState } from 'react';

const STORAGE_KEY = 'echo-answer-scope';
const DEFAULT_SELECTION = { mode: 'interview', documents: '', interview: '' };

function readSelection() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return {
      mode: saved?.mode === 'documents' ? 'documents' : 'interview',
      documents: typeof saved?.documents === 'string' ? saved.documents : '',
      interview: typeof saved?.interview === 'string' ? saved.interview : ''
    };
  } catch {
    return DEFAULT_SELECTION;
  }
}

export function useAnswerScope() {
  const [selection, setSelection] = useState(readSelection);
  const [projects, setProjects] = useState(null);
  const [projectError, setProjectError] = useState('');

  useEffect(() => {
    let request = 0;
    let disposed = false;

    const loadProjects = async () => {
      const currentRequest = ++request;
      try {
        const result = await window.echoDesktop.listKnowledgeProjects();
        if (!disposed && request === currentRequest) {
          setProjects(Array.isArray(result) ? result : []);
          setProjectError('');
        }
      } catch {
        if (!disposed && request === currentRequest) {
          setProjects([]);
          setProjectError('Could not load projects.');
        }
      }
    };

    const syncSelection = (event) => {
      if (event.key === STORAGE_KEY) setSelection(readSelection());
    };

    void loadProjects();
    window.addEventListener('focus', loadProjects);
    window.addEventListener('storage', syncSelection);
    return () => {
      disposed = true;
      window.removeEventListener('focus', loadProjects);
      window.removeEventListener('storage', syncSelection);
    };
  }, []);

  const updateSelection = (change) => {
    const next = { ...selection, ...change };
    setSelection(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // The current window can still use the selection.
    }
  };

  const mode = selection.mode;
  const projectId = selection[mode];
  const selectedProject = projects?.find((project) => project.id === projectId);
  const loadingProjects = projects === null;
  const canAsk = Boolean(selectedProject) || (mode === 'interview' && !projectId);

  return {
    mode,
    projectId,
    selectedProject,
    projects: projects ?? [],
    loadingProjects,
    projectError,
    canAsk,
    setMode: (mode) => updateSelection({ mode }),
    setProjectId: (projectId) => updateSelection({ [mode]: projectId })
  };
}

export default function AnswerScopeControls({ scope, disabled }) {
  const { mode, projectId, projects, loadingProjects, projectError, selectedProject } = scope;

  return (
    <div className="answer-scope-controls no-drag">
      <select
        aria-label="Answer mode"
        title="Answer mode"
        value={mode}
        disabled={disabled}
        onChange={(event) => scope.setMode(event.target.value)}
      >
        <option value="documents">Documents</option>
        <option value="interview">Interview</option>
      </select>
      <select
        aria-label={mode === 'documents' ? 'Answer project' : 'Interview project (optional)'}
        title={selectedProject?.name || projectError || 'Project for document context'}
        value={projectId}
        disabled={disabled || loadingProjects}
        onChange={(event) => scope.setProjectId(event.target.value)}
      >
        <option value="">{mode === 'documents' ? 'Select a project' : 'No project'}</option>
        {projectId && !selectedProject && (
          <option value={projectId} disabled>
            {loadingProjects ? 'Loading projects…' : 'Project unavailable'}
          </option>
        )}
        {projects.map((project) => (
          <option key={project.id} value={project.id}>{project.name}</option>
        ))}
      </select>
    </div>
  );
}
