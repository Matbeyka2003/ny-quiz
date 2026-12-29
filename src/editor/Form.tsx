import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Block, Focus, Layout, QuestionSlide, Slide, ThemeName } from '../types';
import { imageUrl } from '../content';
import themes from '../themes.json';
import { uploadImage } from './api';

const LAYOUTS: Layout[] = ['text-only', 'image-right', 'image-left', 'full-image', 'grid-2', 'grid-3', 'grid-4'];

export type OnUpload = (path: string) => void;

const Field = ({ label, children }: { label: string; children: ComponentChildren }) => (
  <label class="field"><span>{label}</span>{children}</label>
);

/** Поле с переносами строк: Enter начинает новую строку и на слайде. */
const Lines = ({ value, rows = 1, placeholder, onInput }: {
  value: string; rows?: number; placeholder?: string; onInput: (e: Event) => void;
}) => <textarea rows={Math.max(rows, value.split('\n').length)} value={value} placeholder={placeholder} onInput={onInput} />;

const value = (e: Event) => (e.currentTarget as HTMLInputElement).value;
const checked = (e: Event) => (e.currentTarget as HTMLInputElement).checked;
const number = (e: Event) => (value(e) === '' ? undefined : Number(value(e)));

function Drop({ block, multiple, onUpload, label }: { block: string; multiple?: boolean; onUpload: OnUpload; label: string }) {
  const [state, setState] = useState<{ busy?: boolean; over?: boolean; error?: string }>({});
  async function take(list: FileList | null | undefined) {
    if (!list?.length) return;
    setState({ busy: true });
    try {
      for (const file of Array.from(list).slice(0, multiple ? 4 : 1)) onUpload(await uploadImage(file, block));
      setState({});
    } catch (e) {
      setState({ error: (e as Error).message });
    }
  }
  return (
    <div>
      <label
        class={`drop${state.over ? ' over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setState({ over: true }); }}
        onDragLeave={() => setState({})}
        onDrop={(e) => { e.preventDefault(); take(e.dataTransfer?.files); }}
      >
        {state.busy ? 'Ужимаю и сохраняю…' : label}
        <input type="file" accept="image/*" multiple={multiple}
          onChange={(e) => { const input = e.currentTarget; take(input.files).then(() => (input.value = '')); }} />
      </label>
      {state.error && <p class="error">{state.error}</p>}
    </div>
  );
}

/** onChange получает функцию от актуального списка: загрузка нескольких фото идёт по очереди. */
function Images({ images, block, onChange }: {
  images: string[]; block: string; onChange: (next: (list: string[]) => string[]) => void;
}) {
  return (
    <div class="images">
      {images.map((path, i) => (
        <figure key={path}>
          <img src={imageUrl(path)} alt="" title={path} />
          <button title="Передвинуть левее" disabled={!i}
            onClick={() => onChange((l) => { const n = [...l]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })}>←</button>
          <button title="Убрать со слайда" onClick={() => onChange((l) => l.filter((p) => p !== path))}>✕</button>
        </figure>
      ))}
      {images.length < 4 && (
        <Drop block={block} multiple label="Перетащите фото или нажмите"
          onUpload={(p) => onChange((l) => [...l, p].slice(0, 4))} />
      )}
    </div>
  );
}

export function BlockForm({ block, update }: { block: Block; update: (fn: (b: Block) => void) => void }) {
  return (
    <div class="form">
      <Field label="Название блока">
        <input value={block.title} onInput={(e) => { const v = value(e); update((b) => { b.title = v; }); }} />
      </Field>
      <Field label="Тема (фон)">
        <select value={block.theme} onChange={(e) => { const v = value(e) as ThemeName; update((b) => { b.theme = v; }); }}>
          {Object.keys(themes.themes).map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </Field>
      <label class="check">
        <input type="checkbox" checked={block.autoReveal !== false}
          onChange={(e) => { const v = checked(e); update((b) => { if (v) delete b.autoReveal; else b.autoReveal = false; }); }} />
        Разбор и таблица в конце блока
      </label>
    </div>
  );
}

export function SlideForm({ slide, blockId, update }: {
  slide: Slide; blockId: string; update: (fn: (s: Slide) => void) => void;
}) {
  const q = (fn: (s: QuestionSlide) => void) => update((s) => fn(s as QuestionSlide));
  const text = (key: 'title' | 'corner' | 'text' | 'short' | 'unit') => (e: Event) => {
    const v = value(e);
    update((s) => { (s as unknown as Record<string, unknown>)[key] = v; });
  };
  const options = slide.type === 'question' ? (slide.options ?? []).map((o) => (typeof o === 'string' ? { text: o } : o)) : [];
  const setOption = (i: number, patch: { text?: string; image?: string }) => q((s) => {
    const old = s.options![i];
    const next = { ...(typeof old === 'string' ? { text: old } : old), ...patch };
    s.options![i] = next.image ? next : next.text;
  });

  return (
    <div class="form">
      <label class="check draft">
        <input type="checkbox" checked={!!slide.draft}
          onChange={(e) => { const v = checked(e); update((s) => { if (v) s.draft = true; else delete s.draft; }); }} />
        Черновик: факты не проверены
      </label>

      {slide.type === 'intro' && (
        <>
          <Field label="Заголовок (Enter — новая строка)"><Lines value={slide.title} onInput={text('title')} /></Field>
          <Field label="Подзаголовок в углу">
            <input value={slide.corner ?? ''} maxLength={30} placeholder="например, Январь" onInput={text('corner')} />
          </Field>
        </>
      )}

      {slide.type === 'info' && (
        <label class="check">
          <input type="checkbox" checked={!!slide.onReveal}
            onChange={(e) => { const v = checked(e); update((s) => { if (s.type !== 'info') return; if (v) s.onReveal = true; else delete s.onReveal; }); }} />
          Только с ответами: по ходу вопросов не показывать
        </label>
      )}

      {slide.type === 'question' && (
        <Field label="Тип вопроса">
          <select value={slide.kind} onChange={(e) => {
            const kind = value(e) as QuestionSlide['kind'];
            q((s) => {
              s.kind = kind;
              if (kind === 'choice') { s.options ??= ['', '']; s.correct ??= 0; }
              if (kind === 'number') { delete s.options; delete s.correct; }
              if (kind === 'fun') delete s.correct;
            });
          }}>
            <option value="choice">варианты</option>
            <option value="number">число</option>
            <option value="fun">шуточный (без баллов)</option>
          </select>
        </Field>
      )}

      <Field label={slide.type === 'question' ? 'Вопрос на ТВ' : 'Текст'}>
        <Lines rows={3} value={slide.text ?? ''} onInput={text('text')} />
      </Field>

      {slide.type === 'question' && (
        <>
          <Field label="Короткий текст для телефонов">
            <Lines value={slide.short ?? ''} placeholder="пусто — как на ТВ" onInput={text('short')} />
          </Field>

          {slide.kind === 'fun' && (
            <label class="check">
              <input type="checkbox" checked={!!slide.options}
                onChange={(e) => { const v = checked(e); q((s) => { if (v) s.options = ['', '']; else delete s.options; }); }} />
              С вариантами ответа
            </label>
          )}

          {slide.options && (
            <fieldset>
              <legend>Варианты{slide.kind === 'choice' ? ' (отметьте правильный)' : ''}</legend>
              {options.map((o, i) => (
                <div class="option" key={i}>
                  {slide.kind === 'choice' && (
                    <input type="radio" name="correct" checked={slide.correct === i} onChange={() => q((s) => { s.correct = i; })} />
                  )}
                  <b class={`c${i}`}>{'ABCD'[i]}</b>
                  <Lines value={o.text} placeholder={'image' in o && o.image ? 'подпись, можно без неё' : ''}
                    onInput={(e) => setOption(i, { text: value(e) })} />
                  {'image' in o && o.image
                    ? <button title="Убрать картинку" onClick={() => setOption(i, { image: undefined })}>
                        <img src={imageUrl(o.image)} alt="" />✕
                      </button>
                    : <Drop block={blockId} label="+фото" onUpload={(p) => setOption(i, { image: p })} />}
                  <button title="Удалить вариант" disabled={options.length <= 2} onClick={() => q((s) => {
                    s.options!.splice(i, 1);
                    if (s.correct != null && s.correct >= i) s.correct = s.correct === i ? undefined : s.correct - 1;
                  })}>🗑</button>
                </div>
              ))}
              {options.length < 4 && <button onClick={() => q((s) => { s.options!.push(''); })}>+ вариант</button>}
            </fieldset>
          )}

          {slide.kind === 'number' && (
            <div class="row">
              <Field label="Правильное число">
                <input type="number" step="any" value={slide.answer ?? ''} onInput={(e) => { const v = number(e); q((s) => { s.answer = v; }); }} />
              </Field>
              <Field label="Единица"><input value={slide.unit ?? ''} onInput={text('unit')} /></Field>
            </div>
          )}

          <Field label="Таймер, с">
            <input type="number" min="5" value={slide.timerSec ?? ''} placeholder="по умолчанию"
              onInput={(e) => { const v = number(e); q((s) => { if (v) s.timerSec = v; else delete s.timerSec; }); }} />
          </Field>
        </>
      )}

      <div class="row">
        {(['titleSize', 'textSize'] as const).map((key) => (
          <Field key={key} label={`${key === 'textSize' ? 'Размер текста' : slide.type === 'question' ? 'Размер вопроса' : 'Размер заголовка'}: ${slide[key] ?? 100}%`}>
            <input type="range" min="60" max="160" step="5" value={slide[key] ?? 100} onInput={(e) => {
              const v = Number(value(e));
              update((s) => { if (v === 100) delete s[key]; else s[key] = v; });
            }} />
          </Field>
        ))}
      </div>

      <div class="row">
        <Field label="Раскладка">
          <select value={slide.layout ?? 'text-only'} onChange={(e) => { const v = value(e) as Layout; update((s) => { s.layout = v; }); }}>
            {LAYOUTS.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </Field>
        <Field label="Кадрирование">
          <select value={slide.focus ?? 'center'} onChange={(e) => { const v = value(e) as Focus; update((s) => { s.focus = v; }); }}>
            <option value="center">центр</option><option value="top">верх</option><option value="bottom">низ</option>
          </select>
        </Field>
      </div>

      <fieldset>
        <legend>Фото на слайде</legend>
        <Images images={slide.images ?? []} block={blockId} onChange={(next) => update((s) => { s.images = next(s.images ?? []); })} />
      </fieldset>

      {slide.type === 'question' && (
        <fieldset>
          <legend>Разбор</legend>
          <Field label="Факт">
            <Lines rows={2} value={slide.reveal?.text ?? ''}
              onInput={(e) => { const v = value(e); q((s) => { s.reveal = { ...s.reveal, text: v }; }); }} />
          </Field>
          <Images images={slide.reveal?.images ?? []} block={blockId}
            onChange={(next) => q((s) => { s.reveal = { text: s.reveal?.text ?? '', images: next(s.reveal?.images ?? []) }; })} />
        </fieldset>
      )}

      <div class="check">
        Только в показе:
        {[1, 2].map((run) => (
          <label key={run}>
            <input type="checkbox" checked={!!slide.runs?.includes(run)} onChange={(e) => {
              const v = checked(e);
              update((s) => {
                const runs = [1, 2].filter((r) => (r === run ? v : s.runs?.includes(r)));
                if (runs.length) s.runs = runs; else delete s.runs;
              });
            }} /> {run}
          </label>
        ))}
        <small>пусто — в обоих</small>
      </div>
    </div>
  );
}
