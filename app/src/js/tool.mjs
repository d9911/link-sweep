// The page: takes the chosen folder, checks it and prepares the report.
import {tr, msg} from './i18n.mjs';
import {assert, stringifyCSV} from './lib.mjs';
import {checkSite} from './check.mjs';
import {reason, suggestion, kindTitle, kindAdvice} from './reasons.mjs';

function filePath(file) {
  const path = (file.webkitRelativePath || file.name).replace(/\\/g, '/');
  assert(path && !path.startsWith('/') && !path.split('/').includes('..'), tr('Некорректный путь файла'));
  return path;
}

/** Path → reader. The name of the chosen folder is removed when all files are inside it. */
function siteFiles(list) {
  const files = new Map();
  for (const file of list) {
    const path = filePath(file);
    assert(!files.has(path), tr('Повтор пути ') + path);
    files.set(path, () => file.text());
  }
  const paths = [...files.keys()], folder = paths[0].split('/')[0] + '/';
  return paths.every(path => path.startsWith(folder)) ? new Map([...files].map(([path, read]) => [path.slice(folder.length), read])) : files;
}

/** Rows for the page, joined by the reason. */
function group(issues) {
  const groups = new Map();
  for (const issue of issues) {
    if (!groups.has(issue.kind)) groups.set(issue.kind, {kind: issue.kind, severity: issue.severity, title: kindTitle(issue.kind), advice: kindAdvice(issue.kind), items: []});
    groups.get(issue.kind).items.push({place: issue.file && `${issue.file}:${issue.line}:${issue.column}`, link: issue.link, reason: reason(issue), suggestion: suggestion(issue)});
  }
  return [...groups.values()];
}

export const tool = {
  id: 'link-sweep',
  title: 'Link Sweep',
  description: tr('Находит ссылки, которые работают у вас на компьютере, но сломаются на сервере, и называет причину. Выберите папку готового сайта: файлы не покидают это устройство.'),
  maxFiles: 20000,
  fields: [
    {key: 'files', label: tr('Папка готового сайта'), type: 'files', directory: true},
    {key: 'hosting', label: tr('Где будет сайт'), type: 'select', options: [{value: 'pages', label: 'GitHub Pages'}, {value: 'other', label: tr('Другой сервер')}]},
    {key: 'site', label: tr('Адрес сайта или папка на домене (необязательно)'), type: 'text', placeholder: 'https://name.github.io/project/'},
  ],
  example: {hosting: 'pages', site: 'https://name.github.io/project/'},
  async run(values) {
    assert(values.files?.length, tr('Сначала выберите папку сайта'));
    const files = siteFiles(values.files);
    assert([...files.keys()].some(path => /\.html?$/i.test(path)), tr('HTML не найден'));
    let result;
    try { result = await checkSite(files, {site: values.site, pages: values.hosting === 'pages', strictTop: true}); }
    catch (error) { throw error.message.startsWith('Invalid site address') ? Error(tr('Адрес сайта должен выглядеть как https://name.github.io/project/ или /project/')) : error; }
    const based = result.issues.find(issue => issue.kind === 'base-tag');
    assert(!based, tr('HTML с <base> не поддерживается: ') + based?.file);
    const rows = result.issues.map(issue => ({...issue, issue: reason(issue)}))
      .sort((a, b) => a.file.localeCompare(b.file, 'en') || a.line - b.line || a.column - b.column); // the table follows the files
    return {
      summary: msg`HTML: ${result.html}; внутренних ссылок: ${result.checked}; внешних пропущено: ${result.external}; ошибок: ${result.issues.length}`,
      report: {numbers: [[result.html, tr('Страниц')], [result.checked, tr('Проверено ссылок')], [result.errors, tr('Сломано')], [result.warnings, tr('Предупреждений')]], groups: group(result.issues), clean: tr('Все внутренние ссылки ведут на место.')},
      table: {columns: [tr('Файл'), tr('Ссылка'), tr('Ошибка')], rows: rows.map(row => [row.file, row.link, row.issue])},
      downloads: [{name: 'broken-links.csv', type: 'text/csv', data: stringifyCSV(rows, ['severity', 'kind', 'file', 'line', 'column', 'link', 'issue', 'hint'])}],
    };
  },
};

// A small site made in memory for the Example button. Every page has one typical mistake.
tool.exampleFiles = async () => {
  const page = (name, body) => new File([`<!doctype html>\n<html lang="en">\n<body>\n${body}\n</body>\n</html>\n`], name, {type: 'text/html'});
  return {files: [
    page('index.html', '<h1>Studio</h1>\n<a href="about.html#team">Team</a>\n<img src="Logo.PNG" alt="">\n<a href="/prices.html">Prices</a>\n<a href="contcat.html">Contact</a>\n<script src="_app.js"></script>\n<a href="https://example.org">Partner</a>'),
    page('about.html', '<h2 id="teams">Our team</h2>\n<a href="index.html">Home</a>'),
    page('prices.html', '<a href="index.html">Home</a>'),
    page('contact.html', '<a href="index.html">Home</a>'),
    new File([''], 'logo.png', {type: 'image/png'}),
    new File([''], '_app.js', {type: 'text/javascript'}),
  ]};
};
