import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {checkSite, globToRegExp, parseSite} from '../src/js/check.mjs';
import {parseSrcset, scanCss, scanHtml} from '../src/js/scan.mjs';
import {checkFolder, exitCode, format} from '../cli.mjs';
import {annotation, run, summary} from '../action.mjs';
import {setLanguage} from '../src/js/i18n.mjs';
import messages from '../src/js/messages.mjs';

const site = files => new Map(Object.entries(files).map(([name, text]) => [name, async () => text]));
const kinds = async (files, options) => (await checkSite(site(files), options)).issues.map(issue => [issue.kind, issue.link, issue.hint]);
async function folder(files, body) {
  const root = await mkdtemp(path.join(tmpdir(), 'link-sweep-'));
  try {
    for (const [name, text] of Object.entries(files)) { await mkdir(path.dirname(path.join(root, name)), {recursive: true}); await writeFile(path.join(root, name), text); }
    return await body(root);
  } finally { await rm(root, {recursive: true, force: true}); }
}

test('wrong letter case is named with the real file name', async () => {
  assert.deepEqual(await kinds({'index.html': '<img src="img/Logo.PNG">', 'img/logo.png': ''}), [['wrong-case', 'img/Logo.PNG', 'img/logo.png']]);
});

test('a site in a folder: links from the root of the domain, own full addresses', async () => {
  const files = {'index.html': '<a href="/about.html">1</a><a href="/repo/about.html">2</a><a href="https://me.github.io/repo/no.html">3</a><a href="https://me.github.io/other/">4</a><a href="../x.html">5</a>', 'about.html': ''};
  const result = await checkSite(site(files), {site: 'https://me.github.io/repo'});
  assert.deepEqual(result.issues.map(i => [i.kind, i.link, i.hint]), [['outside-site', '/about.html', '/repo/about.html'], ['outside-site', '../x.html', ''], ['missing-file', 'https://me.github.io/repo/no.html', '']]);
  assert.equal(result.external, 1);
  assert.deepEqual(await kinds(files), [['missing-file', '/repo/about.html', 'about.html'], ['missing-file', '../x.html', '']]);
});

test('GitHub Pages: Jekyll, .nojekyll, include, short addresses, start page', async () => {
  const files = {'index.html': '<script src="_app/a.js"></script><a href="about">a</a><a href="guide.html">g</a>', '_app/a.js': '', 'about.html': '', 'guide.md': ''};
  assert.deepEqual(await kinds(files, {pages: true}), [['hidden-by-jekyll', '_app/a.js', '']]);
  assert.deepEqual(await kinds({...files, '_config.yml': 'include:\n  - _app\n'}, {pages: true}), []);
  assert.deepEqual(await kinds({...files, '.nojekyll': ''}, {pages: true}), [['missing-file', 'guide.html', '']]);
  assert.deepEqual(await kinds(files), [['missing-file', 'about', 'about.html'], ['missing-file', 'guide.html', '']]);
  assert.deepEqual((await kinds({'home.html': ''}, {pages: true})).map(i => i[0]), ['no-index']);
});

test('CSS, srcset, inline styles, manifests and redirects are read', async () => {
  const files = {
    'index.html': '<style>\n.a{background:url("no1.png")}</style>\n<img srcset="ok.png 1x, no2.png 2x"><p style="background:url(no3.png)"><meta http-equiv="refresh" content="0; url=no4.html">',
    'css/a.css': '/* url(comment.png) */\n@import "no5.css"; b{background:url(../ok.png)} i{filter:url(#f)}', 'ok.png': '',
    'app.webmanifest': '{"icons":[{"src":"no6.png"}],"start_url":"./"}', 'bad.webmanifest': '{',
  };
  const {issues} = await checkSite(site(files));
  assert.deepEqual(issues.filter(i => i.kind === 'missing-file').map(i => i.link).sort(), ['no1.png', 'no2.png', 'no3.png', 'no4.html', 'no5.css', 'no6.png']);
  assert.equal(issues.filter(i => i.kind === 'bad-manifest').length, 1);
  assert.deepEqual(issues.filter(i => i.link === 'no1.png').map(i => i.line), [2]);
  const manifest = await checkSite(site({'a.html': '', 'site.webmanifest': '{\n"id": "/",\n"start_url": "/"\n}'}), {site: '/repo/'});
  assert.deepEqual(manifest.issues.map(i => [i.kind, i.line, i.column]), [['outside-site', 3, 14]]);
});

test('reading HTML: quotes with >, comments, scripts, entities, positions', () => {
  const page = scanHtml('<!-- <a href="c.html"> -->\n<a title="a > b" href=\'x.html?a=1&amp;b=2\'>x</a><script>"<a href=s.html>"</script><a HREF=y.html>y</a><p id="k"');
  assert.deepEqual(page.links.map(item => item.link), ['x.html?a=1&b=2', 'y.html']);
  assert.ok(page.ids.has('k'));
  assert.deepEqual(parseSrcset('data:image/png;base64,AA 1x, b.png 2x,c.png').map(item => item.link), ['data:image/png;base64,AA', 'b.png', 'c.png']);
  assert.deepEqual(scanCss('a{b:url( "q w.png" )}').map(item => item.link), ['q w.png']);
});

