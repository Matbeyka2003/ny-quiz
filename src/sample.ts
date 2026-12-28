// Примерные игроки и ответы — только для режима «Прогон», чтобы видеть разбор и таблицу.
export const players = [
  { name: 'Мама', avatar: '🦊' }, { name: 'Папа', avatar: '🐻' }, { name: 'Аня', avatar: '🐱' },
  { name: 'Дед', avatar: '🦉' }, { name: 'Бабуля', avatar: '🐝' }, { name: 'Костя', avatar: '🐸' },
];

const gain = (i: number, b: number) => ((i * 3 + b * 5) % 7) + (i < 3 ? 1 : 0) + (i === 0 ? 1 : 0);

export function standings(blockIndex: number) {
  const score = (i: number, upTo: number) => {
    let sum = 0;
    for (let b = 0; b <= upTo; b++) sum += gain(i, b);
    return sum;
  };
  const ranked = (upTo: number) =>
    players.map((_, i) => i).sort((a, b) => score(b, upTo) - score(a, upTo));
  const now = ranked(blockIndex);
  const before = blockIndex > 0 ? ranked(blockIndex - 1) : players.map((_, i) => i);
  return now.map((id, place) => ({
    ...players[id], id, place, prev: before.indexOf(id),
    total: score(id, blockIndex), gained: gain(id, blockIndex),
  }));
}

export const choiceVotes = (n: number, correct?: number) =>
  Array.from({ length: n }, (_, i) => players.filter((_, p) => (p % 3 === 0 ? i === (p + 1) % n : i === (correct ?? p % n))).length);

export const numberGuesses = (answer: number) =>
  [1, 0.5, 1.15, 1.7, 0.8, 1.35].map((k, i) => ({ ...players[i], value: Math.max(1, Math.round(answer * k)) }));
