import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createSudokuServer } from '../../src/sudoku/server.ts';

async function withServer(run: (base: string, port: number) => Promise<void>): Promise<void> {
  const server: Server = createSudokuServer();
  assert.equal(server.listening, false);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`, port);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

const webFile = (name: string): Promise<string> =>
  readFile(new URL(`../../web/sudoku/${name}`, import.meta.url), 'utf8');

test('GET / and /web/sudoku files serve the static page', async () => {
  await withServer(async (base) => {
    const root = await fetch(`${base}/`);
    assert.equal(root.status, 200);
    assert.equal(root.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(await root.text(), await webFile('index.html'));

    const css = await fetch(`${base}/web/sudoku/styles.css?v=1`);
    assert.equal(css.status, 200);
    assert.equal(css.headers.get('content-type'), 'text/css; charset=utf-8');
    assert.equal(await css.text(), await webFile('styles.css'));

    const js = await fetch(`${base}/web/sudoku/app.js`);
    assert.equal(js.headers.get('content-type'), 'text/javascript; charset=utf-8');
    assert.equal(await js.text(), await webFile('app.js'));

    const html = await fetch(`${base}/web/sudoku/index.html`);
    assert.equal(html.status, 200);
  });
});

test('GET /src/sudoku/<name>.ts serves stripped JavaScript', async () => {
  await withServer(async (base) => {
    for (const name of ['board', 'solve', 'presets']) {
      const res = await fetch(`${base}/src/sudoku/${name}.ts`);
      assert.equal(res.status, 200, name);
      assert.equal(res.headers.get('content-type'), 'text/javascript; charset=utf-8');
      const body = await res.text();
      assert.match(body, /export /);
      assert.doesNotMatch(body, /: readonly number\[\]|\binterface\b/);
    }
    const solve = await (await fetch(`${base}/src/sudoku/solve.ts`)).text();
    assert.match(solve, /from ['"]\.\/board\.ts['"]/);
  });
});

test('HEAD returns headers without a body', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/`, { method: 'HEAD' });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(Number(res.headers.get('content-length')), Buffer.byteLength(await webFile('index.html')));
    assert.equal(await res.text(), '');

    const missing = await fetch(`${base}/nope`, { method: 'HEAD' });
    assert.equal(missing.status, 404);
  });
});

test('other paths, traversal, and server.ts return 404', async () => {
  await withServer(async (base, port) => {
    const paths = [
      '/nope',
      '/index.html',
      '/src/sudoku/server.ts',
      '/src/sudoku/unknown.ts',
      '/src/sudoku/',
      '/src/text/slug.ts',
      '/web/sudoku/',
      '/web/sudoku/missing.js',
      '/web/sudoku/app.txt',
      '/web/sudoku/../../package.json',
      '/web/sudoku/%2e%2e/%2e%2e/package.json',
      '/web/sudoku/..%2f..%2fpackage.json',
      '/src/sudoku/..%2fserver.ts',
      '/src/sudoku/%2e%2e/text/slug.ts',
      '/src/sudoku/../text/slug.ts',
    ];
    for (const path of paths) {
      // fetch normalizes literal dot segments, so send the raw request line too.
      const res = await fetch(`${base}${path}`);
      assert.equal(res.status, 404, path);
      await res.arrayBuffer();
    }
    const { request } = await import('node:http');
    for (const path of ['/web/sudoku/../../package.json', '/src/sudoku/../text/slug.ts', '/..%2fpackage.json']) {
      const status = await new Promise<number>((resolve, reject) => {
        const req = request({ host: '127.0.0.1', port, path, method: 'GET' }, (res) => {
          res.resume();
          resolve(res.statusCode as number);
        });
        req.on('error', reject);
        req.end();
      });
      assert.equal(status, 404, path);
    }
  });
});

test('methods other than GET and HEAD return 405', async () => {
  await withServer(async (base) => {
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const res = await fetch(`${base}/`, { method, body: method === 'DELETE' ? undefined : 'x' });
      assert.equal(res.status, 405, method);
      assert.equal(res.headers.get('allow'), 'GET, HEAD');
      await res.arrayBuffer();
    }
    const res = await fetch(`${base}/nope`, { method: 'POST', body: 'x' });
    assert.equal(res.status, 405);
  });
});

test('a request without a URL is not served', async () => {
  const server = createSudokuServer();
  const status = await new Promise<number>((resolve) => {
    const res = {
      setHeader() {},
      writeHead(code: number) {
        resolve(code);
      },
      end() {},
    };
    server.emit('request', { method: 'GET' }, res);
  });
  assert.equal(status, 404);
});

function runMain(port: string | undefined): Promise<string> {
  const env = { ...process.env };
  if (port === undefined) {
    delete env['PORT'];
  } else {
    env['PORT'] = port;
  }
  const child = spawn(process.execPath, [new URL('../../src/sudoku/server.ts', import.meta.url).pathname], {
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return new Promise<string>((resolve, reject) => {
    let out = '';
    child.once('error', reject);
    child.stdout.on('data', (chunk: Buffer) => {
      out += chunk.toString();
      if (out.includes('\n')) {
        child.once('exit', () => resolve(out.trim()));
        child.kill('SIGTERM');
      }
    });
  });
}

test('running the module starts the server and logs the URL', async () => {
  assert.match(await runMain('0'), /^Sudoku Lab: http:\/\/localhost:\d+\/$/);
  assert.equal(await runMain(undefined), 'Sudoku Lab: http://localhost:4174/');
});
