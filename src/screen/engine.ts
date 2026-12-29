// «Сервер» игры живёт на ноутбуке ведущего: он один знает весь квиз и пишет состояние в комнату.
import { get, onChildAdded, push, ref, remove, set, update } from 'firebase/database';
import { quiz } from '../content';
import { buildDeck, type Screen } from '../deck';
import { db, PUBLIC_URL, serverNow, signIn, watch } from '../firebase';
import type { LiveData } from '../live';
import type { AnswerValue, Command, HostView, KeyEntry, NavCommand, Player, PlayerResult, Report, RoomState } from '../protocol';
import { awards, revealedAt, scoreQuestion, standings, type Answers } from '../scoring';
import { shuffleOptions } from '../shuffle';
import type { QuestionSlide } from '../types';

const LETTERS = 'ABCD';

interface Saved {
  index: number;
  run: number;
  /** зерно порядка вариантов; у старых комнат его нет */
  seed?: string;
  q?: Record<string, { open: boolean; endsAt: number; total: number }>;
  revealed?: Record<string, boolean>;
  adjust?: Record<string, number>;
}

export interface ArchiveEntry { code: string; createdAt: number; run: number }
export const ARCHIVE = 'quiz.archive';
export const readArchive = (): ArchiveEntry[] => JSON.parse(localStorage.getItem(ARCHIVE) ?? '[]');
/** Ответили ли все с телефонами; добавленных вручную (id на «m-») не ждём. */
const everyone = (ids: string[], answers: Answers = {}) => {
  const phones = ids.filter((id) => !id.startsWith('m-'));
  return phones.length > 0 && phones.every((id) => answers[id] != null);
};
const AVATARS = ['🎈', '⭐', '🍊', '🎄', '🍀', '🚀'];

export interface Snapshot { screen: Screen; index: number; count: number; live: LiveData; open: boolean; waitsStart: boolean; error: string }

const optionText = (q: QuestionSlide, i: number) => {
  const o = q.options?.[i];
  return o == null ? '' : typeof o === 'string' ? o : o.text;
};

const show = (q: QuestionSlide, v: AnswerValue) => {
  if (!q.options) return String(v);
  const text = optionText(q, Number(v));
  return text ? `${LETTERS[Number(v)]}. ${text}` : LETTERS[Number(v)];
};

const correctText = (q: QuestionSlide) =>
  q.kind === 'choice' ? show(q, q.correct!) : q.kind === 'number' ? `${q.answer} ${q.unit ?? ''}`.trim() : 'шуточный вопрос';

const title = (s: Screen | undefined) => {
  if (!s) return '—';
  if (s.kind === 'lobby') return 'Лобби';
  if (s.kind === 'final') return 'Финал';
  if (s.kind === 'answers') return `Ответы · ${s.block.title}`;
  if (s.kind === 'leaderboard') return `Таблица · ${s.block.title}`;
  if (s.kind === 'reveal') return `Разбор: ${s.slide.text}`;
  if (s.kind === 'question') return `Вопрос ${s.number}: ${s.slide.text}`;
  return s.slide.type === 'intro' ? s.slide.title : (s.slide.text ?? 'Слайд');
};

const isAnswerSlide = (s: Screen) => s.kind === 'slide' && s.slide.type === 'info' && !!s.slide.onReveal;

/** Создаёт новую комнату с свободным кодом из четырёх цифр. */
export async function createRoom(pin: string, run: number): Promise<string> {
  const uid = await signIn();
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    try {
      await set(ref(db, `rooms/${code}`), {
        meta: { hostUid: uid, createdAt: serverNow() },
        engine: { index: 0, run, seed: Math.random().toString(36).slice(2, 10) },
        state: { kind: 'lobby', theme: 'newyear' },
      });
    } catch (e) {
      // код занят чужой комнатой — пробуем другой
      if (attempt === 7) throw e;
      continue;
    }
    await set(ref(db, `secrets/${code}/pin`), pin);
    await set(ref(db, `rooms/${code}/controllers/${uid}`), pin);
    localStorage.setItem(ARCHIVE, JSON.stringify([{ code, createdAt: serverNow(), run }, ...readArchive()]));
    return code;
  }
  throw new Error('Не нашлось свободного кода');
}

