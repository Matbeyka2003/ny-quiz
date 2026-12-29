import { useState } from 'preact/hooks';
import { imageUrl, quiz } from '../content';
import { buildDeck } from '../deck';
import type { Screen } from '../deck';
import './extra.css';

/** Бланк для ответов на бумаге: номера и короткие тексты, без правильных ответов. */
export function Print() {
  const [run, setRun] = useState(1);
  const questions = buildDeck(quiz, run).filter((s): s is Extract<Screen, { kind: 'question' }> => s.kind === 'question');
  return (
    <div class="page paper">
      <p class="noprint">
        <a href="#/screen">← К игре</a>{' '}
        <button onClick={() => print()}>Печать</button>{' '}
        <select value={run} onChange={(e) => setRun(Number(e.currentTarget.value))}>
          <option value={1}>первый показ</option><option value={2}>второй показ</option>
        </select>
      </p>
      <h1>{quiz.title}</h1>
      <p>Имя: ______________________</p>
      {questions.map(({ slide, number, block }, i) => (
        <div key={slide.id}>
          {block !== questions[i - 1]?.block && <h2>{block.title}</h2>}
          <div class="q">
            <p><b>{number}.</b> {slide.short || slide.text}</p>
            {slide.options
              ? <p class="opts">{slide.options.map((o, j) => <span key={j}>☐ {'ABCD'[j]}. {typeof o === 'string' ? o : (
                  <>{o.image && <img src={imageUrl(o.image)} alt="" />} {o.text}</>
                )}</span>)}</p>
              : <p class="line">Ответ: ______________________</p>}
          </div>
        </div>
      ))}
    </div>
  );
}
