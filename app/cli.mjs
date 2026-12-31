#!/usr/bin/env node
// Link Sweep in the terminal: node cli.mjs <folder of the finished site> [options]
import {execFileSync} from 'node:child_process';
import {readdir, readFile, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs, styleText} from 'node:util';
import {checkSite} from './src/js/check.mjs';
import {reason, suggestion, kindTitle, kindAdvice} from './src/js/reasons.mjs';
import {setLanguage} from './src/js/i18n.mjs';
import {LANGUAGES} from './src/js/preferences.mjs';
import {stringifyCSV} from './src/js/lib.mjs';

export const HELP = `Link Sweep: finds links that work on your computer and break on the server.

  node cli.mjs <folder> [options]

  --pages          follow the rules of GitHub Pages (Jekyll, start page, addresses without .html)
  --site <url>     address of the published site: https://name.github.io/project/ or /project/
  --git            also find files that are on the disk but not in Git
  --ignore <glob>  do not check the links of these files, can be repeated: --ignore "old/**"
  --strict         exit with 1 on warnings too (links to a missing place in a page)
  --json <file>    save the full result as JSON
  --csv <file>     save the list of problems as CSV
  --lang <code>    en, es, ja, ko, pt, ru or zh
  --version        number of this version
  --help           this text

Exit code: 0 no errors, 1 errors found, 2 the check could not run. Nothing is sent over the network.`;

/** Paths from `root` with forward slashes, exactly as they are written on the disk. */
export async function listFiles(root) {
  const files = [];
  async function walk(folder, prefix) {
    for (const entry of await readdir(folder, {withFileTypes: true})) {
      const relative = prefix + entry.name, full = path.join(folder, entry.name);
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      if (entry.isDirectory()) await walk(full, relative + '/');
      else if (entry.isFile() || entry.isSymbolicLink() && (await stat(full).catch(() => null))?.isFile()) files.push(relative);
    }
  }
  await walk(root, '');
  return files;
}

export function trackedFiles(root) {
  let output;
  try { output = execFileSync('git', ['--no-optional-locks', '-C', root, 'ls-files', '-z'], {encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe']}); }
  catch (error) { throw Error('--git: ' + (error.code === 'ENOENT' ? 'Git is not installed' : 'this folder is not in a Git repository')); }
  const files = new Set(output.split('\0').filter(Boolean));
  if (!files.size) throw Error('--git: Git has no files in this folder');
  return files;
}

export async function checkFolder(folder, options = {}) {
  const root = path.resolve(folder);
  if (!(await stat(root).catch(() => null))?.isDirectory()) throw Error('Folder not found: ' + root);
  const files = new Map((await listFiles(root)).map(file => [file, () => readFile(path.join(root, file), 'utf8')]));
  if (![...files.keys()].some(file => /\.html?$/i.test(file))) throw Error('No HTML files in ' + root);
  return checkSite(files, {...options, tracked: options.git ? trackedFiles(root) : null});
}

export function format(result, color = (_, text) => text) {
  const lines = [];
  let kind = '';
  for (const issue of result.issues) {
    if (issue.kind !== kind) {
      kind = issue.kind;
      const count = result.issues.filter(item => item.kind === kind).length;
      lines.push('', color(issue.severity === 'error' ? 'red' : 'yellow', `${kindTitle(kind)} (${count})`), color('dim', kindAdvice(kind)));
    }
    if (!issue.file) continue;
    const hint = suggestion(issue);
    lines.push(`  ${issue.file}:${issue.line}:${issue.column}  ${issue.link}`, `      ${reason(issue)}${hint ? '. ' + color('green', hint) : ''}`);
  }
  lines.push('', color(result.errors ? 'red' : result.warnings ? 'yellow' : 'green', `Pages: ${result.html}, links: ${result.checked}, errors: ${result.errors}, warnings: ${result.warnings}`));
  return lines.join('\n').trimStart();
}

export const exitCode = (result, strict) => result.errors || strict && result.warnings ? 1 : 0;

async function main(args) {
  const {values, positionals} = parseArgs({args, allowPositionals: true, options: {
    pages: {type: 'boolean'}, git: {type: 'boolean'}, strict: {type: 'boolean'}, help: {type: 'boolean', short: 'h'}, version: {type: 'boolean'},
    site: {type: 'string'}, ignore: {type: 'string', multiple: true}, json: {type: 'string'}, csv: {type: 'string'}, lang: {type: 'string', default: 'en'},
  }});
  if (values.version) { console.log(JSON.parse(await readFile(new URL('./app.json', import.meta.url), 'utf8')).version); return 0; }
  if (values.help || !positionals.length) { console.log(HELP); return values.help ? 0 : 2; }
  if (positionals.length > 1) throw Error('One folder at a time: ' + positionals.join(', '));
  if (!LANGUAGES.includes(values.lang)) throw Error('--lang: ' + LANGUAGES.join(', '));
  setLanguage(values.lang);
  const result = await checkFolder(positionals[0].replace(/"$/, ''), values); // cmd.exe leaves a quote after "C:\site\"
  if (values.json) await writeFile(values.json, JSON.stringify(result, null, 2) + '\n');
  if (values.csv) await writeFile(values.csv, '\uFEFF' + stringifyCSV(result.issues.map(issue => ({...issue, issue: reason(issue)})), ['severity', 'kind', 'file', 'line', 'column', 'link', 'issue', 'hint']));
  console.log(format(result, (style, text) => styleText(style, text, {stream: process.stdout})));
  return exitCode(result, values.strict);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, error => { console.error(error.message); process.exitCode = 2; });
}
