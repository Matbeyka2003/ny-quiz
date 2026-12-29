import { useEffect, useRef, useState } from 'preact/hooks';
import { Connection } from '../Connection';
import { Background, Stage } from '../slides/parts';
import { SlideView } from '../slides/Slides';
import { createRoom, moveToNewRoom, startEngine, type Snapshot } from './engine';

const ROOM = 'quiz.room';
const PIN = 'quiz.pin';

function Setup({ onRoom }: { onRoom: (code: string) => void }) {
  const [pin, setPin] = useState(localStorage.getItem(PIN) ?? '');
  const [run, setRun] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form class="setup" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      try {
        const code = await createRoom(pin, run);
        localStorage.setItem(PIN, pin);
        localStorage.setItem(ROOM, code);
        onRoom(code);
      } catch (err) {
        const message = (err as Error).message;
        setError(/permission.denied/i.test(message)
          ? 'База отклонила запись. Проверьте, что правила из database.rules.json опубликованы в Firebase (Realtime Database → Rules).'
          : message);
        setBusy(false);
      }
    }}>
      <h1>Новая игра</h1>
      <label>PIN для пульта (4–8 цифр)
        <input type="password" inputMode="numeric" pattern="[0-9]{4,8}" required value={pin}
          onInput={(e) => setPin(e.currentTarget.value)} />
      </label>
      <label>Показ
        <select value={run} onChange={(e) => setRun(Number(e.currentTarget.value))}>
          <option value={1}>первый</option><option value={2}>второй</option>
        </select>
      </label>
      <button disabled={busy}>{busy ? 'Создаю комнату…' : 'Начать'}</button>
      {error && <p class="error">{error}</p>}
      <p><a href="#/rehearsal">Прогон</a> · <a href="#/offline">Без интернета</a> · <a href="#/archive">Архив игр</a> · <a href="#/print">Бланк</a></p>
    </form>
  );
}

function Game({ code, onExit, onMove }: { code: string; onExit: () => void; onMove: (code: string) => void }) {
  const [snap, setSnap] = useState<Snapshot>();
  const engine = useRef<ReturnType<typeof startEngine> | undefined>(undefined);

  useEffect(() => {
    engine.current = startEngine(code, (s) => {
      setSnap(s);
      // на случай обрыва сети: офлайн-режим начнёт с того же слайда и с теми же очками
      localStorage.setItem('quiz.last', JSON.stringify({
        index: s.index, board: s.live.board.map(({ name, avatar, total }) => ({ name, avatar, total })),
      }));
    }, (run) => {
      engine.current?.stop();
      moveToNewRoom(code, localStorage.getItem(PIN) ?? '', run).then((next) => {
        localStorage.setItem(ROOM, next);
        onMove(next);
      }, (e) => alert(`Не получилось создать новую игру: ${e.message}`));
    });
    return () => engine.current?.stop();
  }, [code]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.target as HTMLElement).matches('button')) return;
      if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); engine.current?.run('next'); }
      else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) engine.current?.run('prev');
      else if (e.code === 'KeyF') {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  const exit = (
    <button onClick={() => {
      if (!confirm('Выйти из этой игры и начать новую? Комната останется в базе.')) return;
      localStorage.removeItem(ROOM);
      onExit();
    }}>Новая игра</button>
  );

  if (!snap) return <div class="setup"><p>Подключаюсь к комнате {code}…</p><a href="#/offline">Без интернета</a>{exit}</div>;

  return (
    <div class="present">
      <Stage>
        <Background theme={snap.screen.theme} />
        <div class="enter" key={snap.index}><SlideView screen={snap.screen} live={snap.live} /></div>
      </Stage>
      <nav class="rehearsal">
        <button onClick={() => engine.current?.run('prev')}>←</button>
        <span>{snap.index + 1} / {snap.count} · комната {code}</span>
        <button onClick={() => engine.current?.run('next')}>→</button>
        <button onClick={() => engine.current?.run(snap.open ? 'close' : 'open')}>{snap.open ? 'Закрыть приём' : snap.waitsStart ? '▶ Запустить таймер' : 'Открыть приём'}</button>
        <button onClick={() => engine.current?.run('time', 10)}>+10 с</button>
        <button onClick={() => { if (confirm('Завершить игру и показать победителей?')) engine.current?.run('finish'); }}>Завершить</button>
        <a href="#/offline">Офлайн</a>
        {exit}
      </nav>
      {snap.error && <div class="connection">Ошибка базы: {snap.error}</div>}
    </div>
  );
}

export function GameApp() {
  const [code, setCode] = useState(localStorage.getItem(ROOM));
  return (
    <>
      <Connection />
      {code ? <Game key={code} code={code} onExit={() => setCode(null)} onMove={setCode} /> : <Setup onRoom={setCode} />}
    </>
  );
}
