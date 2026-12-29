import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Focus, ThemeName } from '../types';
import { imageUrl } from '../content';
import themes from '../themes.json';

export function Background({ theme }: { theme: ThemeName }) {
  const t = themes.themes[theme];
  return (
    <div class="bg" style={{ background: t.base }} key={theme}>
      {t.blobs.map((c, i) => (
        <i key={i} class={`blob blob-${i}`} style={{ background: `radial-gradient(closest-side, ${c}, ${c}00)` }} />
      ))}
      <div class="scrim" style={{ background: `rgba(255,255,255,${themes.veil})` }} />
      {theme === 'newyear' && (
        <div class="snow">
          {Array.from({ length: 60 }, (_, i) => (
            <b key={i} style={{
              left: `${(i * 37) % 100}%`, animationDelay: `${-(i * 1.7) % 14}s`,
              animationDuration: `${9 + (i % 7)}s`, width: `${4 + (i % 4) * 2}px`, height: `${4 + (i % 4) * 2}px`,
              background: i % 3 ? '#8fa8ff' : '#e0a82e',
            }} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Сцена 1920×1080, масштабируется под контейнер: на ТВ, в обзоре и в превью редактора всё одинаково. */
export function Stage({ children }: { children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => setScale(Math.min(el.clientWidth / 1920, el.clientHeight / 1080));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div class="stage-wrap" ref={ref}>
      <div class="stage" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>{children}</div>
    </div>
  );
}

export function Photos({ images, focus = 'center' }: { images: string[]; focus?: Focus }) {
  return (
    <div class={`photos n${Math.min(images.length, 4)}`}>
      {images.slice(0, 4).map((src) => (
        <img key={src} src={imageUrl(src)} alt="" style={{ objectPosition: focus }} />
      ))}
    </div>
  );
}

export function Timer({ seconds, running, left: external }: { seconds: number; running: boolean; left?: number }) {
  const [own, setLeft] = useState(seconds);
  const left = external ?? own;
  useEffect(() => setLeft(seconds), [seconds]);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setLeft((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(id);
  }, [running]);
  const c = 2 * Math.PI * 70;
  return (
    <div class={`timer${left <= 5 ? ' urgent' : ''}`}>
      <svg viewBox="0 0 160 160">
        <circle cx="80" cy="80" r="70" class="track" />
        <circle cx="80" cy="80" r="70" class="ring" stroke-dasharray={c} stroke-dashoffset={c * (1 - Math.min(1, left / seconds))} />
      </svg>
      <span>{left}</span>
    </div>
  );
}
