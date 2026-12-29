import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

const TEXT = 'h1, h2, h3, p, .hint, .bar-label, .options li';
const BOXES = '.slide, .copy, .fact, .result';

/** Уменьшает текст слайда, пока что-то не помещается: ручной размер задаёт желаемое, это — страховка. */
export function Fit({ title, text, watch, children }: {
  title?: number; text?: number; watch: string; children: ComponentChildren;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => { document.fonts.ready.then(() => setFontsReady(true)); }, []);

  useLayoutEffect(() => {
    const root = ref.current!;
    const overflows = () =>
      [...root.querySelectorAll<HTMLElement>(TEXT)].some((e) => e.scrollWidth > e.clientWidth + 1) ||
      [...root.querySelectorAll<HTMLElement>(BOXES)].some((e) => e.scrollHeight > e.clientHeight + 2);
    let fit = 1;
    root.style.setProperty('--fit', '1');
    while (fit > 0.4 && overflows()) {
      fit -= 0.04;
      root.style.setProperty('--fit', fit.toFixed(2));
    }
  }, [watch, title, text, fontsReady]);

  return (
    <div class="fit" ref={ref} style={{ '--title': (title ?? 100) / 100, '--text': (text ?? 100) / 100 }}>
      {children}
    </div>
  );
}
