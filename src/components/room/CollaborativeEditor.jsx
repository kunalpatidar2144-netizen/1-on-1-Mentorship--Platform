import React, { useEffect, useMemo, useRef } from 'react';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import jsonWorker from 'monaco-editor/language/json/json.worker.js?worker';
import cssWorker from 'monaco-editor/language/css/css.worker.js?worker';
import htmlWorker from 'monaco-editor/language/html/html.worker.js?worker';
import tsWorker from 'monaco-editor/language/typescript/ts.worker.js?worker';
import { useTheme } from '@/context/ThemeContext.jsx';
import { getEditorLanguage } from '@/lib/editorLanguages.js';

if (typeof window !== 'undefined' && !window.MonacoEnvironment) {
  window.MonacoEnvironment = {
    getWorker(_moduleId, label) {
      if (label === 'json') {
        return new jsonWorker();
      }
      if (label === 'css' || label === 'scss' || label === 'less') {
        return new cssWorker();
      }
      if (label === 'html' || label === 'handlebars' || label === 'razor') {
        return new htmlWorker();
      }
      if (label === 'typescript' || label === 'javascript') {
        return new tsWorker();
      }
      return new editorWorker();
    },
  };
}

loader.config({ monaco });

let themesDefined = false;

function ensureMentorshipThemes(monacoInstance) {
  if (themesDefined || !monacoInstance?.editor?.defineTheme) return;

  monacoInstance.editor.defineTheme('mentorship-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '777777', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'D4CEFF' },
      { token: 'string', foreground: 'B6ECEE' },
      { token: 'number', foreground: 'DCE8A6' },
      { token: 'type', foreground: 'DDF5F6' },
    ],
    colors: {
      'editor.background': '#0B0B0D',
      'editor.foreground': '#F5F5F7',
      'editor.lineHighlightBackground': '#141418',
      'editor.selectionBackground': '#26233A',
      'editorLineNumber.foreground': '#6E6E77',
      'editorLineNumber.activeForeground': '#F5F5F7',
      'editorCursor.foreground': '#DDF5F6',
      'editorGutter.background': '#0B0B0D',
      'editorIndentGuide.background1': '#202026',
    },
  });

  monacoInstance.editor.defineTheme('mentorship-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '777777', fontStyle: 'italic' },
      { token: 'keyword', foreground: '4C3FB5' },
      { token: 'string', foreground: '0F766E' },
      { token: 'number', foreground: '6D28D9' },
      { token: 'type', foreground: '080808' },
    ],
    colors: {
      'editor.background': '#FFFFFF',
      'editor.foreground': '#080808',
      'editor.lineHighlightBackground': '#FAFAF8',
      'editor.selectionBackground': '#E9E4FF',
      'editorLineNumber.foreground': '#999999',
      'editorLineNumber.activeForeground': '#080808',
      'editorCursor.foreground': '#080808',
      'editorGutter.background': '#FFFFFF',
      'editorIndentGuide.background1': '#EAEAEA',
    },
  });

  themesDefined = true;
}

