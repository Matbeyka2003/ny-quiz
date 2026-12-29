import { useEffect, useState } from 'preact/hooks';
import { push, ref, set } from 'firebase/database';
import { Connection } from '../Connection';
import { db, hashParams, serverNow, signIn, watch } from '../firebase';
import { useSeconds } from '../play/PlayApp';
import type { Command, CommandType, HostView } from '../protocol';
import { Manual } from './Manual';
import '../mobile.css';

const ROOM = 'quiz.hostRoom';

function Remote({ room, leave, move }: { room: string; leave: () => void; move: (code: string) => void }) {
  const [view, setView] = useState<HostView | null>(null);
  const [error, setError] = useState('');
  useEffect(() => watch<HostView>(`rooms/${room}/hostview`, setView, (e) => setError(e.message)), [room]);
  const left = useSeconds(view?.question?.endsAt);

  useEffect(() => { if (view?.moved) move(view.moved); }, [view?.moved]);

  if (!view) return <><p class="status">{error || 'Жду экран на ноутбуке…'}</p><button class="ghost" onClick={leave}>Выйти</button></>;

  const send = (type: CommandType, value?: Command['value'] | null, extra: { uid?: string; qid?: string } = {}) => {
    const command: Command = { type, from: view.index, at: serverNow(), ...extra, ...(value != null && { value }) };
    push(ref(db, `rooms/${room}/commands`), command).catch((e) => setError(e.message));
  };
  const q = view.question;
  const waits = !!q && !q.started && !q.locked;
  return (
    <>
      <p class="meta">Комната {room} · экран {view.index + 1} из {view.count}</p>
      <h2>{view.label}</h2>
      <p class="meta">Дальше: {view.next}</p>
      {q && (
        <div class="timer-row">
          {view.correct && <p>Ответ: <b>{view.correct}</b></p>}
          {waits
            ? <button class="primary start" onClick={() => send('open')}>▶ Запустить таймер</button>
            : <p>{q.locked ? 'Разбор уже показан, приём закрыт' : q.open ? `Приём открыт · ${left} с` : 'Приём закрыт'}</p>}
          {q.allIn && !q.locked && <p class="all-in">Все ответили — можно дальше</p>}
          {!q.locked && !waits && (
            <div class="row3">
              <button onClick={() => send('time', -10)} disabled={!q.open}>−10 с</button>
              <button onClick={() => send(q.open ? 'close' : 'open')}>{q.open ? 'Закрыть' : 'Открыть'}</button>
              <button onClick={() => send('time', 10)} disabled={!q.open}>+10 с</button>
            </div>
          )}
        </div>
      )}
      <div class="row2 big">
        <button onClick={() => send('prev')}>← Назад</button>
        <button class="primary" disabled={waits} onClick={() => send('next')}>Дальше →</button>
      </div>
      <div class="row2">
        <button onClick={() => send('reveal')}>К разбору</button>
        <button onClick={() => send('board')}>К таблице</button>
      </div>
      {view.upcoming && (
        <div class="upcoming">
          <p class="meta">Следующий вопрос · №{view.upcoming.n}</p>
          <p class="text">{view.upcoming.text}</p>
          {view.upcoming.options && (
            <ol>
              {view.upcoming.options.map((o, i) => (
                <li key={i} class={view.upcoming!.correct === i ? 'right' : ''}>{'ABCD'[i]}. {o || 'фото'}{view.upcoming!.correct === i && ' ✓'}</li>
              ))}
            </ol>
          )}
          {view.upcoming.answer && <p>Ответ: <b>{view.upcoming.answer}</b></p>}
        </div>
      )}
      <Manual view={view} send={send} />
      {view.index < view.count - 1 && (
        <button class="ghost" onClick={() => { if (confirm('Завершить игру и показать победителей?')) send('finish'); }}>Завершить игру</button>
      )}
      <p class="status">{error}</p>
      <button class="ghost" onClick={leave}>Выйти из пульта</button>
    </>
  );
}

export function HostApp() {
  const [room, setRoom] = useState('');
  const [form, setForm] = useState({ code: hashParams().get('room') ?? '', pin: '' });
  const [error, setError] = useState('');

  // после перезагрузки: PIN повторно не нужен, доступ уже записан в комнате
  useEffect(() => {
    signIn().then((uid) => {
      const saved = localStorage.getItem(ROOM);
      if (!saved) return;
      const off = watch<string>(`rooms/${saved}/controllers/${uid}`, (v) => { if (v) setRoom(saved); setTimeout(() => off()); });
    }, (e) => setError(e.message));
  }, []);

  async function enter(e: Event) {
    e.preventDefault();
    setError('');
    try {
      const uid = await signIn();
      await set(ref(db, `rooms/${form.code}/controllers/${uid}`), form.pin);
      localStorage.setItem(ROOM, form.code);
      setRoom(form.code);
    } catch {
      setError('Неверный код комнаты или PIN');
    }
  }

  return (
    <>
      <Connection />
      <div class="phone"><main>
        {room ? (
          <Remote key={room} room={room} leave={() => { localStorage.removeItem(ROOM); setRoom(''); }}
            move={(code) => { localStorage.setItem(ROOM, code); setRoom(code); }} />
        ) : (
          <form class="entry" onSubmit={enter}>
            <h2>Пульт ведущего</h2>
            <input inputMode="numeric" maxLength={4} placeholder="Код комнаты" value={form.code}
              onInput={(e) => setForm({ ...form, code: e.currentTarget.value })} />
            <input type="password" inputMode="numeric" maxLength={8} placeholder="PIN" value={form.pin}
              onInput={(e) => setForm({ ...form, pin: e.currentTarget.value })} />
            <button class="primary">Войти</button>
            <p class="status">{error}</p>
          </form>
        )}
      </main></div>
    </>
  );
}
