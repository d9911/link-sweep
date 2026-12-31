// Checks an installed copy: the terminal command, the page and the second start.
//   node tools/smoke.mjs <command for the terminal> [program that opens the page]
import {spawn, spawnSync} from 'node:child_process';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {VERSION} from './common.mjs';

const [terminal, window = terminal] = process.argv.slice(2);
const cmd = terminal.endsWith('.cmd');
const check = (...args) => spawnSync(cmd ? `"${terminal}"` : terminal, cmd ? args.map(text => `"${text}"`) : args, {encoding: 'utf8', shell: cmd});

const site = await mkdtemp(path.join(os.tmpdir(), 'link-sweep site '));
try {
  await writeFile(path.join(site, 'index.html'), '<img src="Logo.PNG">');
  await writeFile(path.join(site, 'logo.png'), '');
  const broken = check(site, '--pages');
  assert.equal(broken.status, 1, broken.stdout + broken.stderr + broken.error);
  assert.match(broken.stdout, /logo\.png/);
  await writeFile(path.join(site, 'index.html'), '<img src="logo.png">');
  assert.equal(check(site, '--pages').status, 0);
  assert.equal(check('--version').stdout.trim(), VERSION);
} finally { await rm(site, {recursive: true, force: true}); }

const url = 'http://127.0.0.1:8825';
const health = async () => (await fetch(url + '/health', {headers: {connection: 'close'}})).json();
await assert.rejects(health(), 'port 8825 is busy before the start');
const started = spawn(window, [], {stdio: 'ignore'});
started.on('error', error => { console.error(error); process.exit(1); });
let answer;
for (let i = 0; i < 60 && !answer; i++) { await new Promise(resolve => setTimeout(resolve, 500)); answer = await health().catch(() => null); }
assert.deepEqual(answer, {id: 'link-sweep', version: VERSION});
assert.match(await (await fetch(url + '/')).text(), /<title>Link Sweep/);
const second = spawn(window, [], {stdio: 'ignore'}); // shows the page of the first one and leaves
assert.equal(await new Promise(resolve => second.once('exit', resolve)), 0);
if (process.platform !== 'win32') started.kill(); // on Windows the uninstaller stops it: this is checked too
console.log(`${terminal}: ${VERSION} works`);
process.exit(0);
