import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getDatabase, onValue, ref } from 'firebase/database';

// Конфиг веб-приложения не секрет: доступ ограничивают database.rules.json.
const config = {
  apiKey: 'AIzaSyAivTIsryBRZqs8kTeTYXL18UCdk2fe3nU',
  authDomain: 'ny-quiz-24036.firebaseapp.com',
  databaseURL: 'https://ny-quiz-24036-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'ny-quiz-24036',
  appId: '1:1022226331484:web:17ee8e7f65923676df7399',
};

/** Куда ведёт QR, когда экран запущен с ноутбука. */
export const PUBLIC_URL = 'https://matbeyka2003.github.io/ny-quiz/';

export const hashParams = () => new URLSearchParams(location.hash.split('?')[1]);

// ?as=2 в адресе — отдельный пользователь в той же вкладке браузера (для репетиции с несколькими игроками)
const alias = hashParams().get('as');
const app = initializeApp(config, alias ? `as-${alias}` : '[DEFAULT]');
export const db = getDatabase(app);
const auth = getAuth(app);

export async function signIn(): Promise<string> {
  await auth.authStateReady();
  return (auth.currentUser ?? (await signInAnonymously(auth)).user).uid;
}

export const watch = <T>(path: string, cb: (value: T | null) => void, onError?: (e: Error) => void) =>
  onValue(ref(db, path), (s) => cb(s.val() as T | null), onError);

let offset = 0;
watch<number>('.info/serverTimeOffset', (v) => (offset = v ?? 0));
export const serverNow = () => Date.now() + offset;
