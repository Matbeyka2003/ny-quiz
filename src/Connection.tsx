import { useEffect, useRef, useState } from 'preact/hooks';
import { watch } from './firebase';

/** Плашка «связь потеряна / восстановлена». */
export function Connection() {
  const [state, setState] = useState<'ok' | 'lost' | 'back'>('ok');
  const was = useRef(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const off = watch<boolean>('.info/connected', (online) => {
      clearTimeout(timer);
      if (online) {
        setState((s) => (s === 'lost' ? 'back' : 'ok'));
        was.current = true;
        timer = setTimeout(() => setState('ok'), 2500);
      } else if (was.current) {
        setState('lost');
      } else {
        // при первом подключении даём несколько секунд, прежде чем пугать
        timer = setTimeout(() => setState('lost'), 4000);
      }
    });
    return () => { off(); clearTimeout(timer); };
  }, []);
  if (state === 'ok') return null;
  return <div class={`connection ${state}`}>{state === 'lost' ? 'Соединение потеряно…' : 'Соединение восстановлено'}</div>;
}
