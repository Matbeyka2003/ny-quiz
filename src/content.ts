import type { Quiz } from './types';

// content/private/ — настоящий квиз и фото, в git не попадает.
// Если её нет (например, сборка на GitHub), берётся content/demo/.
const quizzes = import.meta.glob<Quiz>('../content/{private,demo}/quiz.json', { eager: true, import: 'default' });
const files = import.meta.glob<string>('../content/{private,demo}/images/**/*.{svg,jpg,jpeg,png,webp}', {
  eager: true, query: '?url', import: 'default',
});

const root = quizzes['../content/private/quiz.json'] ? '../content/private' : '../content/demo';

export const quiz = quizzes[`${root}/quiz.json`];

export const imageUrl = (path: string): string => files[`${root}/images/${path}`] ?? '';
