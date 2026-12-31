// Node.js and the AppImage runtime that go into the packages. Every download is compared with a known SHA-256.
import {createHash} from 'node:crypto';
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {BUILD, run} from './common.mjs';

export const NODE = '24.24.0'; // an LTS version; raise it for security releases of Node.js
const DIST = `https://nodejs.org/dist/v${NODE}/`;
const APPIMAGE = 'https://github.com/AppImage/type2-runtime/releases/download/20251108/runtime-';
const APPIMAGE_SHA = {
  x86_64: '2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d',
  aarch64: '00cbdfcf917cc6c0ff6d3347d59e0ca1f7f45a6df1a428a0d6d8a78664d87444',
};
const CACHE = path.join(BUILD, 'cache');
const sha = data => createHash('sha256').update(data).digest('hex');

async function download(url, name, expected) {
  const file = path.join(CACHE, name);
  const kept = await readFile(file).catch(() => null);
  if (kept && sha(kept) === expected) return file;
  console.log('download', url);
  const response = await fetch(url);
  if (!response.ok) throw Error(`${url}: ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (sha(data) !== expected) throw Error(`${url}: wrong checksum`);
  await mkdir(CACHE, {recursive: true});
  await writeFile(file + '.part', data);
  await rename(file + '.part', file);
  return file;
}

let sums;
/** `system` is linux, darwin or win; `arch` is x64 or arm64. Returns the program and the licence of Node.js. */
export async function nodeRuntime(system, arch) {
  if (process.env.NODE_RUNTIMES) { // ready files instead of a download: <folder>/<system>-<arch>/{node,LICENSE}
    const folder = path.join(process.env.NODE_RUNTIMES, `${system}-${arch}`);
    return {program: path.join(folder, system === 'win' ? 'node.exe' : 'node'), licence: path.join(folder, 'LICENSE')};
  }
  if (!sums) {
    const response = await fetch(DIST + 'SHASUMS256.txt');
    if (!response.ok) throw Error(`SHASUMS256.txt: ${response.status}`);
    sums = new Map((await response.text()).trim().split('\n').map(line => line.split(/\s+/).reverse()));
  }
  const get = name => {
    if (!sums.has(name)) throw Error(`Node.js ${NODE} has no ${name}`);
    return download(DIST + name, name.replaceAll('/', '-'), sums.get(name));
  };
  const unpack = async (name, wanted) => {
    const folder = path.join(CACHE, name);
    await mkdir(folder, {recursive: true});
    run('tar', ['-xzf', await get(name + '.tar.gz'), '-C', folder, '--strip-components=1', ...wanted.map(file => `${name}/${file}`)]);
    return folder;
  };
  if (system === 'win') return {program: await get(`win-${arch}/node.exe`), licence: path.join(await unpack(`node-v${NODE}-linux-x64`, ['LICENSE']), 'LICENSE')};
  const folder = await unpack(`node-v${NODE}-${system}-${arch}`, ['LICENSE', 'bin/node']);
  return {program: path.join(folder, 'bin/node'), licence: path.join(folder, 'LICENSE')};
}

export const appImageRuntime = arch => download(APPIMAGE + arch, 'appimage-' + arch, APPIMAGE_SHA[arch]);
