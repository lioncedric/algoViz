import { useEffect, useMemo, useRef, useState } from 'react';
import CodeMirror, { type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { go } from '@codemirror/lang-go';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { rust } from '@codemirror/lang-rust';
import { StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import type { Language } from '@algoviz/shared';

/** Surlignage de la ligne en cours d'exécution (événement `line`). */
const setExecLine = StateEffect.define<number | null>();
const execLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(setExecLine)) continue;
      const n = e.value;
      if (n === null || n < 1 || n > tr.state.doc.lines) deco = Decoration.none;
      else deco = Decoration.set([Decoration.line({ class: 'cm-exec-line' }).range(tr.state.doc.line(n).from)]);
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const LANG_EXT = { python, cpp, go, rust, javascript } as const;

function usePrefersDark() {
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const fn = () => setDark(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  return dark;
}

interface Props {
  code: string;
  language: Language;
  onChange: (code: string) => void;
  execLine: number | null;
}

export function Editor({ code, language, onChange, execLine }: Props) {
  const ref = useRef<ReactCodeMirrorRef>(null);
  const dark = usePrefersDark();
  const extensions = useMemo(() => [LANG_EXT[language](), execLineField], [language]);

  useEffect(() => {
    const view = ref.current?.view;
    if (!view) return;
    const effects: StateEffect<unknown>[] = [setExecLine.of(execLine)];
    if (execLine !== null && execLine >= 1 && execLine <= view.state.doc.lines) {
      effects.push(EditorView.scrollIntoView(view.state.doc.line(execLine).from, { y: 'nearest' }));
    }
    view.dispatch({ effects });
  }, [execLine, code]);

  return (
    <CodeMirror
      ref={ref}
      value={code}
      height="100%"
      theme={dark ? 'dark' : 'light'}
      extensions={extensions}
      onChange={onChange}
      basicSetup={{ tabSize: 4 }}
      className="editor-cm"
    />
  );
}
