// Примерные игроки и ответы — только для прогона и редактора, чтобы видеть разбор и таблицу.
import type { Screen } from './deck';
import type { LiveData } from './live';
import { PUBLIC_URL } from './firebase';
import { awards, scoreQuestion, standings } from './scoring';

const players = [
  ['Мама', '🦊'], ['Папа', '🐻'], ['Аня', '🐱'], ['Дед', '🦉'], ['Бабуля', '🐝'], ['Костя', '🐸'],
].map(([name, avatar], i) => ({ id: `p${i}`, name, avatar, joinedAt: i }));

export function sampleLive(screen: Screen): LiveData {
  const blockIndex = screen.kind === 'leaderboard' ? screen.blockIndex : 6;
  const scored = Array.from({ length: blockIndex + 1 }, (_, b) => ({
    id: `b${b}`,
    points: Object.fromEntries(players.map((p, i) => [p.id, ((i * 3 + b * 5) % 7) + (i < 3 ? 1 : 0)])),
  }));
  const slide = screen.kind === 'reveal' || screen.kind === 'question' ? screen.slide : undefined;
  const n = slide?.options?.length ?? 0;
  const picks = n ? players.map((_, p) => (p % 3 === 0 ? (p + 1) % n : (slide!.correct ?? p % n))) : [];
  const votes = Array.from({ length: n }, (_, i) => picks.filter((v) => v === i).length);
  const guesses = !n && slide?.answer != null
    ? [1, 0.5, 1.15, 1.7, 0.8, 1.35].map((k, i) => ({ ...players[i], value: Math.max(1, Math.round(slide.answer! * k)) }))
    : [];
  const given = Object.fromEntries(n ? players.map((p, i) => [p.id, picks[i]]) : guesses.map((g) => [g.id, g.value]));
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  return {
    ...(screen.kind === 'reveal' && screen.slide.kind !== 'fun' && { awards: awards(byId, scoreQuestion(screen.slide, given, players.length)) }),
    code: '2026', joinUrl: `${PUBLIC_URL}#/play`, players, answered: 0, votes, guesses, texts: [],
    board: standings(Object.fromEntries(players.map((p) => [p.id, p])), scored, [`b${blockIndex}`]),
  };
}
