import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toCsv } from './csv.ts';
import { shuffleOptions } from './shuffle.ts';
import { moveItem } from './editor/move.ts';
import { buildDeck } from './deck.ts';
import { revealedAt, scoreQuestion, standings } from './scoring.ts';

const num = { type: 'question', id: 'n', kind: 'number', text: '', answer: 100 } as const;

test('вариант: 1 за верный', () => {
  const q = { type: 'question', id: 'c', kind: 'choice', text: '', correct: 1 } as const;
  assert.deepEqual(scoreQuestion(q, { a: 1, b: 0 }, 2), { a: 1, b: 0 });
});

test('число, до 4 игроков: ближайшие 1, вторые по близости 0,5', () => {
  assert.deepEqual(scoreQuestion(num, { a: 95, b: 105, c: 120, d: 121 }, 4), { a: 1, b: 1, c: 0.5, d: 0 });
});

test('число, больше 4 игроков: платят три места', () => {
  assert.deepEqual(scoreQuestion(num, { a: 100, b: 99, c: 103, d: 110, e: 500 }, 7), { a: 1, b: 0.5, c: 0.5, d: 0, e: 0 });
});

test('число: никто не угадал и промах велик — места всё равно раздаются', () => {
  assert.deepEqual(scoreQuestion(num, { a: 10, b: 500 }, 2), { a: 1, b: 0.5 });
});

test('шуточный и пустые ответы', () => {
  const q = { type: 'question', id: 'f', kind: 'fun', text: '' } as const;
  assert.deepEqual(scoreQuestion(q, { a: 0 }, 1), { a: 0 });
  assert.deepEqual(scoreQuestion(num, {}, 4), {});
});

test('таблица: общий счёт, за блок, равные места, прежняя позиция', () => {
  const players = { a: { name: 'А', avatar: '1', joinedAt: 1 }, b: { name: 'Б', avatar: '2', joinedAt: 2 }, c: { name: 'В', avatar: '3', joinedAt: 3 } };
  const rows = standings(players, [{ id: 'q1', points: { a: 1 } }, { id: 'q2', points: { b: 2, c: 1 } }], ['q2']);
  assert.deepEqual(rows.map((r) => [r.id, r.place, r.total, r.gained, r.prev]), [['b', 1, 2, 2, 1], ['a', 2, 1, 0, 0], ['c', 2, 1, 1, 2]]);
});

test('перескок к таблице засчитывает заданные вопросы и не трогает незаданные', () => {
  const q = (id: string) => ({ type: 'question' as const, id, kind: 'number' as const, text: id, answer: 1 });
  const deck = buildDeck({ title: '', defaults: { timerSec: 1, numberTolerancePct: 0 }, blocks: [{ id: 'b', title: '', theme: 'ocean', slides: [q('a'), q('b'), q('c')] }] });
  const board = deck.findIndex((s) => s.kind === 'leaderboard');
  assert.deepEqual(revealedAt(deck, board, { a: 1, b: 1 }), ['a', 'b']);
  assert.deepEqual(revealedAt(deck, 2, { a: 1, b: 1 }), []);
});

test('ручная правка баллов входит в итог, но не в «за блок»', () => {
  const rows = standings({ a: { name: 'А', avatar: '1' } }, [{ id: 'q', points: { a: 1 } }], ['q'], { a: 3 });
  assert.deepEqual([rows[0].total, rows[0].gained], [4, 1]);
});

test('CSV: кавычки и защита от формул, отрицательные числа не портятся', () => {
  const csv = toCsv(['a', 'b'], [['=1+1', '-5'], ['x,"y"', 2]]);
  assert.equal(csv, '\uFEFFa,b\r\n\'=1+1,-5\r\n"x,""y""",2\r\n');
});

test('перетаскивание: вставка перед позицией, внутри списка и между списками', () => {
  const a = [1, 2, 3, 4];
  assert.equal(moveItem(a, 0, a, 3), 2);
  assert.deepEqual(a, [2, 3, 1, 4]);
  moveItem(a, 3, a, 0);
  assert.deepEqual(a, [4, 2, 3, 1]);
  const b = [9];
  moveItem(a, 0, b, 1);
  assert.deepEqual([a, b], [[2, 3, 1], [9, 4]]);
});

test('перемешивание: верный ответ остаётся верным и бывает на любом месте', () => {
  const quiz = { title: '', defaults: { timerSec: 40, numberTolerancePct: 20 }, blocks: [{ id: 'b', title: '', theme: 'ocean' as const,
    slides: [{ type: 'question' as const, id: 'q', kind: 'choice' as const, text: '', options: ['w', 'x', 'y', 'z'], correct: 2 }] }] };
  const places = [0, 0, 0, 0];
  for (let i = 0; i < 4000; i++) {
    const q = shuffleOptions(quiz, `s${i}`).blocks[0].slides[0];
    assert.ok(q.type === 'question');
    assert.equal(q.options![q.correct!], 'y');
    assert.deepEqual([...q.options!].sort(), ['w', 'x', 'y', 'z']);
    places[q.correct!]++;
  }
  assert.ok(places.every((n) => n > 850 && n < 1150), places.join());
  assert.deepEqual(shuffleOptions(quiz, 'a'), shuffleOptions(quiz, 'a'));
});

test('слайд «только с ответами» переезжает в разбор', () => {
  const q = (id: string) => ({ type: 'question' as const, id, kind: 'fun' as const, text: id });
  const deck = buildDeck({ title: '', defaults: { timerSec: 40, numberTolerancePct: 20 }, blocks: [{ id: 'b', title: '', theme: 'ocean',
    slides: [q('a'), { type: 'info', text: 'i', onReveal: true }, q('c')] }] });
  assert.deepEqual(deck.map((s) => s.kind), ['lobby', 'question', 'question', 'answers', 'reveal', 'slide', 'reveal', 'leaderboard', 'final']);
});
