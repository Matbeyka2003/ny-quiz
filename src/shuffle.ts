// Порядок вариантов для одной игры: зависит только от зерна комнаты и id вопроса,
// поэтому переживает перезагрузку экрана.
import type { Quiz } from './types';

function random(seed: string) {
  let a = 2166136261;
  for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Копия квиза с перемешанными вариантами; correct переезжает вместе с правильным вариантом. */
export function shuffleOptions(quiz: Quiz, seed: string): Quiz {
  return {
    ...quiz,
    blocks: quiz.blocks.map((block) => ({
      ...block,
      slides: block.slides.map((s) => {
        if (s.type !== 'question' || !s.options) return s;
        const next = random(`${seed}:${s.id}`);
        const order = s.options.map((_, i) => i);
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(next() * (i + 1));
          [order[i], order[j]] = [order[j], order[i]];
        }
        return { ...s, options: order.map((i) => s.options![i]), ...(s.correct != null && { correct: order.indexOf(s.correct) }) };
      }),
    })),
  };
}
