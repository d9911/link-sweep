// Shared by the build tools: names, versions and the files of the application.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {cp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const BUILD = path.join(ROOT, 'build');
export const VERSION = JSON.parse(await readFile(path.join(ROOT, 'app/package.json'), 'utf8')).version;
export const REPOSITORY = 'https://github.com/d9911/link-sweep';
export const SITE = 'https://d9911.github.io/link-sweep/';
export const BASE = `LinkSweep-${VERSION}`;

/** Runs a program without a shell and shows its output. */
export const run = (command, args, options = {}) => execFileSync(command, args, {stdio: 'inherit', ...options});

export async function empty(folder) {
  await rm(folder, {recursive: true, force: true});
  await mkdir(folder, {recursive: true});
  return folder;
}

const PAGE = ['index.html', 'app.json', 'manifest.webmanifest', 'sw.js', 'src'];
const PROGRAM = [...PAGE, 'package.json', 'server.mjs', 'cli.mjs'];

/**
 * Copies the application. The offline copy gets a name made from the contents of its files:
 * any change in them is a new copy, so nobody stays with an old page.
 */
export async function copyApp(target, {page = false} = {}) {
  await mkdir(target, {recursive: true});
  for (const name of page ? PAGE : PROGRAM) await cp(path.join(ROOT, 'app', name), path.join(target, name), {recursive: true, filter: file => !/(?:^|[\\/])(?:desktop\.ini|\.DS_Store|Thumbs\.db)$/.test(file)});
  const worker = path.join(target, 'sw.js'), text = await readFile(worker, 'utf8'), hash = createHash('sha256');
  for (const file of JSON.parse(text.match(/ASSETS=(\[[^\]]+\])/)[1])) hash.update(await readFile(path.join(target, file === '/' ? 'index.html' : file)));
  const named = text.replace(/CACHE="(local-tool-link-sweep-)[^"]*"/, (_, prefix) => `CACHE="${prefix}${VERSION}-${hash.digest('hex').slice(0, 12)}"`);
  if (named === text) throw Error('sw.js: the name of the cache was not found');
  await writeFile(worker, named);
}
