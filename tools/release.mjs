// The files of a release and its description.
//   node tools/release.mjs plan             the version must be described in docs/CHANGELOG.md
//   node tools/release.mjs check <folder>   every file is there; writes SHA256SUMS.txt and NOTES.md
import {createHash} from 'node:crypto';
import {readFile, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {BASE, REPOSITORY, ROOT, SITE, VERSION} from './common.mjs';

// Rows are kinds of files, columns are processors.
export const TABLES = [
  {title: '🪟 Windows 10 and 11', columns: {'Intel, AMD': 'x86_64', 'ARM64: Snapdragon': 'arm64'}, rows: [
    ['💿 **Installer**', '-setup.exe', arch => `${BASE}-windows-${arch}-setup.exe`],
    ['🗜️ Portable archive', '-portable.zip', arch => `${BASE}-windows-${arch}-portable.zip`],
  ]},
  {title: '🍎 macOS 13.5 and newer', columns: {'Apple silicon': 'arm64', Intel: 'x86_64'}, rows: [
    ['💿 **Disk image**', '.dmg', arch => `${BASE}-macos-${arch}.dmg`],
    ['🗜️ Archive', '.zip', arch => `${BASE}-macos-${arch}.zip`],
  ]},
  {title: '🐧 Linux', columns: {'Intel, AMD': 'x86_64', ARM64: 'aarch64'}, rows: [
    ['💿 **Ubuntu, Debian, Mint**', '.deb', arch => `link-sweep_${VERSION}_${arch === 'x86_64' ? 'amd64' : 'arm64'}.deb`],
    ['💿 **Fedora**', '.rpm', arch => `${BASE}-linux-${arch}.rpm`],
    ['💿 **Arch Linux**', '.pkg.tar.zst', arch => `${BASE}-linux-${arch}.pkg.tar.zst`],
    ['⚡ Any system, one file', '.AppImage', arch => `${BASE}-linux-${arch}.AppImage`],
    ['🗜️ Archive', '.tar.gz', arch => `${BASE}-linux-${arch}.tar.gz`],
  ]},
];
export const SMALL = `${BASE}-node.zip`;
export const FILES = [...TABLES.flatMap(table => Object.values(table.columns).flatMap(arch => table.rows.map(row => row[2](arch)))), SMALL];

export async function changes() {
  const text = (await readFile(path.join(ROOT, 'docs/CHANGELOG.md'), 'utf8')).replaceAll('\r\n', '\n');
  const found = text.split(/^## /m).slice(1).find(part => part.startsWith(VERSION + '\n'));
  const body = found?.slice(VERSION.length + 1).trim();
  if (!body) throw Error(`Describe ${VERSION} in docs/CHANGELOG.md`);
  return body;
}

async function describe(folder) {
  const link = async (name, ending) => `[\`${ending}\`](${REPOSITORY}/releases/download/v${VERSION}/${name}) ${((await stat(path.join(folder, name))).size / 1e6).toFixed(1)} MB`;
  const tables = [];
  for (const {title, columns, rows} of TABLES) {
    const lines = [`| ${title} | ${Object.keys(columns).join(' | ')} |`, '| --- |' + ' --- |'.repeat(Object.keys(columns).length)];
    for (const [what, ending, name] of rows) lines.push(`| ${what} | ${(await Promise.all(Object.values(columns).map(arch => link(name(arch), ending)))).join(' | ')} |`);
    tables.push(lines.join('\n'));
  }
  return [
    `<p align="center"><img src="${REPOSITORY}/raw/v${VERSION}/docs/demo.gif" width="820" alt="Link Sweep checks a site and names the reason of every broken link"></p>`,
    `<p align="center"><a href="${SITE}"><b>Open Link Sweep in the browser</b></a>, nothing to install</p>`,
    await changes(),
    `## 📦 Files: ${FILES.length}\n\nNot sure? **Windows:** the installer for Intel, AMD. **macOS:** the disk image for your processor. **Linux:** the package of your system, or the AppImage. Node.js is inside.`,
    ...tables,
    `Node.js 22.9 or newer is already there? Take the small archive for any system: ${await link(SMALL, '-node.zip')}`,
    '## 🚀 First start',
    `| | |
| --- | --- |
| 🪟 **Windows** | If SmartScreen appears: **More info**, then **Run anyway** |
| 🍎 **macOS** | Open the application once, then System Settings → Privacy & Security → **Open Anyway** |
| 🐧 **Linux** | AppImage: allow it to run in the properties of the file, or \`chmod +x\` |
| ⌨️ **Terminal** | \`link-sweep <folder> --pages\` checks a site without a window |

Link Sweep opens in your browser and works on your computer. It stops by itself 30 minutes after the last use.

The files have no paid signature, so Windows and macOS warn about an unknown developer. \`SHA256SUMS.txt\` lets you check a download.`,
  ].join('\n\n') + '\n';
}

async function check(folder) {
  const missing = [], sums = [];
  for (const name of FILES) {
    const data = await readFile(path.join(folder, name)).catch(() => null);
    if (data?.length) sums.push(`${createHash('sha256').update(data).digest('hex')}  ${name}\n`); else missing.push(name);
  }
  if (missing.length) throw Error('Missing files:\n' + missing.join('\n'));
  await writeFile(path.join(folder, 'SHA256SUMS.txt'), sums.join(''));
  await writeFile(path.join(folder, 'NOTES.md'), await describe(folder));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, folder] = process.argv.slice(2);
  if (command === 'plan') await changes();
  else if (command === 'check' && folder) await check(folder);
  else throw Error('release.mjs plan | check <folder>');
  console.log(`${VERSION}: ${FILES.length} files`);
}