export function CollaborativeEditor({
  language,
  readOnly = false,
  isInitialSynced = true,
  syncStatus = 'connected',
  initialFallbackCode = '',
  onMountEditor,
  onRetrySync,
}) {
  const { isDark } = useTheme();
  const editorRef = useRef(null);
  const monacoRef = useRef(monaco);

  const langConfig = useMemo(() => getEditorLanguage(language), [language]);
  const effectiveReadOnly = readOnly || !isInitialSynced;

  useEffect(() => {
    ensureMentorshipThemes(monacoRef.current);
    if (monacoRef.current?.editor?.setTheme) {
      monacoRef.current.editor.setTheme(isDark ? 'mentorship-dark' : 'mentorship-light');
    }
  }, [isDark]);

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.updateOptions({ readOnly: effectiveReadOnly });
    }
  }, [effectiveReadOnly]);

  // Update Monaco language mode & indentation defaults without replacing or clearing existing code
  useEffect(() => {
    const editor = editorRef.current;
    const monacoInstance = monacoRef.current;
    if (!editor || !monacoInstance) return;

    const model = editor.getModel();
    if (model) {
      if (model.getLanguageId() !== langConfig.monacoId) {
        monacoInstance.editor.setModelLanguage(model, langConfig.monacoId);
      }
      model.updateOptions({
        tabSize: langConfig.tabSize,
        insertSpaces: langConfig.insertSpaces,
      });
    }

    editor.updateOptions({
      tabSize: langConfig.tabSize,
      insertSpaces: langConfig.insertSpaces,
    });
  }, [langConfig.monacoId, langConfig.tabSize, langConfig.insertSpaces]);

  const handleEditorWillMount = (monacoInstance) => {
    monacoRef.current = monacoInstance;
    ensureMentorshipThemes(monacoInstance);
  };

  const handleEditorDidMount = (editor, monacoInstance) => {
    editorRef.current = editor;
    monacoRef.current = monacoInstance;
    ensureMentorshipThemes(monacoInstance);
    monacoInstance.editor.setTheme(isDark ? 'mentorship-dark' : 'mentorship-light');

    const model = editor.getModel();
    if (model) {
      if (model.getLanguageId() !== langConfig.monacoId) {
        monacoInstance.editor.setModelLanguage(model, langConfig.monacoId);
      }
      model.updateOptions({
        tabSize: langConfig.tabSize,
        insertSpaces: langConfig.insertSpaces,
      });
    }

    editor.updateOptions({
      readOnly: effectiveReadOnly,
      tabSize: langConfig.tabSize,
      insertSpaces: langConfig.insertSpaces,
    });

    onMountEditor?.(editor);
  };

  useEffect(() => {
    return () => {
      editorRef.current = null;
      onMountEditor?.(null);
    };
  }, [onMountEditor]);

  const showSyncOverlay = !isInitialSynced;
  const hasTopBanner = readOnly || showSyncOverlay;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-b-2xl bg-card dark:bg-[#0B0B0D]">
      {readOnly && (
        <div className="border-b border-amber-500/30 bg-amber-50 dark:bg-amber-950/60 px-4 py-1.5 text-xs text-amber-900 dark:text-amber-200">
          This session has ended. The editor is in read-only archive mode.
        </div>
      )}
      {!readOnly && showSyncOverlay && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between border-b border-border bg-secondary/80 px-4 py-1.5 text-xs text-muted-foreground"
        >
          <span>
            {syncStatus === 'error'
              ? 'Unable to synchronize collaborative document. Editing is paused to protect saved code.'
              : 'Synchronizing collaborative workspace... Editing unlocks once initial sync completes.'}
          </span>
          {syncStatus === 'error' && onRetrySync && (
            <button
              type="button"
              onClick={onRetrySync}
              className="ml-3 shrink-0 font-medium text-foreground underline underline-offset-2 cursor-pointer"
            >
              Retry Sync
            </button>
          )}
        </div>
      )}
      <Editor
        height={hasTopBanner ? 'calc(100% - 30px)' : '100%'}
        language={langConfig.monacoId}
        defaultValue={initialFallbackCode}
        theme={isDark ? 'mentorship-dark' : 'mentorship-light'}
        beforeMount={handleEditorWillMount}
        onMount={handleEditorDidMount}
        loading={
          <div className="flex h-full items-center justify-center bg-background text-xs text-muted-foreground">
            Loading Monaco Editor...
          </div>
        }
        options={{
          readOnly: effectiveReadOnly,
          minimap: { enabled: false },
          fontSize: 14,
          fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
          lineNumbers: 'on',
          automaticLayout: true,
          scrollBeyondLastLine: false,
          wordWrap: 'on',
          tabSize: langConfig.tabSize,
          insertSpaces: langConfig.insertSpaces,
          padding: { top: 14, bottom: 14 },
        }}
      />
    </div>
  );
}
