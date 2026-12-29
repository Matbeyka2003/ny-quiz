import { useEffect, useRef, useState } from 'preact/hooks';
import { ref, set } from 'firebase/database';
import { Connection } from '../Connection';
import { db, hashParams, serverNow, signIn, watch } from '../firebase';
import type { AnswerValue, KeyEntry, Player, PlayerResult, PublicQuestion, RoomState } from '../protocol';
import { num } from '../scoring';
import themes from '../themes.json';
import '../mobile.css';

const AVATARS = ['🦊', '🐻', '🐱', '🦉', '🐝', '🐸', '🐼', '🦁', '🐧', '🦄', '🐙', '🎅'];
const ROOM = 'quiz.playRoom';

function useWatch<T>(path: string | null) {
  const [value, setValue] = useState<T | null | undefined>(undefined);
  useEffect(() => {
    setValue(undefined);
    if (path) return watch<T>(path, setValue, () => setValue(null));
  }, [path]);
  return value;
}

export function useSeconds(endsAt = 0) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, []);
  return Math.max(0, Math.ceil((endsAt - serverNow()) / 1000));
}

function Answer({ room, uid, q }: { room: string; uid: string; q: PublicQuestion }) {
  const mine = useWatch<AnswerValue>(`rooms/${room}/answers/${q.id}/${uid}`);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const latest = useRef(0);
  const left = useSeconds(q.endsAt);
  const open = q.open && left > 0;

  async function send(value: AnswerValue) {
    setError('');
    setEditing(false);
    const attempt = ++latest.current;
    setSending(true);
    try {
      await set(ref(db, `rooms/${room}/answers/${q.id}/${uid}`), value);
    } catch {
      setError('Не получилось отправить: приём уже закрыт');
    } finally {
      if (attempt === latest.current) setSending(false);
    }
  }

  const answered = mine != null;
  return (
    <>
      <p class="meta">Вопрос {q.number} из {q.total}{open && <b> · {left} с</b>}</p>
      <h2>{q.text}</h2>
      {q.options ? (
        <div class="choices">
          {q.options.map((o, i) => (
            <button key={i} class={`c${i}${answered && Number(mine) !== i ? ' faded' : ''}${Number(mine) === i && answered ? ' picked' : ''}`}
              disabled={!open} onClick={() => send(i)}>
              <span class="letter">{'ABCD'[i]}</span><span>{o || 'фото на экране'}</span>
            </button>
          ))}
        </div>
      ) : answered && !editing ? (
        <div class="mine">Ваш ответ: <b>{mine}</b>{open && <button class="ghost" onClick={() => setEditing(true)}>Изменить</button>}</div>
      ) : open && (
        <form class="entry" onSubmit={(e) => {
          e.preventDefault();
          if (q.kind !== 'number') { if (draft.trim()) send(draft.trim().slice(0, 80)); return; }
          const n = Number(draft.replace(/\s/g, '').replace(',', '.'));
          if (draft.trim() && Number.isFinite(n)) send(n); else setError('Введите число');
        }}>
          <input inputMode={q.kind === 'number' ? 'decimal' : 'text'} maxLength={80} value={draft}
            placeholder={q.kind === 'number' ? (q.unit ?? 'Число') : 'Ваш ответ'} onInput={(e) => setDraft(e.currentTarget.value)} />
          <button class="primary">Ответить</button>
        </form>
      )}
      <p class="status">{error || (sending ? 'Отправляю… проверьте связь' : answered ? (open ? 'Ответ принят, ждём остальных' : 'Ответ принят') : open ? '' : q.endsAt ? 'Приём ответов закрыт' : 'Ведущий читает вопрос — приём скоро откроется')}</p>
    </>
  );
}

function Results({ room, uid }: { room: string; uid: string }) {
  const key = useWatch<Record<string, KeyEntry>>(`rooms/${room}/key`);
  const result = useWatch<PlayerResult>(`rooms/${room}/results/${uid}`);
  if (!key) return null;
  const list = Object.entries(key).sort(([, a], [, b]) => b.n - a.n);
  return (
    <ul class="results">
      {list.map(([id, k]) => {
        const mine = result?.answers?.[id];
        return (
          <li key={id} class={mine?.points ? 'good' : ''}>
            <p>{k.n}. {k.text}</p>
            <p>Правильно: <b>{k.correct}</b></p>
            <p>Ваш ответ: {mine?.value ?? '—'} <em>+{num(mine?.points ?? 0)}</em></p>
          </li>
        );
      })}
    </ul>
  );
}

