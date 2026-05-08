import { linter } from '@codemirror/lint';

/**
 * CodeMirror linter that flags YAML indentation problems:
 *  - mixed tabs and spaces
 *  - leading tab characters
 *  - indent not a multiple of 2 spaces
 *  - trailing whitespace
 */
export const yamlIndentLinter = linter((view) => {
  const diagnostics = [];
  const doc = view.state.doc;

  for (let lineNo = 1; lineNo <= doc.lines; lineNo += 1) {
    const line = doc.line(lineNo);
    const text = line.text;

    if (!text.trim()) continue;
    if (text.trimStart().startsWith('#')) continue;

    const leading = text.match(/^[\t ]*/)[0];

    if (leading.includes('\t')) {
      diagnostics.push({
        from: line.from,
        to: line.from + leading.length,
        severity: 'warning',
        message: 'YAML indent uses TAB. Use spaces only (2 per level).',
      });
    } else if (leading.length > 0 && leading.length % 2 !== 0) {
      diagnostics.push({
        from: line.from,
        to: line.from + leading.length,
        severity: 'warning',
        message: `Indent of ${leading.length} space(s) is not a multiple of 2.`,
      });
    }

    if (/[\t ]+$/.test(text)) {
      const match = text.match(/[\t ]+$/);
      diagnostics.push({
        from: line.from + text.length - match[0].length,
        to: line.from + text.length,
        severity: 'info',
        message: 'Trailing whitespace.',
      });
    }
  }

  return diagnostics;
});
