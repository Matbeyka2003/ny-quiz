// Dev-only API редактора: читает и пишет content/private/. В сборку не попадает.
import { mkdir, readdir, readFile, rename, stat, writeFile, copyFile, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';

const MAX_BODY = 15 * 1024 * 1024;
const KEEP_BACKUPS = 40;

async function body(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('Файл слишком большой');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

const send = (res: ServerResponse, status: number, data: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
};

const safe = (s: string) => s.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

export function editorPlugin(): Plugin {
  let root = '';
  const priv = () => path.join(root, 'content/private');
  const quizFile = () => path.join(priv(), 'quiz.json');
  const version = async () => (existsSync(quizFile()) ? String((await stat(quizFile())).mtimeMs) : '0');

  async function images() {
    const dir = path.join(priv(), 'images');
    if (!existsSync(dir)) return [];
    const all = await readdir(dir, { recursive: true, withFileTypes: true });
    return all.filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)));
  }

  return {
    name: 'quiz-editor',
    apply: 'serve',
    configResolved(c) { root = c.root; },
    // правки контента не должны перезагружать страницу редактора
    hotUpdate({ file }) {
      if (file.startsWith(priv())) return [];
    },
    configureServer(server) {
      server.middlewares.use('/__editor', async (req, res) => {
        try {
          // свой заголовок не даёт чужим сайтам слать запросы на localhost без preflight
          if (req.headers['x-quiz-editor'] !== '1') return send(res, 403, { error: 'forbidden' });
          const url = new URL(req.url ?? '/', 'http://localhost');

          if (url.pathname === '/quiz' && req.method === 'GET') {
            const file = existsSync(quizFile()) ? quizFile() : path.join(root, 'content/demo/quiz.json');
            return send(res, 200, {
              quiz: JSON.parse(await readFile(file, 'utf8')), version: await version(), images: await images(),
            });
          }

          if (url.pathname === '/quiz' && req.method === 'PUT') {
            const { quiz, version: base } = JSON.parse((await body(req)).toString('utf8'));
            if (!Array.isArray(quiz?.blocks)) return send(res, 400, { error: 'Нет списка блоков' });
            if (base !== (await version())) {
              return send(res, 409, { error: 'quiz.json изменился вне редактора — обновите страницу' });
            }
            const backups = path.join(priv(), 'backups');
            await mkdir(backups, { recursive: true });
            if (existsSync(quizFile())) {
              await copyFile(quizFile(), path.join(backups, `quiz-${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
              const old = (await readdir(backups)).sort().slice(0, -KEEP_BACKUPS);
              await Promise.all(old.map((f) => unlink(path.join(backups, f))));
            }
            await writeFile(`${quizFile()}.tmp`, `${JSON.stringify(quiz, null, 2)}\n`);
            await rename(`${quizFile()}.tmp`, quizFile());
            return send(res, 200, { version: await version() });
          }

          if (url.pathname === '/image' && req.method === 'POST') {
            const block = safe(url.searchParams.get('block') ?? '') || 'misc';
            const ext = req.headers['content-type'] === 'image/webp' ? 'webp' : 'jpg';
            const name = `${safe(url.searchParams.get('name') ?? '') || 'photo'}-${Date.now().toString(36)}.${ext}`;
            const data = await body(req);
            await mkdir(path.join(priv(), 'images', block), { recursive: true });
            await writeFile(path.join(priv(), 'images', block, name), data);
            return send(res, 200, { path: `${block}/${name}` });
          }

          send(res, 404, { error: 'not found' });
        } catch (e) {
          send(res, 500, { error: (e as Error).message });
        }
      });
    },
  };
}
