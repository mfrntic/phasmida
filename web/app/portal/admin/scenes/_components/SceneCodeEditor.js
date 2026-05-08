'use client';

import dynamic from 'next/dynamic';
import { useMemo } from 'react';
import { yaml } from '@codemirror/lang-yaml';
import { lintGutter } from '@codemirror/lint';
import { EditorView } from '@codemirror/view';
import { yamlIndentLinter } from './yamlIndentLinter';
import { useTheme } from '@/lib/use-theme';
import styles from '../../../portal.module.css';

const CodeMirror = dynamic(() => import('@uiw/react-codemirror'), {
  ssr: false,
  loading: () => <div className={styles.sceneEditorLoading}>Loading editor…</div>,
});

const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: '13px',
  },
  '.cm-scroller': {
    fontFamily: 'var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)',
  },
});

export default function SceneCodeEditor({ value, onChange, readOnly = false }) {
  const { isDark } = useTheme();
  const extensions = useMemo(
    () => [yaml(), lintGutter(), yamlIndentLinter, editorTheme],
    []
  );

  return (
    <div className={styles.sceneCodeMirrorWrap}>
      <CodeMirror
        value={value}
        onChange={onChange}
        extensions={extensions}
        readOnly={readOnly}
        basicSetup={{
          lineNumbers: true,
          highlightActiveLine: true,
          foldGutter: true,
          autocompletion: false,
          bracketMatching: true,
          tabSize: 2,
        }}
        theme={isDark ? 'dark' : 'light'}
      />
    </div>
  );
}