test('sources published instead of the build', async () => {
  const files = {'index.html': '<link rel="icon" href="/icon.svg"><script type="module" src="/src/main.tsx"></script>', 'src/main.tsx': ''};
  assert.deepEqual(await kinds(files), [['not-built', '/src/main.tsx', '']]);
});

test('anchors: suggestion, top, text fragments, warning only', async () => {
  const result = await checkSite(site({'index.html': '<h1 id="contacts">.</h1><a href="#contact">1</a><a href="#top">2</a><a href="#">3</a><a href="#:~:text=a">4</a>'}));
  assert.deepEqual(result.issues.map(i => [i.kind, i.link, i.hint]), [['missing-anchor', '#contact', 'contacts']]);
  assert.deepEqual([exitCode(result, false), exitCode(result, true)], [0, 1]);
});

test('names with spaces, letters of any language and broken percent signs', async () => {
  assert.deepEqual(await kinds({'мой сайт/index.html': '<a href="о нас.html">1</a><a href="%D0%BE%20%D0%BD%D0%B0%D1%81.html">2</a><a href="100%.html">3</a>', 'мой сайт/о нас.html': ''}), [['bad-url', '100%.html', '']]);
});

test('ignore and site options', async () => {
  const files = {'index.html': '<a href="old/a.html#x">a</a>', 'old/a.html': '<b id="x"></b><a href="gone.html">b</a>'};
  assert.deepEqual(await kinds(files, {ignore: ['old/**']}), []);
  assert.ok(globToRegExp('**/*.html').test('a/b.html') && globToRegExp('*.html').test('b.html') && !globToRegExp('*.html').test('a/b.html'));
  assert.deepEqual(parseSite('https://a.b/c/index.html'), {origin: 'https://a.b', base: '/c/'});
  assert.throws(() => parseSite('ftp://a.b'), /Invalid site address/);
});

test('folder check with Git: ignored file and a name with another case in Git', async () => {
  await folder({'index.html': '<img src="icons/a.png"><a href="dev.html">d</a>', 'icons/a.png': '', 'dev.html': '', '.gitignore': 'icons/\nlocal/', 'local/draft.html': '<a href="gone.html">x</a>'}, async root => {
    const git = (...args) => execFileSync('git', ['-C', root, ...args], {stdio: 'pipe'});
    git('init', '-q'); git('add', '.');
    assert.deepEqual((await checkFolder(root, {git: true})).issues.map(i => [i.kind, i.target]), [['not-in-git', 'icons/a.png']]);
    git('-c', 'core.ignorecase=false', 'update-index', '--force-remove', 'dev.html');
    const blob = execFileSync('git', ['-C', root, 'hash-object', '-w', '--stdin'], {input: ''}).toString().trim();
    git('update-index', '--add', '--cacheinfo', '100644,' + blob + ',DEV.html');
    assert.deepEqual((await checkFolder(root, {git: true})).issues.map(i => [i.kind, i.hint]), [['wrong-case', 'DEV.html'], ['not-in-git', '']]);
  });
  await assert.rejects(checkFolder('no-such-folder'), /Folder not found/);
});

test('GitHub Action: marks, summary, outputs and exit code', async () => {
  await folder({'site/index.html': '<a href="a|b,c.html">x</a>'}, async root => {
    const output = path.join(root, 'output'), page = path.join(root, 'summary'), log = [];
    const env = {INPUT_FOLDER: path.join(root, 'site'), INPUT_PAGES: 'true', GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: page};
    assert.equal(await run(env, line => log.push(line)), 1);
    assert.match(await readFile(output, 'utf8'), /^errors=1\nwarnings=0\n$/);
    assert.match(await readFile(page, 'utf8'), /a\\\|b,c\.html/);
    await assert.rejects(run({...env, INPUT_STRICT: 'yes'}, () => {}), /strict/);
  });
  const line = annotation({kind: 'missing-file', severity: 'error', file: 'a,b.html', line: 2, column: 3, link: 'x\n::error::y', target: 'x', hint: ''}, 'site');
  assert.match(line, /^::error file=site\/a%2Cb\.html,line=2,col=3,/);
  assert.ok(!line.includes('\n'));
});

test('every text has a translation into all six languages', async () => {
  const source = await readFile(new URL('../src/js/reasons.mjs', import.meta.url), 'utf8') + await readFile(new URL('../src/js/tool.mjs', import.meta.url), 'utf8');
  for (const [, text] of source.matchAll(/tr\('([^']+)'\)/g)) assert.equal(messages[text]?.length, 6, text);
  setLanguage('en');
  const result = await checkSite(site({'index.html': '<a href="Pages/a.html#q">x</a><a href="#z">x</a><a href="n.html">x</a>', 'pages/a.html': ''}));
  assert.doesNotMatch(format(result) + summary(result), /[а-яё]/i);
});
