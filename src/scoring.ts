import type { AnswerValue, Player } from './protocol';
import type { Screen } from './deck';
import type { QuestionSlide } from './types';

export type Answers = Record<string, AnswerValue>; // uid → ответ

/** Баллы с половинками — по-русски: «2,5». */
export const num = (n: number) => n.toLocaleString('ru-RU');

/**
 * choice — 1 за верный; fun — 0.
 * number — по близости: ближайшим 1, следующим 0,5; если игроков больше четырёх, то и третьим 0,5.
 * Одинаково близкие ответы занимают одно место.
 */
export function scoreQuestion(q: QuestionSlide, answers: Answers, players: number): Record<string, number> {
  const out: Record<string, number> = {};
  const entries = Object.entries(answers);
  if (q.kind === 'choice') {
    for (const [uid, v] of entries) out[uid] = Number(v) === q.correct ? 1 : 0;
  } else if (q.kind === 'number' && q.answer != null) {
    // округление убирает хвосты дробей: 0,9 и 1,1 одинаково далеки от 1
    const off = entries
      .map(([uid, v]) => [uid, Math.round(Math.abs(Number(v) - q.answer!) * 1e6)] as const)
      .filter(([, d]) => Number.isFinite(d));
    const places = [...new Set(off.map(([, d]) => d))].sort((a, b) => a - b);
    const prizes = players > 4 ? [1, 0.5, 0.5] : [1, 0.5];
    for (const [uid, d] of off) out[uid] = prizes[places.indexOf(d)] ?? 0;
  } else {
    for (const [uid] of entries) out[uid] = 0;
  }
  return out;
}

/**
 * Какие вопросы пора засчитать, когда на экране deck[index].
 * Разборы можно перескочить кнопкой «К таблице», поэтому считаем всё заданное, что осталось позади.
 * Незаданные вопросы не трогаем: к ним можно вернуться.
 */
export function revealedAt(deck: Screen[], index: number, asked: Record<string, unknown>): string[] {
  const out = new Set<string>();
  const current = deck[index];
  if (current.kind === 'reveal') out.add(current.slide.id);
  deck.forEach((s, i) => {
    if (i > index) return;
    if (s.kind === 'reveal' && asked[s.slide.id]) out.add(s.slide.id);
    // блок без разбора засчитывается, когда ушли в следующий
    if (s.kind === 'question' && s.block.autoReveal === false && asked[s.slide.id] && current.kind !== 'lobby') {
      const passed = current.kind === 'final' || ('block' in current && current.block.id !== s.block.id);
      if (passed) out.add(s.slide.id);
    }
  });
  return [...out];
}

export interface Row extends Player {
  id: string;
  /** позиция строки сейчас и до этого блока (для анимации) */
  row: number;
  prev: number;
  /** место с учётом равенства: 1, 1, 3 */
  place: number;
  total: number;
  gained: number;
}

export function standings(
  players: Record<string, Player>,
  scored: { id: string; points: Record<string, number> }[],
  blockIds: string[] = [],
  /** ручные правки баллов ведущим */
  adjust: Record<string, number> = {},
): Row[] {
  const sum = (uid: string, list: typeof scored) => list.reduce((s, q) => s + (q.points[uid] ?? 0), adjust[uid] ?? 0);
  const byJoin = Object.keys(players).sort((a, b) => (players[a].joinedAt ?? 0) - (players[b].joinedAt ?? 0));
  const rank = (list: typeof scored) => [...byJoin].sort((a, b) => sum(b, list) - sum(a, list));
  const before = scored.filter((q) => !blockIds.includes(q.id));
  const prev = rank(before);
  const now = rank(scored);
  return now.map((id, row) => {
    const total = sum(id, scored);
    return {
      ...players[id], id, row, total,
      prev: prev.indexOf(id),
      place: now.findIndex((other) => sum(other, scored) === total) + 1,
      gained: total - sum(id, before),
    };
  });
}

/** Кто что получил за вопрос: сначала самые большие баллы, нулевых не показываем. */
export function awards(players: Record<string, Player>, points: Record<string, number>) {
  return Object.entries(players)
    .map(([id, p]) => ({ ...p, id, points: points[id] ?? 0 }))
    .filter((p) => p.points > 0)
    .sort((a, b) => b.points - a.points || (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
}
