export type ThemeName =
  | 'sunset' | 'ocean' | 'aurora' | 'sakura' | 'tropic' | 'night' | 'citrus' | 'newyear';

export type Layout =
  | 'text-only' | 'image-right' | 'image-left' | 'full-image' | 'grid-2' | 'grid-3' | 'grid-4';

export type Focus = 'center' | 'top' | 'bottom';

interface SlideBase {
  text?: string;
  images?: string[];
  layout?: Layout;
  focus?: Focus;
  /** размер заголовка (или вопроса) и остального текста, % от обычного */
  titleSize?: number;
  textSize?: number;
  /** факты ещё не подтверждены — в редакторе будет жёлтый бейдж */
  draft?: boolean;
  /** в каких показах участвует слайд; пусто — во всех */
  runs?: number[];
}

export interface IntroSlide extends SlideBase {
  type: 'intro';
  title: string;
  /** маленькая подпись в углу, например месяц */
  corner?: string;
}
export interface InfoSlide extends SlideBase {
  type: 'info';
  /** не показывать по ходу вопросов — только в разборе блока */
  onReveal?: boolean;
}

export type Option = string | { text: string; image?: string };

export interface Reveal { text: string; images?: string[] }

export interface QuestionSlide extends SlideBase {
  type: 'question';
  id: string;
  kind: 'choice' | 'number' | 'fun';
  text: string;
  /** короткий текст для телефонов */
  short?: string;
  options?: Option[];
  correct?: number;
  answer?: number;
  unit?: string;
  timerSec?: number;
  reveal?: Reveal;
}

export type Slide = IntroSlide | InfoSlide | QuestionSlide;

export interface Block {
  id: string;
  title: string;
  theme: ThemeName;
  autoReveal?: boolean;
  slides: Slide[];
}

export interface Quiz {
  title: string;
  defaults: { timerSec: number; numberTolerancePct: number };
  blocks: Block[];
}
