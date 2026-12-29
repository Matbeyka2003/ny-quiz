// Игра без интернета: слайды из локального квиза, ответы на бумажных бланках, баллы вносятся руками.
import { useEffect, useState } from 'preact/hooks';
import type { Screen } from '../deck';
import { quiz } from '../content';
import type { LiveData } from '../live';
import { num, standings } from '../scoring';

interface Person { id: string; name: string; avatar: string; carried: number; points: Record<string, number> }
const KEY = 'quiz.offline';

export const lastGame = (): { index: number; board: { name: string; avatar: string; total: number }[] } | null =>
  JSON.parse(localStorage.getItem('quiz.last') ?? 'null');

export function useScores() {
  const [people, setPeople] = useState<Person[]>(() => JSON.parse(localStorage.getItem(KEY) ?? '[]'));
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(people)), [people]);
  return [people, setPeople] as const;
}

export function offlineLive(screen: Screen, people: Person[]): LiveData {
  const at = 'block' in screen ? quiz.blocks.findIndex((b) => b.id === screen.block.id) : quiz.blocks.length - 1;
  const scored = quiz.blocks.slice(0, at + 1).map((b) => ({
    id: b.id, points: Object.fromEntries(people.map((p) => [p.id, p.points[b.id] ?? 0])),
  }));
  const players = people.map((p, i) => ({ id: p.id, name: p.name, avatar: p.avatar, joinedAt: i }));
  return {
    code: '', joinUrl: '', offline: true, players, answered: 0, votes: [], guesses: [], texts: [],
    board: standings(
      Object.fromEntries(players.map((p) => [p.id, p])), scored, [quiz.blocks[at]?.id],
      Object.fromEntries(people.map((p) => [p.id, p.carried])),
    ),
  };
}

export function ScoreTable({ people, setPeople, close }: {
  people: Person[]; setPeople: (p: Person[]) => void; close: () => void;
}) {
  const [name, setName] = useState('');
  const patch = (id: string, fn: (p: Person) => Person) => setPeople(people.map((p) => (p.id === id ? fn(p) : p)));
  const last = lastGame();
  return (
    <div class="scores">
      <h2>Баллы вручную <button onClick={close}>Закрыть (S)</button></h2>
      <table>
        <thead>
          <tr><th>Игрок</th><th>Было</th>{quiz.blocks.map((b) => <th key={b.id} title={b.title}>{b.title.slice(0, 8)}</th>)}<th>Всего</th><th /></tr>
        </thead>
        <tbody>
          {people.map((p) => (
            <tr key={p.id}>
              <td>{p.avatar} {p.name}</td>
              <td><input type="number" step="0.5" value={p.carried} onInput={(e) => { const v = Number(e.currentTarget.value); patch(p.id, (x) => ({ ...x, carried: v })); }} /></td>
              {quiz.blocks.map((b) => (
                <td key={b.id}>
                  <input type="number" step="0.5" value={p.points[b.id] ?? ''} onInput={(e) => {
                    const v = Number(e.currentTarget.value);
                    patch(p.id, (x) => ({ ...x, points: { ...x.points, [b.id]: v } }));
                  }} />
                </td>
              ))}
              <td><b>{num(p.carried + Object.values(p.points).reduce((a, b) => a + b, 0))}</b></td>
              <td><button onClick={() => { if (confirm(`Убрать «${p.name}»?`)) setPeople(people.filter((x) => x.id !== p.id)); }}>✕</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setPeople([...people, { id: `o${Date.now()}`, name: name.trim(), avatar: '🎈', carried: 0, points: {} }]);
        setName('');
      }}>
        <input placeholder="Имя игрока" value={name} onInput={(e) => setName(e.currentTarget.value)} />
        <button>Добавить</button>
        {!!last?.board.length && (
          <button type="button" onClick={() => {
            if (people.length && !confirm('Заменить таблицу очками из последней игры?')) return;
            setPeople(last.board.map((r, i) => ({ id: `o${i}`, name: r.name, avatar: r.avatar, carried: r.total, points: {} })));
          }}>Взять очки из последней игры</button>
        )}
      </form>
    </div>
  );
}
