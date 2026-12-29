import { useEffect, useState } from 'preact/hooks';
import QRCode from 'qrcode';
import type { Screen } from '../deck';
import type { Layout, Option, QuestionSlide } from '../types';
import { imageUrl, quiz } from '../content';
import type { LiveData } from '../live';
import { sampleLive } from '../sample';
import { num } from '../scoring';
import { Photos, Timer } from './parts';
import { Fit } from './Fit';

const LETTERS = 'ABCD';
const plural = new Intl.PluralRules('ru');
const points = (n: number) =>
  `${num(n)} ${Number.isInteger(n) ? ({ one: 'балл', few: 'балла' }[plural.select(n) as 'one' | 'few'] ?? 'баллов') : 'балла'}`;
const opt = (o: Option) => (typeof o === 'string' ? { text: o } : o);

function resolveLayout(layout: Layout | undefined, images: string[]): Layout {
  if (!images.length) return 'text-only';
  if (layout && layout !== 'text-only') return layout;
  return images.length === 1 ? 'image-right' : (`grid-${Math.min(images.length, 4)}` as Layout);
}

const hasPictures = (slide: QuestionSlide) => !!slide.options?.some((o) => opt(o).image);

/** Варианты-картинки: фото целиком на белой подложке, в разборе — с отметкой верного и числом голосов. */
function Pictures({ slide, reveal, votes }: { slide: QuestionSlide; reveal?: boolean; votes?: number[] }) {
  // широкие картинки (формулы, пейзажи) — в две колонки, высокие — все в ряд
  const [ratios, setRatios] = useState<Record<number, number>>({});
  const list = Object.values(ratios);
  const wide = !list.length || list.reduce((a, b) => a + b, 0) / list.length > 1.15;
  const count = slide.options!.length;
  return (
    <ol class="pics" style={{ '--cols': count <= 2 || wide || reveal && count === 4 && wide ? 2 : count }}>
      {slide.options!.map((o, i) => {
        const { text, image } = opt(o);
        const right = reveal && slide.correct === i;
        return (
          <li key={i} class={`c${i}${right ? ' right' : reveal && slide.correct != null ? ' dim' : ''}`}>
            <div class="shot">
              {image && <img src={imageUrl(image)} alt="" onLoad={(e) => {
                const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                setRatios((r) => ({ ...r, [i]: w / h }));
              }} />}
              <span class="letter">{LETTERS[i]}</span>
              {right && <em class="tick">✓</em>}
              {votes && <b class="count">{votes[i] ?? 0}</b>}
            </div>
            {text && <p class="cap">{text}</p>}
          </li>
        );
      })}
    </ol>
  );
}

function Options({ slide }: { slide: QuestionSlide }) {
  if (hasPictures(slide)) return <Pictures slide={slide} />;
  return (
    <ol class="options">
      {slide.options!.map((o, i) => (
        <li key={i} class={`c${i}`}>
          <span class="letter">{LETTERS[i]}</span>
          <span>{opt(o).text}</span>
        </li>
      ))}
    </ol>
  );
}

/** Фото к факту: целиком, без обрезки; горизонтальные друг под другом, вертикальные рядом. */
function Shots({ images }: { images: string[] }) {
  const [wide, setWide] = useState<Record<string, boolean>>({});
  const stack = images.length > 1 && images.every((p) => wide[p]);
  return (
    <div class={`shots${stack ? ' stack' : ''}`}>
      {images.slice(0, 4).map((src) => (
        <figure key={src}>
          <img src={imageUrl(src)} alt="" onLoad={(e) => {
            const flat = e.currentTarget.naturalWidth > e.currentTarget.naturalHeight * 1.2;
            setWide((w) => ({ ...w, [src]: flat }));
          }} />
        </figure>
      ))}
    </div>
  );
}