/** Новая игра по команде с пульта: переносим вошедшие пульты и сообщаем им новый код. */
export async function moveToNewRoom(from: string, pin: string, run: number): Promise<string> {
  const code = await createRoom(pin, run);
  const controllers = (await get(ref(db, `rooms/${from}/controllers`))).val() as Record<string, string> | null;
  await Promise.all(Object.keys(controllers ?? {}).map((uid) => set(ref(db, `rooms/${code}/controllers/${uid}`), pin)));
  await set(ref(db, `rooms/${from}/hostview/moved`), code);
  return code;
}

export function startEngine(code: string, onChange: (s: Snapshot) => void, onNewGame: (run: number) => void) {
  const room = `rooms/${code}`;
  let saved: Saved | undefined;
  let game = quiz;
  let players: Record<string, Player> = {};
  let answers: Record<string, Answers> = {};
  let deck: Screen[] = [];
  let error = '';
  let stopped = false;
  // после перезагрузки не публикуем, пока не пришли и игроки, и ответы: иначе на миг затрём очки
  const waiting = new Set(['players', 'answers']);
  const unsubscribe: (() => void)[] = [];
  const questions = () => game.blocks.flatMap((b) => b.slides.filter((s): s is QuestionSlide => s.type === 'question'));

  const fail = (e: Error) => { error = e.message; emit(); };

  function pointsFor(q: QuestionSlide) {
    // ответы убранных игроков не должны занимать призовые места
    const given = Object.fromEntries(Object.entries(answers[q.id] ?? {}).filter(([uid]) => players[uid]));
    return scoreQuestion(q, given, Object.keys(players).length);
  }

  function scored() {
    return questions()
      .filter((q) => saved?.revealed?.[q.id])
      .map((q) => ({ id: q.id, points: pointsFor(q) }));
  }

  function snapshot(): Snapshot {
    const screen = deck[saved!.index];
    const slide = screen.kind === 'question' || screen.kind === 'reveal' ? screen.slide : undefined;
    const given = slide ? Object.entries(answers[slide.id] ?? {}).filter(([uid]) => players[uid]) : [];
    const timer = slide ? saved!.q?.[slide.id] : undefined;
    const blockIds = screen.kind === 'leaderboard'
      ? screen.block.slides.flatMap((s) => (s.type === 'question' ? [s.id] : []))
      : [];
    const list = Object.entries(players)
      .map(([id, p]) => ({ id, ...p }))
      .sort((a, b) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
    return {
      screen, index: saved!.index, count: deck.length, error, open: !!timer?.open,
      waitsStart: screen.kind === 'question' && !timer && !saved!.revealed?.[screen.slide.id],
      live: {
        code,
        joinUrl: `${import.meta.env.DEV ? PUBLIC_URL : location.origin + location.pathname}#/play`,
        players: list,
        answered: given.length,
        allAnswered: screen.kind === 'question' && everyone(Object.keys(players), answers[screen.slide.id]),
        secondsLeft: timer ? (timer.open ? Math.max(0, Math.ceil((timer.endsAt - serverNow()) / 1000)) : 0) : undefined,
        timerTotal: timer?.total,
        votes: (slide?.options ?? []).map((_, i) => given.filter(([, v]) => Number(v) === i).length),
        guesses: given.map(([id, v]) => ({ id, ...players[id], value: Number(v) })).filter((g) => Number.isFinite(g.value)),
        texts: given.map(([id, v]) => ({ id, ...players[id], value: String(v) })),
        board: standings(players, scored(), blockIds, saved!.adjust),
        ...(screen.kind === 'reveal' && screen.slide.kind !== 'fun' && { awards: awards(players, pointsFor(screen.slide)) }),
      },
    };
  }

  const emit = () => { if (!stopped && saved && !waiting.size) onChange(snapshot()); };

  /** Пишет в комнату то, что видят телефоны и пульт. */
  function publish() {
    if (!saved || waiting.size) return;
    const screen = deck[saved.index];
    // слайд «только с ответами» — часть разбора: на телефонах остаются результаты
    const state: RoomState = { kind: isAnswerSlide(screen) ? 'reveal' : screen.kind, theme: screen.theme };
    const view: HostView = {
      index: saved.index, count: deck.length, label: title(screen), next: title(deck[saved.index + 1]),
    };
    if (screen.kind === 'question') {
      const q = screen.slide;
      const timer = saved.q?.[q.id] ?? { open: false, endsAt: 0, total: 0 };
      state.question = {
        id: q.id, kind: q.kind, text: q.short || q.text, number: screen.number, total: screen.total,
        open: timer.open, endsAt: timer.endsAt,
        ...(q.options && { options: q.options.map((_, i) => optionText(q, i)) }),
        ...(q.unit && { unit: q.unit }),
      };
      view.question = { id: q.id, started: !!saved.q?.[q.id], allIn: everyone(Object.keys(players), answers[q.id]), open: timer.open, endsAt: timer.endsAt, locked: !!saved.revealed?.[q.id] };
      view.correct = correctText(q);
    }

    const upcoming = deck.slice(saved.index + 1).find((s) => s.kind === 'question');
    if (upcoming?.kind === 'question') {
      const q = upcoming.slide;
      view.upcoming = {
        n: upcoming.number, text: q.text,
        ...(q.options && { options: q.options.map((_, i) => optionText(q, i)) }),
        ...(q.kind === 'choice' && q.correct != null && { correct: q.correct }),
        ...(q.kind === 'number' && { answer: correctText(q) }),
      };
    }

    const all = scored();
    const rows = standings(players, all, [], saved.adjust);
    const key: Record<string, KeyEntry> = {};
    const numbers = new Map(deck.flatMap((s) => (s.kind === 'question' ? [[s.slide.id, s.number] as const] : [])));
    for (const q of questions()) {
      if (saved.revealed?.[q.id]) key[q.id] = { n: numbers.get(q.id) ?? 0, text: q.short || q.text, correct: correctText(q) };
    }
    const results: Record<string, PlayerResult> = {};
    for (const row of rows) {
      results[row.id] = {
        total: row.total, place: row.place,
        answers: Object.fromEntries(all.flatMap(({ id, points }) => {
          const q = questions().find((x) => x.id === id)!;
          const v = answers[id]?.[row.id];
          return v == null ? [] : [[id, { value: show(q, v), points: points[row.id] ?? 0 }]];
        })),
      };
    }
    view.players = [...rows]
      .sort((a, b) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0))
      .map((r) => ({
        id: r.id, name: r.name, avatar: r.avatar, total: r.total,
        answered: screen.kind === 'question' && answers[screen.slide.id]?.[r.id] != null,
        answers: Object.fromEntries(Object.entries(answers).flatMap(([qid, a]) => (a[r.id] == null ? [] : [[qid, a[r.id]]]))),
      }));
    const asked = questions().filter((q) => saved!.q?.[q.id]);
    view.asked = asked.map((q) => ({
      id: q.id, n: numbers.get(q.id) ?? 0, text: q.short || q.text, kind: q.kind,
      ...(q.options && { options: q.options.map((_, i) => optionText(q, i)) }),
    }));

    const report: Report = {
      players: rows.map((r) => ({ place: r.place, name: r.name, avatar: r.avatar, total: r.total, adjust: saved!.adjust?.[r.id] ?? 0 })),
      answers: asked.flatMap((q) => {
        const points = all.find((x) => x.id === q.id)?.points ?? {};
        return rows.flatMap((r) => {
          const v = answers[q.id]?.[r.id];
          return v == null ? [] : [{
            n: numbers.get(q.id) ?? 0, question: q.text, correct: correctText(q),
            name: r.name, answer: show(q, v), points: points[r.id] ?? 0,
          }];
        });
      }),
    };

    update(ref(db, room), { state, hostview: view, key, results, report }).catch(fail);
    emit();
  }

  function commit(patch: Partial<Saved>) {
    saved = { ...saved!, ...patch };
    set(ref(db, `${room}/engine`), saved).catch(fail);
    publish();
  }

  const timerFor = (id: string, patch: { open: boolean; endsAt: number; total: number }) =>
    ({ ...saved!.q, [id]: patch });

  function open(q: QuestionSlide) {
    const total = q.timerSec ?? quiz.defaults.timerSec;
    commit({ q: timerFor(q.id, { open: true, endsAt: serverNow() + total * 1000, total }) });
  }

  function close(id: string) {
    const t = saved!.q?.[id];
    if (t?.open) commit({ q: timerFor(id, { ...t, open: false }) });
  }

  function go(to: number) {
    if (!saved) return;
    const index = Math.max(0, Math.min(deck.length - 1, to));
    if (index === saved.index) return;
    const from = deck[saved.index];
    if (from.kind === 'question') close(from.slide.id);
    const revealed = { ...saved.revealed };
    for (const id of revealedAt(deck, index, saved.q ?? {})) revealed[id] = true;
    commit({ index, revealed });
  }

  function jump(kind: 'reveal' | 'leaderboard') {
    const next = deck.findIndex((s, i) => i > saved!.index && (s.kind === kind || (kind === 'reveal' && (s.kind === 'answers' || isAnswerSlide(s)))));
    if (next >= 0) go(next);
  }

  /** Ручные правки: ответы на бумажке, игрок без телефона, спорные баллы. */
  function manual(c: Command) {
    if (c.type === 'newGame') return onNewGame(Number(c.value) || saved!.run);
    if (c.type === 'addPlayer') {
      const name = String(c.value ?? '').trim().slice(0, 16);
      const n = Object.keys(players).length;
      if (name) set(ref(db, `${room}/players/m-${push(ref(db, `${room}/players`)).key}`), { name, avatar: AVATARS[n % AVATARS.length], joinedAt: serverNow() }).catch(fail);
      return;
    }
    if (!c.uid || !players[c.uid]) return;
    if (c.type === 'removePlayer') remove(ref(db, `${room}/players/${c.uid}`)).catch(fail);
    else if (c.type === 'adjust') commit({ adjust: { ...saved!.adjust, [c.uid]: (saved!.adjust?.[c.uid] ?? 0) + (Number(c.value) || 0) } });
    else if (c.type === 'answer' && questions().some((q) => q.id === c.qid)) {
      set(ref(db, `${room}/answers/${c.qid}/${c.uid}`), c.value ?? null).catch(fail);
    }
  }

  function run(type: NavCommand, value = 0) {
    if (!saved) return;
    const screen = deck[saved.index];
    if (type === 'next') {
      // таймер запускает ведущий: пока вопрос не стартовал, «Дальше» не пролистывает его, а запускает
      if (screen.kind === 'question' && !saved.q?.[screen.slide.id] && !saved.revealed?.[screen.slide.id]) return open(screen.slide);
      return go(saved.index + 1);
    }
    if (type === 'finish') return go(deck.length - 1);
    if (type === 'prev') return go(saved.index - 1);
    if (type === 'reveal') return jump('reveal');
    if (type === 'board') return jump('leaderboard');
    // после разбора правильный ответ уже виден — приём повторно не открываем
    if (screen.kind !== 'question' || saved.revealed?.[screen.slide.id]) return;
    const id = screen.slide.id;
    const t = saved.q?.[id];
    if (type === 'open' && !t?.open) return open(screen.slide);
    if (type === 'close') return close(id);
    if (type === 'time' && t?.open) {
      const endsAt = Math.max(serverNow(), t.endsAt + value * 1000);
      commit({ q: timerFor(id, { ...t, endsAt, total: Math.max(t.total, Math.ceil((endsAt - serverNow()) / 1000)) }) });
    }
  }

  async function start() {
    await signIn();
    if (stopped) return;
    let loaded = false;
    unsubscribe.push(watch<Saved>(`${room}/engine`, (v) => {
      if (!v) return fail(new Error('Комната не найдена'));
      if (loaded) return;
      loaded = true;
      game = v.seed ? shuffleOptions(quiz, v.seed) : quiz;
      deck = buildDeck(game, v.run);
      saved = { ...v, index: Math.min(v.index, deck.length - 1) };
      publish();
    }, fail));
    unsubscribe.push(watch<Record<string, Player>>(`${room}/players`, (v) => { players = v ?? {}; waiting.delete('players'); publish(); }, fail));
    unsubscribe.push(watch<Record<string, Answers>>(`${room}/answers`, (v) => { answers = v ?? {}; waiting.delete('answers'); publish(); }, fail));
    unsubscribe.push(onChildAdded(ref(db, `${room}/commands`), (s) => {
      const c = s.val() as Command;
      remove(s.ref);
      // старые команды и повторные нажатия «Дальше» с уже пройденного экрана игнорируем
      if (!saved || serverNow() - c.at > 10_000) return;
      if (c.type === 'answer' || c.type === 'addPlayer' || c.type === 'removePlayer' || c.type === 'adjust' || c.type === 'newGame') manual(c);
      else if (c.from === saved.index) run(c.type, Number(c.value ?? 0));
    }, fail));
  }

  const tick = setInterval(() => {
    if (!saved) return;
    const screen = deck[saved.index];
    if (screen.kind !== 'question') return;
    const t = saved.q?.[screen.slide.id];
    if (t?.open && serverNow() >= t.endsAt) close(screen.slide.id);
    else if (t?.open) emit();
  }, 250);

  start().catch(fail);

  return {
    run,
    stop() {
      stopped = true;
      clearInterval(tick);
      unsubscribe.forEach((u) => u());
    },
  };
}
