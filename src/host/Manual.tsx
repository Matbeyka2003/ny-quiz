import { useState } from 'preact/hooks';
import type { AnswerValue, CommandType, HostView } from '../protocol';
import { num } from '../scoring';

type Send = (type: CommandType, value?: AnswerValue | null, extra?: { uid?: string; qid?: string }) => void;

/** Список игроков: по нажатию — ручной ввод ответа и правка баллов. */
export function Manual({ view, send }: { view: HostView; send: Send }) {
  const [selected, setSelected] = useState('');
  const [qid, setQid] = useState('');
  const [draft, setDraft] = useState('');
  const [name, setName] = useState('');
  const asked = view.asked ?? [];
  const current = asked.find((q) => q.id === (qid || view.question?.id)) ?? asked[asked.length - 1];

  return (
    <>
      <ul class="roster">
        {(view.players ?? []).map((p) => {
          const given = current && p.answers?.[current.id];
          return (
            <li key={p.id}>
              <button class="line" onClick={() => { setSelected(selected === p.id ? '' : p.id); setDraft(''); }}>
                <span>{p.avatar} {p.name}</span><span>{view.question && (p.answered ? '✓' : '…')} <b>{num(p.total)}</b></span>
              </button>
              {selected === p.id && (
                <div class="edit">
                  {current ? (
                    <>
                      <select value={current.id} onChange={(e) => { setQid(e.currentTarget.value); setDraft(''); }}>
                        {asked.map((q) => <option key={q.id} value={q.id}>{q.n}. {q.text}</option>)}
                      </select>
                      <p class="meta">Сейчас: {given == null ? 'нет ответа' : current.options ? current.options[Number(given)] || 'ABCD'[Number(given)] : given}</p>
                      {current.options ? current.options.map((o, i) => (
                        <button key={i} class={Number(given) === i && given != null ? 'primary' : ''}
                          onClick={() => send('answer', i, { uid: p.id, qid: current.id })}>{'ABCD'[i]}. {o || 'фото'}</button>
                      )) : (
                        <form class="row2" onSubmit={(e) => {
                          e.preventDefault();
                          const text = draft.trim();
                          const n = Number(text.replace(',', '.'));
                          if (!text || (current.kind === 'number' && !Number.isFinite(n))) return;
                          send('answer', current.kind === 'number' ? n : text.slice(0, 80), { uid: p.id, qid: current.id });
                          setDraft('');
                        }}>
                          <input inputMode={current.kind === 'number' ? 'decimal' : 'text'} value={draft} placeholder="Ответ"
                            onInput={(e) => setDraft(e.currentTarget.value)} />
                          <button>Записать</button>
                        </form>
                      )}
                    </>
                  ) : <p class="meta">Заданных вопросов пока нет</p>}
                  <div class="row2">
                    <button onClick={() => send('adjust', -1, { uid: p.id })}>−1 балл</button>
                    <button onClick={() => send('adjust', 1, { uid: p.id })}>+1 балл</button>
                  </div>
                  <button class="ghost" onClick={() => { if (confirm(`Убрать игрока «${p.name}»?`)) send('removePlayer', null, { uid: p.id }); }}>
                    Убрать игрока
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <form class="row2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { send('addPlayer', name.trim()); setName(''); } }}>
        <input maxLength={16} placeholder="Игрок без телефона" value={name} onInput={(e) => setName(e.currentTarget.value)} />
        <button>Добавить</button>
      </form>
      <button class="ghost" onClick={() => {
        const run = prompt('Новая игра: номер показа (1 или 2). Гостям нужно будет заново отсканировать QR.', '2');
        if (run === '1' || run === '2') send('newGame', Number(run));
      }}>Новая игра</button>
    </>
  );
}
