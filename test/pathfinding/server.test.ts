import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createLabServer, resolvePort } from '../../src/pathfinding/server.ts';

describe('createLabServer', () => {
  let dir: string;
  let server: Server;
  let base: string;

  before(async () => {
    dir = await mkdtemp(join(tmpdir(), 'lab-web-'));
    await writeFile(join(dir, 'index.html'), '<h1>lab</h1>');
    await writeFile(join(dir, 'app.js'), 'export {};');
    await writeFile(join(dir, 'styles.css'), 'body{}');
    await writeFile(join(dir, 'notes.txt'), 'secret');
    server = createLabServer({ webDir: dir });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  });

  const raw = async (path: string, method = 'GET'): Promise<Response> => {
    const { request } = await import('node:http');
    return new Promise((resolve, reject) => {
      const req = request(base + path, { method }, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () =>
          resolve(
            new Response(method === 'HEAD' ? null : Buffer.concat(chunks), {
              status: res.statusCode,
              headers: res.headers as Record<string, string>,
            }),
          ),
        );
      });
      req.on('error', reject);
      req.end();
    });
  };

  it('does not listen on creation', () => {
    assert.equal(createLabServer().listening, false);
  });

  it('serves the index page at /', async () => {
    const res = await fetch(`${base}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /^text\/html/);
    assert.equal(await res.text(), '<h1>lab</h1>');
  });

  it('serves html, css and js files from web/', async () => {
    const js = await fetch(`${base}/web/app.js`);
    assert.equal(js.headers.get('content-type'), 'text/javascript; charset=utf-8');
    assert.equal(await js.text(), 'export {};');
    const css = await fetch(`${base}/web/styles.css?v=1`);
    assert.equal(css.headers.get('content-type'), 'text/css; charset=utf-8');
    assert.equal((await fetch(`${base}/web/index.html`)).status, 200);
  });

  it('serves type-stripped TypeScript modules as JavaScript', async () => {
    const res = await fetch(`${base}/src/pathfinding/grid.ts`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'text/javascript; charset=utf-8');
    const body = await res.text();
    assert.match(body, /export function createGrid/);
    assert.doesNotMatch(body, /interface |: Grid/);
  });

  it('answers HEAD without a body', async () => {
    const res = await raw('/web/app.js', 'HEAD');
    assert.equal(res.status, 200);
    assert.equal(await res.text(), '');
    assert.equal((await raw('/nope', 'HEAD')).status, 404);
  });

  it('returns 404 for everything else', async () => {
    const paths = [
      '/src/pathfinding/server.ts',
      '/src/pathfinding/missing.ts',
      '/src/pathfinding/grid.js',
      '/src/text/slug.ts',
      '/web/notes.txt',
      '/web/missing.js',
      '/web/',
      '/web/../package.json',
      '/web/%2e%2e/package.json',
      '/web/..%2fpackage.json',
      '/src/pathfinding/../text/slug.ts',
      '/src/pathfinding/%2e%2e/text/slug.ts',
      '/web/..\\package.json',
      '/web/app%2ejs',
      '/package.json',
      '/index.html',
    ];
    for (const path of paths) {
      assert.equal((await raw(path)).status, 404, path);
    }
  });

  it('returns 405 for methods other than GET and HEAD', async () => {
    for (const method of ['POST', 'PUT', 'DELETE']) {
      const res = await raw('/', method);
      assert.equal(res.status, 405, method);
      assert.equal(res.headers.get('allow'), 'GET, HEAD');
    }
  });

  it('treats a missing request URL as not found', async () => {
    const handler = server.listeners('request')[0] as (
      req: unknown,
      res: unknown,
    ) => void;
    let status = 0;
    await new Promise<void>((resolve) => {
      handler(
        { method: 'GET' },
        {
          writeHead(code: number) {
            status = code;
          },
          end() {
            resolve();
          },
        },
      );
    });
    assert.equal(status, 404);
  });

  it('defaults to port 4173 unless PORT is set', () => {
    assert.equal(resolvePort(undefined), 4173);
    assert.equal(resolvePort('8080'), 8080);
  });

  it('starts on PORT and logs the URL when run directly', async () => {
    const child = spawn(
      process.execPath,
      [new URL('../../src/pathfinding/server.ts', import.meta.url).pathname],
      { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'] },
    );
    const line = await new Promise<string>((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', () => reject(new Error('server exited early')));
      child.stdout.setEncoding('utf8');
      child.stdout.once('data', resolve);
    });
    child.removeAllListeners('exit');
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill();
    await exited;
    assert.match(line, /^Pathfinding Lab: http:\/\/localhost:\d+\/\n$/);
  });
});
