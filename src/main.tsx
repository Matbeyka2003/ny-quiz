import { render } from 'preact';
import '@fontsource/unbounded/cyrillic-700.css';
import '@fontsource/unbounded/latin-700.css';
import '@fontsource/inter/cyrillic-500.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/cyrillic-700.css';
import '@fontsource/inter/latin-700.css';
import './styles.css';
import { ScreenApp } from './screen/ScreenApp';

const app = document.getElementById('app')!;

// Редактор есть только в dev: в сборку для GitHub Pages он не попадает.
if (import.meta.env.DEV && location.hash.startsWith('#/editor')) {
  import('./editor/Editor').then(({ Editor }) => render(<Editor />, app));
} else {
  render(<ScreenApp />, app);
}
addEventListener('hashchange', () => {
  if (location.hash.startsWith('#/editor') !== !!app.querySelector('.editor')) location.reload();
});
