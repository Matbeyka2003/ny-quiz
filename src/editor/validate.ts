import type { Quiz } from '../types';

export interface Problem { block: number; slide: number; text: string }

export function validate(quiz: Quiz, images: Set<string>): Problem[] {
  const out: Problem[] = [];
  const ids = new Set<string>();
  quiz.blocks.forEach((b, block) => b.slides.forEach((s, slide) => {
    const add = (text: string) => out.push({ block, slide, text });
    const paths = [...(s.images ?? [])];
    if (s.type === 'question') {
      if (!s.text.trim()) add('нет текста вопроса');
      if (ids.has(s.id)) add('повторяется id вопроса');
      ids.add(s.id);
      const options = (s.options ?? []).map((o) => (typeof o === 'string' ? { text: o } : o));
      if (s.kind === 'choice') {
        if (options.length < 2) add('нужно минимум 2 варианта');
        if (s.correct == null || !options[s.correct]) add('не отмечен правильный вариант');
      }
      if (options.some((o) => !o.text.trim() && !('image' in o && o.image))) add('есть пустой вариант (нужен текст или фото)');
      if (s.kind === 'number' && !Number.isFinite(s.answer)) add('нет правильного числа');
      paths.push(...options.flatMap((o) => ('image' in o && o.image ? [o.image] : [])), ...(s.reveal?.images ?? []));
    }
    for (const p of paths) if (!images.has(p)) add(`нет картинки ${p}`);
  }));
  return out;
}
