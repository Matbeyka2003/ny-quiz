// Что лежит в rooms/{код}. Права на чтение и запись — в database.rules.json.
import type { ThemeName } from './types';

export type AnswerValue = number | string;
export interface Player { name: string; avatar: string; joinedAt?: number }

export interface PublicQuestion {
  id: string;
  kind: 'choice' | 'number' | 'fun';
  text: string;
  options?: string[];
  unit?: string;
  number: number;
  total: number;
  open: boolean;
  endsAt: number;
}

/** state — видят все участники комнаты */
export interface RoomState {
  kind: 'lobby' | 'slide' | 'question' | 'answers' | 'reveal' | 'leaderboard' | 'final';
  theme: ThemeName;
  question?: PublicQuestion;
}

/** key/{id вопроса} — появляется только после разбора */
export interface KeyEntry { n: number; text: string; correct: string }

/** results/{uid} — каждый читает только своё */
export interface PlayerResult {
  total: number;
  place: number;
  answers?: Record<string, { value: string; points: number }>;
}

/** hostview — только для пульта, вошедшего по PIN */
export interface HostView {
  index: number;
  count: number;
  label: string;
  next: string;
  correct?: string;
  /** следующий вопрос целиком — чтобы ведущий прочитал его заранее */
  upcoming?: { n: number; text: string; options?: string[]; correct?: number; answer?: string };
  question?: { id: string; started: boolean; allIn: boolean; open: boolean; endsAt: number; locked: boolean };
  players?: (Player & { id: string; answered: boolean; total: number; answers?: Record<string, AnswerValue> })[];
  /** уже заданные вопросы — для ручного ввода ответов */
  asked?: { id: string; n: number; text: string; kind: PublicQuestion['kind']; options?: string[] }[];
  /** ведущий начал новую игру — пульту пора перейти в эту комнату */
  moved?: string;
}

/** report — итог игры для архива и CSV, читает только ноутбук ведущего */
export interface Report {
  players?: { place: number; name: string; avatar: string; total: number; adjust: number }[];
  answers?: { n: number; question: string; correct: string; name: string; answer: string; points: number }[];
}

export type NavCommand = 'next' | 'prev' | 'open' | 'close' | 'time' | 'reveal' | 'board' | 'finish';
export type ManualCommand = 'answer' | 'addPlayer' | 'removePlayer' | 'adjust' | 'newGame';
export type CommandType = NavCommand | ManualCommand;
export interface Command {
  type: CommandType;
  from: number;
  value?: AnswerValue;
  uid?: string;
  qid?: string;
  at: number;
}
