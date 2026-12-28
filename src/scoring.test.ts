import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scoreQuestion, standings } from './scoring.ts';

const num = { type: 'question', id: 'n', kind: 'number', text: '', answer: 100 } as const;

test('вариант: 1 за верный', () => {
  const q = { type: 'question', id: 'c', kind: 'choice', text: '', correct: 1 } as const;
  assert.deepEqual(scoreQuestion(q, { a: 1, b: 0 }, 20), { a: 1, b: 0 });
});

test('число: все ближайшие получают 2, в коридоре — 1', () => {
  assert.deepEqual(scoreQuestion(num, { a: 95, b: 105, c: 120, d: 121 }, 20), { a: 2, b: 2, c: 1, d: 0 });
});

test('число: ближайший получает 2, даже если вне коридора', () => {
  assert.deepEqual(scoreQuestion(num, { a: 10, b: 500 }, 20), { a: 2, b: 0 });
});

test('шуточный и пустые ответы', () => {
  const q = { type: 'question', id: 'f', kind: 'fun', text: '' } as const;
  assert.deepEqual(scoreQuestion(q, { a: 0 }, 20), { a: 0 });
  assert.deepEqual(scoreQuestion(num, {}, 20), {});
});

test('таблица: общий счёт, за блок, равные места, прежняя позиция', () => {
  const players = { a: { name: 'А', avatar: '1', joinedAt: 1 }, b: { name: 'Б', avatar: '2', joinedAt: 2 }, c: { name: 'В', avatar: '3', joinedAt: 3 } };
  const rows = standings(players, [{ id: 'q1', points: { a: 1 } }, { id: 'q2', points: { b: 2, c: 1 } }], ['q2']);
  assert.deepEqual(rows.map((r) => [r.id, r.place, r.total, r.gained, r.prev]), [['b', 1, 2, 2, 1], ['a', 2, 1, 0, 0], ['c', 2, 1, 1, 2]]);
});
