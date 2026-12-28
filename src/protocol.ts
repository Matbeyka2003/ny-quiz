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
  kind: 'lobby' | 'slide' | 'question' | 'reveal' | 'leaderboard' | 'final';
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
  question?: { open: boolean; endsAt: number; locked: boolean };
  players?: (Player & { answered: boolean; total: number })[];
}

export type CommandType = 'next' | 'prev' | 'open' | 'close' | 'time' | 'reveal' | 'board';
export interface Command { type: CommandType; from: number; value?: number; at: number }