function Join({ room, uid }: { room: string; uid: string }) {
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(() => AVATARS[Math.floor(Math.random() * AVATARS.length)]);
  const [error, setError] = useState('');
  return (
    <form class="join-form" onSubmit={async (e) => {
      e.preventDefault();
      if (!name.trim()) return;
      try {
        await set(ref(db, `rooms/${room}/players/${uid}`), { name: name.trim(), avatar, joinedAt: serverNow() });
      } catch (err) {
        setError((err as Error).message);
      }
    }}>
      <h2>Как вас зовут?</h2>
      <input maxLength={16} value={name} placeholder="Имя" onInput={(e) => setName(e.currentTarget.value)} />
      <div class="avatars">
        {AVATARS.map((a) => <button type="button" key={a} class={a === avatar ? 'on' : ''} onClick={() => setAvatar(a)}>{a}</button>)}
      </div>
      <button class="primary">Играть</button>
      <p class="status">{error}</p>
    </form>
  );
}

function Room({ room, uid, leave }: { room: string; uid: string; leave: () => void }) {
  const state = useWatch<RoomState>(`rooms/${room}/state`);
  const me = useWatch<Player>(`rooms/${room}/players/${uid}`);
  const result = useWatch<PlayerResult>(`rooms/${room}/results/${uid}`);
  const theme = themes.themes[state?.theme ?? 'newyear'];

  let body;
  if (state === undefined || me === undefined) body = <p class="status">Подключаюсь…</p>;
  else if (state === null) body = <><p class="status">Комнаты {room} нет</p><button class="primary" onClick={leave}>Ввести другой код</button></>;
  else if (!me) body = <Join room={room} uid={uid} />;
  else if (state.question) body = <Answer key={state.question.id} room={room} uid={uid} q={state.question} />;
  else {
    const scores = state.kind === 'reveal' || state.kind === 'leaderboard' || state.kind === 'final';
    body = (
      <>
        <h2>{state.kind === 'lobby' ? 'Вы в игре!' : state.kind === 'final' ? 'С Новым годом!' : 'Смотрите на экран'}</h2>
        {scores && result && <p class="score">{result.place} место · {num(result.total)} очк.</p>}
        {scores && <Results room={room} uid={uid} />}
      </>
    );
  }

  return (
    <div class="phone" style={{ background: `radial-gradient(circle at 20% 0%, ${theme.blobs[0]}, transparent 65%), ${theme.base}` }}>
      {me && <header><span>{me.avatar} {me.name}</span><span>{num(result?.total ?? 0)} очк.</span></header>}
      <main>{body}</main>
    </div>
  );
}

export function PlayApp() {
  const [uid, setUid] = useState('');
  const [room, setRoom] = useState(() => hashParams().get('room') ?? localStorage.getItem(ROOM) ?? '');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { signIn().then(setUid, (e) => setError(e.message)); }, []);
  // новый QR мог открыться в той же вкладке: меняется только код комнаты в адресе
  useEffect(() => {
    const onHash = () => { const next = hashParams().get('room'); if (next) setRoom(next); };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => { if (room) localStorage.setItem(ROOM, room); }, [room]);

  return (
    <>
      <Connection />
      {!uid ? (
        <div class="phone"><main><p class="status">{error || 'Подключаюсь…'}</p></main></div>
      ) : room ? (
        <Room key={room} room={room} uid={uid} leave={() => { localStorage.removeItem(ROOM); setRoom(''); }} />
      ) : (
        <div class="phone"><main>
          <form class="entry" onSubmit={(e) => { e.preventDefault(); if (/^\d{4}$/.test(code)) setRoom(code); }}>
            <h2>Код комнаты с экрана</h2>
            <input inputMode="numeric" maxLength={4} value={code} onInput={(e) => setCode(e.currentTarget.value)} />
            <button class="primary">Войти</button>
          </form>
        </main></div>
      )}
    </>
  );
}
