import type { Block, IntroSlide, InfoSlide, QuestionSlide, Quiz, Slide, ThemeName } from './types';

export type Screen =
  | { kind: 'lobby'; theme: ThemeName }
  | { kind: 'slide'; theme: ThemeName; block: Block; slide: IntroSlide | InfoSlide }
  | { kind: 'question'; theme: ThemeName; block: Block; slide: QuestionSlide; number: number; total: number }
  | { kind: 'answers'; theme: ThemeName; block: Block; count: number }
  | { kind: 'reveal'; theme: ThemeName; block: Block; slide: QuestionSlide; index: number; count: number }
  | { kind: 'leaderboard'; theme: ThemeName; block: Block; blockIndex: number }
  | { kind: 'final'; theme: ThemeName };

/** Разворачивает блоки в плоский список экранов; разбор и таблица добавляются автоматически. */
export function buildDeck(quiz: Quiz, run = 1): Screen[] {
  const inRun = (s: { runs?: number[] }) => !s.runs?.length || s.runs.includes(run);
  const total = quiz.blocks.flatMap((b) => b.slides).filter((s) => s.type === 'question' && inRun(s)).length;
  const deck: Screen[] = [{ kind: 'lobby', theme: 'newyear' }];
  let number = 0;

  quiz.blocks.forEach((block, blockIndex) => {
    const { theme } = block;
    const slides = block.slides.filter(inRun);
    const questions = slides.filter((s): s is QuestionSlide => s.type === 'question');
    const reveals = block.autoReveal !== false && questions.length > 0;
    // без разбора слайду «только с ответами» некуда переехать — остаётся на месте
    const later = (s: Slide) => reveals && s.type === 'info' && !!s.onReveal;
    for (const slide of slides) {
      if (slide.type === 'question') deck.push({ kind: 'question', theme, block, slide, number: ++number, total });
      else if (!later(slide)) deck.push({ kind: 'slide', theme, block, slide });
    }
    if (!reveals) return;
    deck.push({ kind: 'answers', theme, block, count: questions.length });
    let index = 0;
    for (const slide of slides) {
      if (slide.type === 'question') deck.push({ kind: 'reveal', theme, block, slide, index: ++index, count: questions.length });
      else if (later(slide)) deck.push({ kind: 'slide', theme, block, slide });
    }
    deck.push({ kind: 'leaderboard', theme, block, blockIndex });
  });

  deck.push({ kind: 'final', theme: 'newyear' });
  return deck;
}
