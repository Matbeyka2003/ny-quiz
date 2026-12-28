import { render, type ComponentType } from 'preact';
import '@fontsource/unbounded/cyrillic-700.css';
import '@fontsource/unbounded/latin-700.css';
import '@fontsource/inter/cyrillic-500.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/cyrillic-700.css';
import '@fontsource/inter/latin-700.css';
import './styles.css';

// #/screen — игра на ТВ, #/rehearsal — прогон, #/host — пульт, #/play — гости, #/editor — только dev.
// Без маршрута: на ноутбуке открывается экран, на опубликованном сайте — вход для гостей.
const route = () => location.hash.slice(2).split('?')[0] || (import.meta.env.DEV ? 'screen' : 'play');

function page(name: string): Promise<ComponentType> {
  if (name === 'host') return import('./host/HostApp').then((m) => m.HostApp);
  if (name === 'screen') return import('./screen/GameApp').then((m) => m.GameApp);
  if (name === 'rehearsal') return import('./screen/ScreenApp').then((m) => m.ScreenApp as ComponentType);
  if (name === 'offline') return import('./screen/ScreenApp').then(({ ScreenApp }): ComponentType => () => <ScreenApp offline />);
  if (name === 'archive') return import('./extra/Archive').then((m) => m.Archive);
  if (name === 'print') return import('./extra/Print').then((m) => m.Print);
  // редактор есть только в dev: в сборку для GitHub Pages он не попадает
  if (import.meta.env.DEV && name === 'editor') return import('./editor/Editor').then((m) => m.Editor);
  return import('./play/PlayApp').then((m) => m.PlayApp);
}

const shown = route();
page(shown).then((Page) => render(<Page />, document.getElementById('app')!));
addEventListener('hashchange', () => { if (route() !== shown) location.reload(); });
