import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import http from 'node:http';
import {start} from '../server.mjs';

const json = async name => JSON.parse(await readFile(new URL('../' + name, import.meta.url), 'utf8'));
const quiet = {log() {}};
let PORT = 18805;
test.beforeEach(() => { PORT += 20; }); // fetch keeps connections of a stopped server, so every test has its own port

test('the version is the same in package.json and app.json, and the server tells it', async () => {
  const [a, b] = [await json('package.json'), await json('app.json')];
  assert.equal(a.version, b.version);
  const {server, url} = await start({...quiet, port: PORT});
  try { assert.deepEqual(await (await fetch(url + '/health')).json(), {id: 'link-sweep', version: a.version}); }
  finally { server.close(); server.closeAllConnections(); }
});

test('the server gives every file that the offline copy asks for', async () => {
  const {server, url} = await start({...quiet, port: PORT});
  try {
    const assets = (await readFile(new URL('../sw.js', import.meta.url), 'utf8')).match(/ASSETS=(\[[^\]]+\])/)[1];
    for (const file of JSON.parse(assets)) assert.equal((await fetch(url + file)).status, 200, file);
  } finally { server.close(); server.closeAllConnections(); }
});

test('a second start opens the page of the first one', async () => {
  const shown = [], show = async url => { shown.push(url); };
  const first = await start({...quiet, port: PORT, open: true, idle: 5, show});
  try { assert.equal(await start({...quiet, port: PORT, open: true, idle: 5, show}), null); }
  finally { first.server.close(); first.server.closeAllConnections(); }
  assert.deepEqual(shown, [first.url, first.url]);
});

test('a port held by another program: the installed application takes the next one, the plain server says so', async () => {
  const other = http.createServer((request, response) => response.end('no'));
  await new Promise(resolve => other.listen(PORT, '127.0.0.1', resolve));
  try {
    await assert.rejects(start({...quiet, port: PORT}), /already in use/);
    const {server, url} = await start({...quiet, port: PORT, open: true, idle: 5, show: async () => {}});
    assert.equal(url, `http://127.0.0.1:${PORT + 1}`);
    server.close(); server.closeAllConnections();
  } finally { other.close(); other.closeAllConnections(); }
});

test('the installed application stops when nobody uses it', async () => {
  const {server} = await start({...quiet, port: PORT, idle: 0.002});
  await new Promise(resolve => server.once('close', resolve));
  assert.equal(server.listening, false);
});
