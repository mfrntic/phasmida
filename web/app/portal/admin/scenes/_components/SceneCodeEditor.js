'use client';

import dynamic from 'next/dynamic';
import { useMemo } from 'react';
import { yaml } from '@codemirror/lang-yaml';
import { lintGutter } from '@codemirror/lint';
import {
  Decoration,
  EditorView,
  MatchDecorator,
  ViewPlugin,
} from '@codemirror/view';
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

const HEX_COLOR_PATTERN = /#[0-9a-fA-F]{6}\b/g;

const colorSwatchDecorator = new MatchDecorator({
  regexp: HEX_COLOR_PATTERN,
  decoration: (match) => Decoration.mark({
    class: 'cm-sceneColorHex',
    attributes: {
      style: `--scene-color:${match[0].toUpperCase()}`,
      title: match[0].toUpperCase(),
    },
  }),
});

const colorSwatchPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.decorations = colorSwatchDecorator.createDeco(view);
  }

  update(update) {
    this.decorations = colorSwatchDecorator.updateDeco(update, this.decorations);
  }
}, {
  decorations: (instance) => instance.decorations,
});

export default function SceneCodeEditor({ value, onChange, readOnly = false }) {
  const { isDark } = useTheme();
  const extensions = useMemo(
    () => [yaml(), lintGutter(), yamlIndentLinter, colorSwatchPlugin, editorTheme],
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
