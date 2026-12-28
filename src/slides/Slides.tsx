import { useEffect, useState } from 'preact/hooks';
import QRCode from 'qrcode';
import type { Screen } from '../deck';
import type { Layout, Option, QuestionSlide } from '../types';
import { imageUrl, quiz } from '../content';
import { choiceVotes, numberGuesses, players, standings } from '../sample';
import { Photos, Timer } from './parts';

const LETTERS = 'ABCD';
const plural = new Intl.PluralRules('ru');
const points = (n: number) => `${n} ${{ one: 'балл', few: 'балла' }[plural.select(n) as 'one' | 'few'] ?? 'баллов'}`;
const opt = (o: Option) => (typeof o === 'string' ? { text: o } : o);

function resolveLayout(layout: Layout | undefined, images: string[]): Layout {
  if (!images.length) return 'text-only';
  if (layout && layout !== 'text-only') return layout;
  return images.length === 1 ? 'image-right' : (`grid-${Math.min(images.length, 4)}` as Layout);
}

function Options({ slide }: { slide: QuestionSlide }) {
  const pictures = slide.options!.some((o) => opt(o).image);
  return (
    <ol class={`options${pictures ? ' pictures' : ''}`}>
      {slide.options!.map((o, i) => (
        <li key={i} class={`c${i}`}>
          {opt(o).image && <img src={imageUrl(opt(o).image!)} alt="" />}
          <span class="letter">{LETTERS[i]}</span>
          <span>{opt(o).text}</span>
        </li>
      ))}
    </ol>
  );
}

function Question({ screen, timerOn }: { screen: Extract<Screen, { kind: 'question' }>; timerOn: boolean }) {
  const { slide, number, total, block } = screen;
  const images = slide.images ?? [];
  const layout = resolveLayout(slide.layout, images);
  return (
    <div class={`slide question l-${layout}`}>
      <header>
        <span class="chip">{block.title}</span>
        <span class="chip">Вопрос {number} из {total}</span>
        {slide.kind === 'fun' && <span class="chip gold">Шуточный · без баллов</span>}
      </header>
      <div class="main">
        {images.length > 0 && <Photos images={images} focus={slide.focus} />}
        <div class="copy">
          <h2 class={slide.text.length > 80 ? 'long' : ''}>{slide.text}</h2>
          {!slide.options && <div class="hint">Введите {slide.kind === 'number' ? 'число' : 'ответ'} на телефоне</div>}
        </div>
      </div>
      {slide.options && <Options slide={slide} />}
      <footer>
        <Timer seconds={slide.timerSec ?? quiz.defaults.timerSec} running={timerOn} />
        <div class="answered">Ответили <b>0</b> из {players.length}</div>
      </footer>
    </div>
  );
}

/** Разводит подписи по четырём «этажам», чтобы близкие ответы не наезжали друг на друга. */
function lanes<T extends { value: number }>(items: T[], max: number) {
  const last = [-1, -1, -1, -1];
  return [...items].sort((a, b) => a.value - b.value).map((g) => {
    const x = g.value / max;
    let lane = last.findIndex((l) => l < 0 || x - l > 0.2);
    if (lane < 0) lane = last.indexOf(Math.min(...last));
    last[lane] = x;
    return { ...g, lane };
  });
}

