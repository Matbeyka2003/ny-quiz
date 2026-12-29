import type { Row } from './scoring';
import type { Player } from './protocol';

/** Всё «живое», что показывает слайд. В игре приходит из комнаты, в прогоне и редакторе — примерное. */
export interface LiveData {
  /** без интернета: нет QR, счётчика и ответов игроков */
  offline?: boolean;
  code: string;
  joinUrl: string;
  players: (Player & { id: string })[];
  answered: number;
  /** ответили все, у кого есть телефон */
  allAnswered?: boolean;
  /** undefined — таймер слайд ведёт сам (прогон) */
  secondsLeft?: number;
  timerTotal?: number;
  votes: number[];
  guesses: { id: string; name: string; avatar: string; value: number }[];
  texts: { id: string; name: string; avatar: string; value: string }[];
  board: Row[];
  /** кто получил баллы за вопрос на разборе; нет поля — строку не показываем */
  awards?: (Player & { id: string; points: number })[];
}
