import { useEffect, useRef, useState } from 'preact/hooks';
import type { Block, Quiz, Slide } from '../types';
import { buildDeck } from '../deck';
import { Background, Stage } from '../slides/parts';
import { SlideView } from '../slides/Slides';
import { load, save } from './api';
import { BlockForm, SlideForm } from './Form';
import { moveItem } from './move';
import { validate } from './validate';
import './editor.css';

/** slide === null — выбран сам блок */
type Pos = { block: number; slide: number | null };

const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8)}`;

const newSlide = (type: string): Slide =>
  type === 'intro' ? { type: 'intro', title: 'Новый блок', text: '', images: [], layout: 'text-only', draft: true }
  : type === 'info' ? { type: 'info', text: 'Новый слайд', images: [], layout: 'text-only', draft: true }
  : type === 'number' ? { type: 'question', id: uid('q'), kind: 'number', text: 'Новый вопрос', draft: true }
  : { type: 'question', id: uid('q'), kind: type as 'choice' | 'fun', text: 'Новый вопрос', options: ['', ''], correct: type === 'choice' ? 0 : undefined, draft: true };

const label = (s: Slide) =>
  s.type === 'intro' ? `Титул: ${s.title}` : s.type === 'info' ? (s.text || 'Инфо') : `${{ choice: '🅰️', number: '🔢', fun: '😄' }[s.kind]} ${s.text}`;

export function Editor() {
  const [quiz, setQuiz] = useState<Quiz | undefined>(undefined);
  const [images, setImages] = useState(new Set<string>());
  const [pos, setPos] = useState<Pos>({ block: 0, slide: 0 });
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState('');
  const [reveal, setReveal] = useState(false);
  const version = useRef('0');
  const latest = useRef<Quiz | undefined>(undefined);
  const history = useRef<Quiz[]>([]);
  const lastEdit = useRef(0);
  const drag = useRef<Pos | undefined>(undefined);
  /** куда упадёт перетаскиваемое: в блок `block` перед позицией `index` */
  const [drop, setDrop] = useState<Pos | null>(null);

  useEffect(() => {
    load().then((d) => {
      version.current = d.version;
      latest.current = d.quiz;
      setQuiz(d.quiz);
      setImages(new Set(d.images));
    }).catch((e) => setStatus(e.message));
  }, []);

  /** Все правки идут через копию; быстрый набор склеивается в один шаг отмены. */
  function change(fn: (q: Quiz) => void) {
    const prev = latest.current!;
    const next = structuredClone(prev);
    fn(next);
    if (Date.now() - lastEdit.current > 800) history.current = [...history.current.slice(-99), prev];
    lastEdit.current = Date.now();
    latest.current = next;
    setQuiz(next);
    setDirty(true);
    setStatus('');
  }

  function undo() {
    const prev = history.current.pop();
    if (!prev) return;
    lastEdit.current = 0;
    latest.current = prev;
    setQuiz(prev);
    setDirty(true);
  }

  async function persist() {
    const snapshot = latest.current!;
    setStatus('Сохраняю…');
    try {
      version.current = (await save(snapshot, version.current)).version;
      if (latest.current === snapshot) setDirty(false);
      setStatus('Сохранено в content/private/quiz.json');
      return true;
    } catch (e) {
      setStatus(`Не сохранено: ${(e as Error).message}`);
      return false;
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.code === 'KeyS') { e.preventDefault(); persist(); }
      // внутри полей ввода работает обычная отмена браузера
      else if (e.code === 'KeyZ' && !(e.target as HTMLElement).matches('input, textarea')) { e.preventDefault(); undo(); }
    };
    const onLeave = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    addEventListener('keydown', onKey);
    addEventListener('beforeunload', onLeave);
    return () => { removeEventListener('keydown', onKey); removeEventListener('beforeunload', onLeave); };
  });

  if (!quiz) return <div class="editor loading">{status || 'Загрузка…'}</div>;

  const bi = Math.min(pos.block, quiz.blocks.length - 1);
  const block: Block | undefined = quiz.blocks[bi];
  const si = pos.slide == null || !block?.slides.length ? null : Math.min(pos.slide, block.slides.length - 1);
  const slide = si == null ? undefined : block!.slides[si];

  // только что загруженные файлы тоже считаются существующими
  const known = new Set(images);
  JSON.stringify(quiz, (_, v) => { if (typeof v === 'string' && /-[a-z0-9]{8}\.(webp|jpg)$/.test(v)) known.add(v); return v; });
  const problems = validate(quiz, known);

  const deck = buildDeck(quiz);
  const shown = slide ?? block?.slides[0];
  const ofShown = deck.filter((s) => 'slide' in s && s.slide === shown);
  const screen = (reveal && ofShown.find((s) => s.kind === 'reveal')) || ofShown[0]
    // слайд только для второго показа
    || buildDeck(quiz, 2).find((s) => 'slide' in s && s.slide === shown);

  /** to — позиция вставки до удаления: блок перед `to.block`, либо слайд перед `to.slide` в блоке `to.block`. */
  function move(from: Pos, to: Pos) {
    lastEdit.current = 0;
    change((q) => {
      if (from.slide == null) {
        const index = moveItem(q.blocks, from.block, q.blocks, to.block);
        setPos({ block: index, slide: null });
      } else {
        const index = moveItem(q.blocks[from.block].slides, from.slide, q.blocks[to.block].slides, to.slide!);
        setPos({ block: to.block, slide: index });
      }
    });
    lastEdit.current = 0;
  }

  const dragStart = (at: Pos) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => { e.stopPropagation(); drag.current = at; e.dataTransfer!.setData('text/plain', ''); },
    onDragEnd: () => { drag.current = undefined; setDrop(null); },
  });

  /** Верхняя половина строки — вставить перед ней, нижняя — после. */
  const lower = (e: DragEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return e.clientY > r.top + r.height / 2;
  };

  function target(e: DragEvent, block: number, slide: number | null): Pos | null {
    const from = drag.current;
    if (!from) return null;
    // блок можно бросить на любое место другого блока
    if (from.slide == null) return { block: block + (lower(e) ? 1 : 0), slide: null };
    // слайд на заголовке блока встаёт в его начало
    if (slide == null) return { block, slide: 0 };
    return { block, slide: slide + (lower(e) ? 1 : 0) };
  }

  const over = (block: number, slide: number | null, only: 'block' | 'slide') => ({
    onDragOver: (e: DragEvent) => {
      if ((drag.current?.slide == null) !== (only === 'block')) return;
      e.preventDefault();
      e.stopPropagation();
      const next = target(e, block, slide);
      if (next?.block !== drop?.block || next?.slide !== drop?.slide) setDrop(next);
    },
    onDrop: (e: DragEvent) => {
      if (!drag.current || (drag.current.slide == null) !== (only === 'block')) return;
      e.preventDefault();
      e.stopPropagation();
      const to = target(e, block, slide);
      if (to) move(drag.current, to);
      drag.current = undefined;
      setDrop(null);
    },
  });

  // заголовок блока принимает слайды; блоки принимает вся секция целиком
  const headerDrop = (block: number) => ({
    onDragOver: (e: DragEvent) => { if (drag.current?.slide != null) over(block, null, 'slide').onDragOver(e); },
    onDrop: (e: DragEvent) => { if (drag.current?.slide != null) over(block, null, 'slide').onDrop(e); },
  });

  function duplicate() {
    change((q) => {
      if (slide) {
        const copy = structuredClone(slide);
        if (copy.type === 'question') copy.id = uid('q');
        q.blocks[bi].slides.splice(si! + 1, 0, copy);
        setPos({ block: bi, slide: si! + 1 });
      } else {
        const copy = structuredClone(q.blocks[bi]);
        copy.id = uid('block');
        copy.slides.forEach((s) => { if (s.type === 'question') s.id = uid('q'); });
        q.blocks.splice(bi + 1, 0, copy);
        setPos({ block: bi + 1, slide: null });
      }
    });
    lastEdit.current = 0;
  }

  function remove() {
    lastEdit.current = 0;
    change((q) => { if (slide) q.blocks[bi].slides.splice(si!, 1); else q.blocks.splice(bi, 1); });
    lastEdit.current = 0;
  }

  return (
    <div class="editor">
      <header class="bar-top">
        <b>{quiz.title}</b>
        <button class="primary" onClick={persist}>{dirty ? 'Сохранить ●' : 'Сохранить'} <small>⌘S</small></button>
        <button onClick={undo} disabled={!history.current.length}>Отменить <small>⌘Z</small></button>
        <button onClick={async () => {
          if (dirty && !(await persist())) return;
          const n = screen ? deck.findIndex((s) => s.kind === screen.kind && 'slide' in s && s.slide === shown) + 1 : 1;
          open(`#/rehearsal?s=${Math.max(1, n)}`, '_blank');
        }}>Прогон отсюда</button>
        <span class="status">{status}</span>
      </header>

      <nav class="tree">
        <p class="tree-hint">⠿ перетащите блок или слайд, чтобы поменять порядок</p>
        {quiz.blocks.map((b, i) => {
          const blockMark = drop?.slide === null
            ? drop.block === i ? ' drop-before' : drop.block === i + 1 && i === quiz.blocks.length - 1 ? ' drop-after' : ''
            : '';
          return (
            <section key={b.id} class={blockMark} {...over(i, null, 'block')}>
              <div class={`node block${i === bi && si == null ? ' on' : ''}${drop?.block === i && drop.slide === 0 && !b.slides.length ? ' drop-after' : ''}`}
                {...dragStart({ block: i, slide: null })} {...headerDrop(i)}
                onClick={() => setPos({ block: i, slide: null })}><i>⠿</i><span>{b.title}</span></div>
              {b.slides.map((s, j) => (
                <div key={s.type === 'question' ? s.id : j}
                  class={`node${i === bi && j === si ? ' on' : ''}${drop?.block === i && drop.slide === j ? ' drop-before' : ''}${drop?.block === i && drop.slide === j + 1 && j === b.slides.length - 1 ? ' drop-after' : ''}`}
                  {...dragStart({ block: i, slide: j })} {...over(i, j, 'slide')} onClick={() => setPos({ block: i, slide: j })}>
                  <i>⠿</i><span>{label(s)}</span>
                  {problems.some((p) => p.block === i && p.slide === j) && <em class="badge bad">ошибка</em>}
                  {s.type === 'info' && s.onReveal && <em class="badge">в ответах</em>}
                  {s.draft && <em class="badge">черновик</em>}
                </div>
              ))}
            </section>
          );
        })}
        <div class="actions">
          <button onClick={() => {
            lastEdit.current = 0;
            change((q) => { q.blocks.push({ id: uid('block'), title: 'Новый блок', theme: 'ocean', slides: [newSlide('intro')] }); });
            setPos({ block: quiz.blocks.length, slide: null });
          }}>+ блок</button>
          <select value="" disabled={!block} onChange={(e) => {
            const select = e.currentTarget;
            const at = si == null ? block!.slides.length : si + 1;
            lastEdit.current = 0;
            change((q) => { q.blocks[bi].slides.splice(at, 0, newSlide(select.value)); });
            setPos({ block: bi, slide: at });
            select.value = '';
          }}>
            <option value="" disabled>+ слайд…</option>
            <option value="intro">титул блока</option>
            <option value="info">инфо с фото</option>
            <option value="choice">вопрос: варианты</option>
            <option value="number">вопрос: число</option>
            <option value="fun">вопрос: шуточный</option>
          </select>
          <button onClick={duplicate} disabled={!block}>дублировать</button>
          <button onClick={remove} disabled={!block}>удалить</button>
        </div>
      </nav>

      <main>
        <div class="preview">
          {screen && (
            <Stage>
              <Background theme={screen.theme} />
              <SlideView screen={screen} still key={`${bi}-${si}-${screen.kind}`} />
            </Stage>
          )}
        </div>
        {slide?.type === 'question' && (
          <div class="tabs">
            <button class={reveal ? '' : 'primary'} onClick={() => setReveal(false)}>Вопрос</button>
            <button class={reveal ? 'primary' : ''} onClick={() => setReveal(true)}>Разбор (пример ответов)</button>
          </div>
        )}
        {problems.length > 0 && (
          <ul class="problems">
            {problems.map((p, i) => (
              <li key={i}><button onClick={() => setPos({ block: p.block, slide: p.slide })}>
                {quiz.blocks[p.block].title}, слайд {p.slide + 1}: {p.text}
              </button></li>
            ))}
          </ul>
        )}
      </main>

      <aside>
        {slide ? (
          <SlideForm key={`${bi}-${si}`} slide={slide} blockId={block!.id}
            update={(fn) => change((q) => fn(q.blocks[bi].slides[si!]))} />
        ) : block ? (
          <BlockForm key={block.id} block={block} update={(fn) => change((q) => fn(q.blocks[bi]))} />
        ) : null}
      </aside>
    </div>
  );
}
