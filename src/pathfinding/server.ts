import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';

export interface LabServerOptions {
  readonly webDir?: string;
}

const DEFAULT_PORT = 4173;
const SRC_DIR = new URL('.', import.meta.url).pathname;
const DEFAULT_WEB_DIR = new URL('../../web/', import.meta.url).pathname;

const WEB_FILE = /^\/web\/([A-Za-z0-9_-]+\.(?:html|css|js))$/;
const SOURCE_FILE = /^\/src\/pathfinding\/([A-Za-z0-9_-]+\.ts)$/;

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
};

function send(
  res: ServerResponse,
  status: number,
  type: string,
  body: string,
  head: boolean,
): void {
  res.writeHead(status, {
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(head ? undefined : body);
}

async function load(
  pathname: string,
  webDir: string,
): Promise<{ type: string; body: string } | null> {
  let file: string;
  let type: string;
  let transform = false;
  const web = WEB_FILE.exec(pathname);
  const source = SOURCE_FILE.exec(pathname);
  if (pathname === '/') {
    file = join(webDir, 'index.html');
    type = CONTENT_TYPES.html!;
  } else if (web) {
    const name = web[1]!;
    file = join(webDir, name);
    type = CONTENT_TYPES[name.slice(name.lastIndexOf('.') + 1)]!;
  } else if (source && source[1] !== 'server.ts') {
    file = join(SRC_DIR, source[1]!);
    type = CONTENT_TYPES.js!;
    transform = true;
  } else {
    return null;
  }
  try {
    const text = await readFile(file, 'utf8');
    return { type, body: transform ? stripTypeScriptTypes(text) : text };
  } catch {
    return null;
  }
}

export function createLabServer(options: LabServerOptions = {}): Server {
  const webDir = options.webDir ?? DEFAULT_WEB_DIR;
  return createServer((req, res) => {
    const head = req.method === 'HEAD';
    if (req.method !== 'GET' && !head) {
      res.setHeader('Allow', 'GET, HEAD');
      send(res, 405, 'text/plain; charset=utf-8', 'Method Not Allowed', false);
      return;
    }
    const pathname = (req.url ?? '').split(/[?#]/, 1)[0]!;
    load(pathname, webDir).then((found) => {
      if (found) {
        send(res, 200, found.type, found.body, head);
      } else {
        send(res, 404, 'text/plain; charset=utf-8', 'Not Found', head);
      }
    });
  });
}

export function resolvePort(value: string | undefined): number {
  return value === undefined ? DEFAULT_PORT : Number(value);
}

if (import.meta.main) {
  const port = resolvePort(process.env.PORT);
  const server = createLabServer().listen(port, () => {
    console.log(`Pathfinding Lab: http://localhost:${(server.address() as AddressInfo).port}/`);
  });
  process.once('SIGTERM', () => server.close());
}
