import type { Block, IntroSlide, InfoSlide, QuestionSlide, Quiz, ThemeName } from './types';

export type Screen =
  | { kind: 'lobby'; theme: ThemeName }
  | { kind: 'slide'; theme: ThemeName; block: Block; slide: IntroSlide | InfoSlide }
  | { kind: 'question'; theme: ThemeName; block: Block; slide: QuestionSlide; number: number; total: number }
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
    const questions: QuestionSlide[] = [];
    for (const slide of block.slides.filter(inRun)) {
      if (slide.type === 'question') {
        questions.push(slide);
        deck.push({ kind: 'question', theme, block, slide, number: ++number, total });
      } else {
        deck.push({ kind: 'slide', theme, block, slide });
      }
    }
    if (block.autoReveal === false || !questions.length) return;
    questions.forEach((slide, i) =>
      deck.push({ kind: 'reveal', theme, block, slide, index: i + 1, count: questions.length }));
    deck.push({ kind: 'leaderboard', theme, block, blockIndex });
  });

  deck.push({ kind: 'final', theme: 'newyear' });
  return deck;
}
