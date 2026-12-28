import type { Quiz } from '../types';

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/__editor${path}`, {
    ...init, headers: { 'x-quiz-editor': '1', ...init.headers },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? res.statusText);
  return data;
}

export const load = () => call<{ quiz: Quiz; version: string; images: string[] }>('/quiz');

export const save = (quiz: Quiz, version: string) =>
  call<{ version: string }>('/quiz', { method: 'PUT', body: JSON.stringify({ quiz, version }) });

/** Ужимает фото (длинная сторона ≤ 2000 px, ~80%) и кладёт в content/private/images/<блок>/. EXIF не сохраняется. */
export async function uploadImage(file: File, block: string): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`Не получилось открыть «${file.name}». HEIC сначала экспортируйте в JPEG.`);
  });
  const k = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const encode = (type: string) => new Promise<Blob>((ok) => canvas.toBlob((b) => ok(b!), type, 0.8));
  let blob = await encode('image/webp');
  if (blob.type !== 'image/webp') {
    // браузер не умеет писать WebP: JPEG без прозрачности, поэтому подкладываем белый
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    blob = await encode('image/jpeg');
  }
  const name = encodeURIComponent(file.name.replace(/\.[^.]+$/, ''));
  const res = await call<{ path: string }>(`/image?block=${encodeURIComponent(block)}&name=${name}`, {
    method: 'POST', body: blob, headers: { 'content-type': blob.type },
  });
  return res.path;
}
