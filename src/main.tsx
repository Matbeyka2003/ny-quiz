import { render } from 'preact';
import '@fontsource/unbounded/cyrillic-700.css';
import '@fontsource/unbounded/latin-700.css';
import '@fontsource/inter/cyrillic-500.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/cyrillic-700.css';
import '@fontsource/inter/latin-700.css';
import './styles.css';
import { ScreenApp } from './screen/ScreenApp';

render(<ScreenApp />, document.getElementById('app')!);
