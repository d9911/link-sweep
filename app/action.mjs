// Entry point of the GitHub Action: marks the broken links in the changed files and writes the summary of the run.
import {appendFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkFolder, exitCode, format} from './cli.mjs';
import {reason, suggestion, kindTitle, kindAdvice} from './src/js/reasons.mjs';
import {setLanguage} from './src/js/i18n.mjs';

const data = text => String(text).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const property = text => data(text).replace(/:/g, '%3A').replace(/,/g, '%2C');
const cell = text => '`' + String(text).replace(/[`\r\n]/g, ' ').replace(/\|/g, '\\|') + '`';

/** `::error file=…::…`, the format GitHub shows next to the line. */
export function annotation(issue, folder = '') {
  const message = [reason(issue), suggestion(issue)].filter(Boolean).join('. ');
  const place = issue.file ? `file=${property(path.posix.join(folder, issue.file))},line=${issue.line},col=${issue.column},` : '';
  return `::${issue.severity} ${place}title=${property(kindTitle(issue.kind))}::${data(issue.link ? issue.link + ' → ' + message : message)}`;
}

export function summary(result) {
  const lines = ['## Link Sweep', '', `Pages: **${result.html}**, links: **${result.checked}**, errors: **${result.errors}**, warnings: **${result.warnings}**`];
  for (const kind of new Set(result.issues.map(issue => issue.kind))) {
    const issues = result.issues.filter(issue => issue.kind === kind);
    lines.push('', `### ${kindTitle(kind).replace(/</g, '&lt;')} (${issues.length})`, '', kindAdvice(kind).replace(/</g, '&lt;'));
    if (issues[0].file) lines.push('', '| Where | Link | Reason |', '|---|---|---|', ...issues.slice(0, 100).map(issue => `| ${cell(issue.file + ':' + issue.line)} | ${cell(issue.link)} | ${cell([reason(issue), suggestion(issue)].filter(Boolean).join('. '))} |`));
    if (issues.length > 100) lines.push('', `And ${issues.length - 100} more.`);
  }
  return lines.join('\n') + '\n';
}

export async function run(env = process.env, log = console.log) {
  const input = name => (env['INPUT_' + name.toUpperCase()] ?? '').trim();
  const flag = name => {
    const value = input(name).toLowerCase();
    if (!['', 'true', 'false'].includes(value)) throw Error(`${name}: use true or false`);
    return value === 'true';
  };
  setLanguage('en');
  const folder = input('folder') || '.';
  const result = await checkFolder(folder, {site: input('site'), pages: flag('pages'), ignore: input('ignore').split('\n').map(line => line.trim()).filter(Boolean)});
  log(format(result));
  for (const issue of result.issues) log(annotation(issue, folder.replace(/\\/g, '/')));
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, summary(result));
  if (env.GITHUB_OUTPUT) await appendFile(env.GITHUB_OUTPUT, `errors=${result.errors}\nwarnings=${result.warnings}\n`);
  return exitCode(result, flag('strict'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run().then(code => { process.exitCode = code; }, error => { console.log('::error::' + data(error.message)); process.exitCode = 1; });
}
