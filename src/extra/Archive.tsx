import { useEffect, useState } from 'preact/hooks';
import { get, ref } from 'firebase/database';
import { download, toCsv } from '../csv';
import { db, signIn } from '../firebase';
import type { Report } from '../protocol';
import { num } from '../scoring';
import { readArchive, type ArchiveEntry } from '../screen/engine';
import './extra.css';

const day = (ms: number) => new Date(ms).toLocaleDateString('sv-SE'); // ISO 8601 для файлов

/** Прошлые игры этого ноутбука: читать комнату может только браузер, который её создал. */
function Game({ entry }: { entry: ArchiveEntry }) {
  const [report, setReport] = useState<Report | null>();
  const [error, setError] = useState('');
  async function open() {
    try {
      await signIn();
      setReport((await get(ref(db, `rooms/${entry.code}/report`))).val() ?? {});
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const base = `quiz-${day(entry.createdAt)}-${entry.code}`;
  return (
    <section>
      <h2>{new Date(entry.createdAt).toLocaleString('ru-RU')} · комната {entry.code} · показ {entry.run}</h2>
      {!report && <button onClick={open}>Открыть</button>}
      {error && <p>{error}</p>}
      {report && !report.players && <p>В этой игре никто не участвовал.</p>}
      {report?.players && (
        <>
          <button onClick={() => download(`${base}-results.csv`, toCsv(
            ['place', 'player', 'total', 'manual_adjustment'],
            report.players!.map((p) => [p.place, p.name, p.total, p.adjust]),
          ))}>CSV: результаты</button>{' '}
          <button onClick={() => download(`${base}-answers.csv`, toCsv(
            ['question_no', 'question', 'correct', 'player', 'answer', 'points'],
            (report.answers ?? []).map((a) => [a.n, a.question, a.correct, a.name, a.answer, a.points]),
          ))}>CSV: все ответы</button>
          <table>
            <tbody>
              {report.players.map((p, i) => <tr key={i}><td>{p.place}</td><td>{p.avatar} {p.name}</td><td>{num(p.total)}</td></tr>)}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

export function Archive() {
  const list = readArchive();
  // первая игра открыта сразу: чаще всего нужна именно она
  useEffect(() => { document.title = 'Архив игр'; }, []);
  return (
    <div class="page">
      <p><a href="#/screen">← К игре</a></p>
      <h1>Архив игр</h1>
      {!list.length && <p>Игр пока не было.</p>}
      {list.map((entry) => <Game key={`${entry.code}-${entry.createdAt}`} entry={entry} />)}
    </div>
  );
}