function Question({ screen, timerOn, live }: { screen: Extract<Screen, { kind: 'question' }>; timerOn: boolean; live: LiveData }) {
  const { slide, number, total, block } = screen;
  const images = slide.images ?? [];
  const layout = resolveLayout(slide.layout, images);
  return (
    <div class={`slide question l-${layout}${hasPictures(slide) ? ' has-pics' : ''}`}>
      <header>
        <span class="chip">{block.title}</span>
        <span class="chip">Вопрос {number} из {total}</span>
        {slide.kind === 'fun' && <span class="chip gold">Шуточный · без баллов</span>}
      </header>
      <div class="main">
        {images.length > 0 && <Photos images={images} focus={slide.focus} />}
        <div class="copy">
          <h2 class={slide.text.length > 80 ? 'long' : ''}>{slide.text}</h2>
          {!slide.options && <div class="hint">{live.offline ? 'Запишите ответ на бланке' : `Введите ${slide.kind === 'number' ? 'число' : 'ответ'} на телефоне`}</div>}
        </div>
      </div>
      {slide.options && <Options slide={slide} />}
      <footer>
        <Timer seconds={live.timerTotal ?? slide.timerSec ?? quiz.defaults.timerSec} left={live.secondsLeft} running={timerOn} />
        {!live.offline && (
          <div class={`answered${live.allAnswered ? ' all' : ''}`}>
            {live.allAnswered ? 'Все ответили ✓ ' : 'Ответили '}<b>{live.answered}</b> из {live.players.length}
          </div>
        )}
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

function Reveal({ screen, live }: { screen: Extract<Screen, { kind: 'reveal' }>; live: LiveData }) {
  const { slide, index, count, block } = screen;
  const images = slide.reveal?.images ?? [];
  const votes = slide.options ? live.votes : null;
  const guesses = !votes && slide.answer != null ? live.guesses : null;
  const max = guesses ? Math.max(slide.answer!, ...guesses.map((g) => g.value), 1) * 1.12 : 1;
  const voters = Math.max(1, votes?.reduce((a, b) => a + b, 0) ?? 1);
  const fact = slide.reveal?.text?.trim() ?? '';
  const solo = !fact && !images.length;
  return (
    <div class={`slide reveal${solo ? ' solo' : ''}`}>
      <header>
        <span class="chip">Разбор · {block.title}</span>
        <span class="chip">{index} из {count}</span>
      </header>
      <h3>{slide.text}</h3>
      <div class="reveal-body">
        <div class="result">
          {votes && hasPictures(slide) && <Pictures slide={slide} reveal votes={live.offline ? undefined : votes} />}
          {votes && !hasPictures(slide) && slide.options!.map((o, i) => (
            <div key={i} class={`bar c${i}${slide.correct != null && slide.correct !== i ? ' dim' : ''}`}>
              <span class="letter">{LETTERS[i]}</span>
              <div class="bar-main">
                <div class="bar-label">{opt(o).text}{slide.correct === i && <em> ✓</em>}</div>
                <div class="bar-track"><i style={{ width: `${((votes[i] ?? 0) / voters) * 100}%` }} /></div>
              </div>
              {!live.offline && <span class="count">{votes[i] ?? 0}</span>}
            </div>
          ))}
          {guesses && (
            <>
              <div class="big-answer">{slide.answer!.toLocaleString('ru-RU')} <small>{slide.unit}</small></div>
              <div class="scale">
                <i class="mark" style={{ left: `${(slide.answer! / max) * 100}%` }} />
                {lanes(guesses, max).map((g) => (
                  <div key={g.id} class={`dot lvl${g.lane}`} style={{ left: `${Math.max(0, g.value / max) * 100}%` }}>
                    <span>{g.avatar}</span><small>{g.name}: {g.value.toLocaleString('ru-RU')}</small>
                  </div>
                ))}
              </div>
            </>
          )}
          {!votes && !guesses && (
            <ul class="joined texts">
              {live.texts.map((t) => <li key={t.id}>{t.avatar} {t.name}: {t.value}</li>)}
            </ul>
          )}
        </div>
        {!solo && (
          <aside class={`fact${images.length ? '' : ' words'}`}>
            <span class="tag">💡 Кстати</span>
            {images.length > 0 && <Shots images={images} />}
            {fact && <p>{fact}</p>}
          </aside>
        )}
      </div>
      {live.awards && (
        <ul class="awards">
          {live.awards.map((p) => <li key={p.id} class={p.points >= 1 ? 'full' : ''}>{p.avatar} {p.name} <b>+{num(p.points)}</b></li>)}
          {!live.awards.length && <li>В этот раз баллы никому не достались</li>}
        </ul>
      )}
    </div>
  );
}

function Leaderboard({ screen, still, live }: { screen: Extract<Screen, { kind: 'leaderboard' }>; still: boolean; live: LiveData }) {
  const rows = live.board;
  // чем больше игроков, тем ниже строки, чтобы всё влезало на экран
  const step = Math.min(118, 760 / Math.max(1, rows.length));
  const [moved, setMoved] = useState(still);
  useEffect(() => {
    const t = setTimeout(() => setMoved(true), 700);
    return () => clearTimeout(t);
  }, []);
  return (
    <div class="slide board">
      <header><span class="chip">После блока «{screen.block.title}»</span></header>
      <h2>Таблица</h2>
      <ol style={{ height: rows.length * step }} class={step < 90 ? 'dense' : ''}>
        {rows.map((r) => {
          const delta = r.prev - r.row;
          return (
            <li key={r.id} class={r.place === 1 ? 'first' : ''} style={{ height: step - 16, transform: `translateY(${(moved ? r.row : r.prev) * step}px)` }}>
              <span class="place">{r.place}</span>
              <span class="ava">{r.avatar}</span>
              <span class="name">{r.name}</span>
              <span class={`delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}`}>{delta > 0 ? `▲ ${delta}` : delta < 0 ? `▼ ${-delta}` : '—'}</span>
              <span class="gained">+{num(r.gained)}</span>
              <span class="total">{num(r.total)}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Lobby({ live }: { live: LiveData }) {
  const { code } = live;
  const url = `${live.joinUrl}?room=${code}`;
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
      {!live.offline && <div class="join">
        {qr && <img class="qr" src={qr} alt="QR-код для входа" />}
        <div>
          <p>Наведите камеру телефона</p>
          <p class="code-label">или введите код комнаты</p>
          <div class="code">{code}</div>
        </div>
      </div>}
      <ul class="joined">
        {live.players.map((p) => <li key={p.id}>{p.avatar} {p.name}</li>)}
      </ul>
    </div>
  );
}

function Final({ live }: { live: LiveData }) {
  const rows = live.board;
  return (
    <div class="slide final">
      <h1>С Новым годом!</h1>
      <div class="podium">
        {[1, 0, 2].filter((i) => rows[i]).map((i) => (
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
            background: ['#e0a82e', '#ff6b8b', '#2fc79a', '#4f95f5', '#a46cf0'][i % 5],
          }} />
        ))}
      </div>
    </div>
  );
}

function View({ screen, timerOn = false, still = false, live }: {
  screen: Screen; timerOn?: boolean; still?: boolean; live: LiveData;
}) {
  switch (screen.kind) {
    case 'lobby': return <Lobby live={live} />;
    case 'question': return <Question screen={screen} timerOn={timerOn} live={live} />;
    case 'reveal': return <Reveal screen={screen} live={live} />;
    case 'leaderboard': return <Leaderboard screen={screen} still={still} live={live} />;
    case 'final': return <Final live={live} />;
    case 'answers': return (
      <div class="slide pause">
        <span class="chip">{screen.block.title}</span>
        <h1>А теперь — ответы!</h1>
        <p>Вопросов в блоке: {screen.count}</p>
      </div>
    );
    case 'slide': {
      const { slide } = screen;
      const images = slide.images ?? [];
      const layout = resolveLayout(slide.layout, images);
      return (
        <div class={`slide ${slide.type} l-${layout}`}>
          {slide.type === 'intro' && slide.corner && <span class="chip corner">{slide.corner}</span>}
          <div class="main">
            {images.length > 0 && <Photos images={images} focus={slide.focus} />}
            <div class="copy">
              {slide.type === 'intro' && <h1 class={Math.max(...slide.title.split('\n').map((l) => l.length)) > 14 ? 'long' : ''}>{slide.title}</h1>}
              {slide.text && <p>{slide.text}</p>}
            </div>
          </div>
        </div>
      );
    }
  }
}

export function SlideView({ screen, timerOn = false, still = false, live = sampleLive(screen) }: {
  screen: Screen; timerOn?: boolean; still?: boolean; live?: LiveData;
}) {
  const slide = 'slide' in screen ? screen.slide : undefined;
  // по этой строке понимаем, что содержимое изменилось и размер надо подобрать заново
  const watch = JSON.stringify([screen.kind, slide, live.players.length, live.texts.length, live.awards?.length, live.offline]);
  return (
    <Fit title={slide?.titleSize} text={slide?.textSize} watch={watch}>
      <View screen={screen} timerOn={timerOn} still={still} live={live} />
    </Fit>
  );
}
