import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import type { AddressInfo } from 'node:net';

const webRoot = new URL('../../web/sudoku/', import.meta.url);
const moduleRoot = new URL('./', import.meta.url);
const modules: ReadonlySet<string> = new Set(['board', 'solve', 'presets']);
const contentTypes: Readonly<Record<string, string>> = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
};

interface Resource {
  readonly file: URL;
  readonly type: string;
  readonly strip: boolean;
}

function resolveResource(path: string): Resource | null {
  if (path === '/') {
    return { file: new URL('index.html', webRoot), type: contentTypes['html'] as string, strip: false };
  }
  const web = /^\/web\/sudoku\/([A-Za-z0-9_-]+)\.(html|css|js)$/.exec(path);
  if (web) {
    return {
      file: new URL(`${web[1]}.${web[2]}`, webRoot),
      type: contentTypes[web[2] as string] as string,
      strip: false,
    };
  }
  const source = /^\/src\/sudoku\/([a-z]+)\.ts$/.exec(path);
  if (source && modules.has(source[1] as string)) {
    return {
      file: new URL(`${source[1]}.ts`, moduleRoot),
      type: contentTypes['js'] as string,
      strip: true,
    };
  }
  return null;
}

function reply(res: ServerResponse, status: number, type: string, body: string, head: boolean): void {
  res.writeHead(status, {
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(head ? undefined : body);
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const head = req.method === 'HEAD';
  if (req.method !== 'GET' && !head) {
    res.setHeader('Allow', 'GET, HEAD');
    reply(res, 405, 'text/plain; charset=utf-8', 'Method Not Allowed', false);
    return;
  }
  const path = (req.url ?? '').split(/[?#]/, 1)[0] as string;
  const resource = resolveResource(path);
  if (resource) {
    try {
      const text = await readFile(resource.file, 'utf8');
      reply(res, 200, resource.type, resource.strip ? stripTypeScriptTypes(text) : text, head);
      return;
    } catch {
      // A missing or unreadable file is reported as an ordinary 404 below.
    }
  }
  reply(res, 404, 'text/plain; charset=utf-8', 'Not Found', head);
}

export function createSudokuServer(): Server {
  return createServer((req, res) => {
    void handle(req, res);
  });
}

if (import.meta.main) {
  const server = createSudokuServer();
  server.listen(Number(process.env['PORT'] ?? 4174), () => {
    console.log(`Sudoku Lab: http://localhost:${(server.address() as AddressInfo).port}/`);
  });
  process.once('SIGTERM', () => {
    server.close();
  });
}