function Reveal({ screen }: { screen: Extract<Screen, { kind: 'reveal' }> }) {
  const { slide, index, count, block } = screen;
  const images = slide.reveal?.images ?? [];
  const votes = slide.options ? choiceVotes(slide.options.length, slide.correct) : null;
  const guesses = !votes && slide.answer != null ? numberGuesses(slide.answer) : null;
  const max = guesses ? Math.max(slide.answer!, ...guesses.map((g) => g.value)) * 1.12 : 1;
  return (
    <div class="slide reveal">
      <header>
        <span class="chip">Разбор · {block.title}</span>
        <span class="chip">{index} из {count}</span>
      </header>
      <h3>{slide.text}</h3>
      <div class="reveal-body">
        <div class="result">
          {votes && slide.options!.map((o, i) => (
            <div key={i} class={`bar c${i}${slide.correct != null && slide.correct !== i ? ' dim' : ''}`}>
              <span class="letter">{LETTERS[i]}</span>
              <div class="bar-main">
                <div class="bar-label">{opt(o).text}{slide.correct === i && <em> ✓</em>}</div>
                <div class="bar-track"><i style={{ width: `${(votes[i] / players.length) * 100}%` }} /></div>
              </div>
              <span class="count">{votes[i]}</span>
            </div>
          ))}
          {guesses && (
            <>
              <div class="big-answer">{slide.answer!.toLocaleString('ru-RU')} <small>{slide.unit}</small></div>
              <div class="scale">
                <i class="mark" style={{ left: `${(slide.answer! / max) * 100}%` }} />
                {lanes(guesses, max).map((g) => (
                  <div key={g.name} class={`dot lvl${g.lane}`} style={{ left: `${(g.value / max) * 100}%` }}>
                    <span>{g.avatar}</span><small>{g.name}: {g.value.toLocaleString('ru-RU')}</small>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        {(slide.reveal?.text || images.length > 0) && (
          <aside class="fact">
            {images.length > 0 && <Photos images={images} />}
            {slide.reveal?.text && <p>{slide.reveal.text}</p>}
          </aside>
        )}
      </div>
    </div>
  );
}

const ROW = 118;

function Leaderboard({ screen, still }: { screen: Extract<Screen, { kind: 'leaderboard' }>; still: boolean }) {
  const rows = standings(screen.blockIndex);
  const [moved, setMoved] = useState(still);
  useEffect(() => {
    const t = setTimeout(() => setMoved(true), 700);
    return () => clearTimeout(t);
  }, []);
  return (
    <div class="slide board">
      <header><span class="chip">После блока «{screen.block.title}»</span></header>
      <h2>Таблица</h2>
      <ol style={{ height: rows.length * ROW }}>
        {rows.map((r) => {
          const delta = r.prev - r.place;
          return (
            <li key={r.id} class={r.place === 0 ? 'first' : ''} style={{ transform: `translateY(${(moved ? r.place : r.prev) * ROW}px)` }}>
              <span class="place">{r.place + 1}</span>
              <span class="ava">{r.avatar}</span>
              <span class="name">{r.name}</span>
              <span class={`delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}`}>{delta > 0 ? `▲ ${delta}` : delta < 0 ? `▼ ${-delta}` : '—'}</span>
              <span class="gained">+{r.gained}</span>
              <span class="total">{r.total}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Lobby() {
  const code = '2026';
  const url = `${location.origin}${location.pathname}#/play?room=${code}`;
  const [qr, setQr] = useState('');
  useEffect(() => {
    QRCode.toDataURL(url, { width: 520, margin: 2 }).then(setQr);
  }, [url]);
  return (
    <div class="slide lobby">
      <div class="lobby-title">
        <h1>{quiz.title}</h1>
        <p>Новогодний квиз</p>
      </div>
      <div class="join">
        {qr && <img class="qr" src={qr} alt="QR-код для входа" />}
        <div>
          <p>Наведите камеру телефона</p>
          <p class="code-label">или введите код комнаты</p>
          <div class="code">{code}</div>
        </div>
      </div>
      <ul class="joined">
        {players.map((p, i) => <li key={p.name} style={{ animationDelay: `${i * 0.25}s` }}>{p.avatar} {p.name}</li>)}
      </ul>
    </div>
  );
}

function Final() {
  const rows = standings(quiz.blocks.length - 1);
  return (
    <div class="slide final">
      <h1>С Новым годом!</h1>
      <div class="podium">
        {[1, 0, 2].map((i) => (
          <div key={i} class={`step p${i + 1}`}>
            <span class="ava">{rows[i].avatar}</span>
            <span class="name">{rows[i].name}</span>
            <div class="box"><b>{i + 1}</b><span>{points(rows[i].total)}</span></div>
          </div>
        ))}
      </div>
      <div class="confetti">
        {Array.from({ length: 90 }, (_, i) => (
          <i key={i} style={{
            left: `${(i * 53) % 100}%`, animationDelay: `${(i % 30) * 0.12}s`, animationDuration: `${3.5 + (i % 5) * 0.6}s`,
            background: ['#ffd772', '#ff6b8b', '#5ee6b8', '#6db3ff', '#fff'][i % 5],
          }} />
        ))}
      </div>
    </div>
  );
}

export function SlideView({ screen, timerOn = false, still = false }: { screen: Screen; timerOn?: boolean; still?: boolean }) {
  switch (screen.kind) {
    case 'lobby': return <Lobby />;
    case 'question': return <Question screen={screen} timerOn={timerOn} />;
    case 'reveal': return <Reveal screen={screen} />;
    case 'leaderboard': return <Leaderboard screen={screen} still={still} />;
    case 'final': return <Final />;
    case 'slide': {
      const { slide } = screen;
      const images = slide.images ?? [];
      const layout = resolveLayout(slide.layout, images);
      return (
        <div class={`slide ${slide.type} l-${layout}`}>
          <div class="main">
            {images.length > 0 && <Photos images={images} focus={slide.focus} />}
            <div class="copy">
              {slide.type === 'intro' && <h1 class={slide.title.length > 14 ? 'long' : ''}>{slide.title}</h1>}
              {slide.text && <p>{slide.text}</p>}
            </div>
          </div>
        </div>
      );
    }
  }
}
