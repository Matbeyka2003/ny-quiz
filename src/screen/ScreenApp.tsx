import { useEffect, useMemo, useState } from 'preact/hooks';
import { quiz } from '../content';
import { buildDeck } from '../deck';
import { Background, Stage } from '../slides/parts';
import { SlideView } from '../slides/Slides';
import { lastGame, offlineLive, ScoreTable, useScores } from './offline';

const fromHash = () => Number(new URLSearchParams(location.hash.split('?')[1]).get('s') ?? 1) - 1;

/** Листаем экраны без игроков: «Прогон» с примерными ответами или офлайн-игра с ручными баллами. */
export function ScreenApp({ offline = false }: { offline?: boolean }) {
  const route = offline ? 'offline' : 'rehearsal';
  const [people, setPeople] = useScores();
  const [table, setTable] = useState(false);
  const deck = useMemo(() => buildDeck(quiz), []);
  const clamp = (n: number) => Math.max(0, Math.min(deck.length - 1, n || 0));
  const [index, setIndex] = useState(() =>
    clamp(offline && !location.hash.includes('s=') ? (lastGame()?.index ?? 0) : fromHash()));
  const [overview, setOverview] = useState(() => location.hash.includes('overview'));
  const [timerOn, setTimerOn] = useState(false);

  const go = (n: number) => { setTimerOn(false); setIndex(clamp(n)); };

  useEffect(() => {
    history.replaceState(null, '', `#/${route}?s=${index + 1}${overview ? '&overview' : ''}`);
  }, [index, overview]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches('input')) return;
      if (offline && e.code === 'KeyS') { setTable((v) => !v); return; }
      if (table) return;
      if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(index + 1); }
      else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) go(index - 1);
      else if (e.code === 'KeyO') setOverview((v) => !v);
      else if (e.code === 'KeyT') setTimerOn((v) => !v);
      else if (e.code === 'KeyF') {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  if (overview) {
    return (
      <div class="overview">
        <h1>Прогон · экранов: {deck.length}</h1>
        <div class="grid">
          {deck.map((s, i) => (
            <button key={i} class="thumb" onClick={() => { go(i); setOverview(false); }}>
              <Stage><Background theme={s.theme} /><SlideView screen={s} still /></Stage>
              <span>{i + 1}{'slide' in s && s.slide.draft ? ' · черновик' : ''}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const screen = deck[index];
  return (
    <div class="present">
      <Stage>
        <Background theme={screen.theme} />
        <div class="enter" key={index}><SlideView screen={screen} timerOn={timerOn} live={offline ? offlineLive(screen, people) : undefined} /></div>
      </Stage>
      <nav class="rehearsal">
        <button onClick={() => go(index - 1)} aria-label="Назад">←</button>
        <span>{index + 1} / {deck.length}</span>
        <button onClick={() => go(index + 1)} aria-label="Дальше">→</button>
        <button onClick={() => setTimerOn((v) => !v)}>Таймер (T)</button>
        <button onClick={() => setOverview(true)}>Обзор (O)</button>
        {offline && <button onClick={() => setTable(true)}>Баллы (S)</button>}
        {offline && <a href="#/screen">К игре</a>}
      </nav>
      {table && <ScoreTable people={people} setPeople={setPeople} close={() => setTable(false)} />}
    </div>
  );
}
