// Checks every link of a finished site against the list of its files and names the reason of each error.
import {scanHtml, scanCss, scanManifest, locator} from './scan.mjs';

/** Every kind of problem. `error` gives a 404 or a broken page, `warning` only leads to the wrong place. */
export const KINDS = {
  'wrong-case': 'error', 'outside-site': 'error', 'not-in-git': 'error', 'hidden-by-jekyll': 'error',
  'not-built': 'error', 'missing-file': 'error', 'bad-url': 'error', 'bad-manifest': 'error', 'no-index': 'error',
  'missing-anchor': 'warning', 'bad-anchor': 'warning', 'base-tag': 'warning',
};
const SKIPPED_FOLDERS = /(?:^|\/)(?:\.git|node_modules)\//;
const OTHER_SCHEME = /^(?:data|javascript|mailto|tel|sms|blob|about):/i;
const ORIGIN = 'https://local.invalid';

/** Address of the published site: a full URL or only the folder (`/repo/`). */
export function parseSite(value = '') {
  const text = String(value ?? '').trim();
  if (!text) return {origin: null, base: '/'};
  let url;
  try { url = new URL(text, ORIGIN); } catch { throw Error('Invalid site address: ' + text); }
  if (!/^https?:$/.test(url.protocol)) throw Error('Invalid site address: ' + text);
  const base = decodeURIComponent(url.pathname).replace(/[^/]*\.html?$/i, '').replace(/\/*$/, '/');
  return {origin: url.origin === ORIGIN ? null : url.origin, base};
}

export function globToRegExp(glob) {
  const source = glob.replace(/\\/g, '/').replace(/^\.?\//, '').replace(/\/$/, '/**')
    .replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?|\*|\?/g, part => part === '**/' ? '(?:.*/)?' : part === '**' ? '.*' : part === '*' ? '[^/]*' : '[^/]');
  return new RegExp('^' + source + '$');
}

/** Number of edits between two short strings, or `limit + 1` when there are more. */
export function distance(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let row = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...next) > limit) return limit + 1;
    row = next;
  }
  return row[b.length];
}

function closest(wanted, names) {
  const limit = Math.min(3, Math.floor(wanted.length / 4));
  let best = '', score = limit + 1;
  for (const name of names) {
    const value = distance(wanted.toLowerCase(), name.toLowerCase(), limit);
    if (value < score) { best = name; score = value; }
  }
  return best;
}

const fileName = path => path.slice(path.lastIndexOf('/') + 1);

/** The same file name in another folder (only if there is one such file), then a similar name in the same folder. */
function similarFile(target, all, byName) {
  const same = byName.get(fileName(target).toLowerCase()) ?? [];
  if (same.length === 1 && fileName(target) !== 'index.html') return same[0];
  const folder = target.slice(0, target.length - fileName(target).length);
  const names = all.filter(path => path.startsWith(folder) && !path.slice(folder.length).includes('/')).map(path => path.slice(folder.length));
  const name = closest(fileName(target), names);
  return name && folder + name;
}

/**
 * files    Map: path from the root of the site → function that returns the text
 * site     address of the published site, `https://name.github.io/repo/` or `/repo/`
 * pages    follow the rules of GitHub Pages: Jekyll, addresses without .html, a start page
 * tracked  Set of paths known to Git, or null
 * ignore   globs of files whose links are not checked
 * strictTop  report #top when no element has this id, although browsers scroll to the start of the page
 */
export async function checkSite(files, {site = '', pages = false, tracked = null, ignore = [], strictTop = false} = {}) {
  const {origin, base} = parseSite(site);
  const jekyll = pages && !files.has('.nojekyll');
  const ignored = ignore.map(globToRegExp);
  // Jekyll publishes `_name` only when _config.yml lists it under `include`.
  const config = jekyll && files.has('_config.yml') ? await files.get('_config.yml')() : '';
  const included = /^include:([^\n]*(?:\n[ \t]*-[^\n]*)*)/m.exec(config)?.[1] ?? '';
  const hidden = part => (/^[_.#]|~$/.test(part) || part === 'node_modules') && !included.includes(part);
  const all = [...files.keys()].sort();
  const byCase = new Map(), byName = new Map(), trackedByCase = new Map();
  for (const path of all) {
    if (!byCase.has(path.toLowerCase())) byCase.set(path.toLowerCase(), path);
    const name = fileName(path).toLowerCase();
    byName.set(name, [...(byName.get(name) ?? []), path]);
  }
  for (const path of tracked ?? []) trackedByCase.set(path.toLowerCase(), path);

  const issues = [], sources = [], ids = new Map();
  const stats = {files: all.length, html: 0, css: 0, manifests: 0, checked: 0, external: 0, ignored: 0};
  const add = (kind, source, item, extra = {}) => {
    const place = item ? source.locate(item.index) : {line: 1, column: 1};
    issues.push({kind, severity: KINDS[kind], file: source.path, ...place, link: item?.link ?? '', target: '', hint: '', ...extra});
  };

  for (const path of all) {
    const type = /\.html?$/i.test(path) ? 'html' : /\.css$/i.test(path) ? 'css' : /\.webmanifest$|(?:^|\/)manifest\.json$/i.test(path) ? 'manifests' : '';
    if (!type || SKIPPED_FOLDERS.test(path)) continue;
    if (tracked && !trackedByCase.has(path.toLowerCase())) continue; // this page will not be published
    const skip = ignored.some(pattern => pattern.test(path));
    if (skip) stats.ignored++;
    if (skip && type !== 'html') continue;
    const text = await files.get(path)();
    const source = {path, links: [], locate: locator(text)};
    if (type === 'html') {
      const page = scanHtml(text);
      ids.set(path, page.ids);
      if (skip) continue;
      if (page.base) add('base-tag', source, page.base);
      else if (page.source) add('not-built', source, page.source); // its other links are correct only after the build
      else source.links = page.links;
    } else if (type === 'css') source.links = scanCss(text);
    else try { source.links = scanManifest(text); } catch { add('bad-manifest', source); }
    stats[type]++;
    sources.push(source);
  }

  const start = ['index.html', 'index.htm', ...(jekyll ? ['index.md', 'README.md', 'readme.md'] : [])];
  if (pages && !start.some(path => files.has(path) && (!tracked || tracked.has(path)))) issues.push({kind: 'no-index', severity: 'error', file: '', line: 1, column: 1, link: '', target: 'index.html', hint: ''});

  const servedAs = path => {
    if (files.has(path)) return path;
    const candidates = [path + '/index.html'];
    if (pages) candidates.push(path + '.html');
    if (jekyll) candidates.push(path.replace(/\.html$/i, '.md'));
    return candidates.find(candidate => files.has(candidate));
  };

  for (const source of sources) for (const item of source.links) {
    let {link} = item;
    if (OTHER_SCHEME.test(link)) continue;
    if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(link)) {
      let url, own = false;
      try { url = new URL(link, origin ?? ORIGIN); own = Boolean(origin) && url.host === new URL(origin).host && (decodeURI(url.pathname) + '/').startsWith(base); } catch { /* an address of another site is not checked */ }
      if (!own) { stats.external++; continue; }
      link = url.pathname + url.search + url.hash;
    }
    stats.checked++;
    let url, address;
    try {
      const from = source.path.split('/').map(encodeURIComponent).join('/');
      url = new URL(link, ORIGIN + encodeURI(base) + from);
      address = decodeURIComponent(url.pathname);
    } catch { add('bad-url', source, item); continue; }

    if (!(address + (address.endsWith('/') ? '' : '/')).startsWith(base)) {
      const inside = servedAs(address.slice(1) || 'index.html');
      add('outside-site', source, item, {target: address, hint: inside ? base + address.slice(1) : ''});
      continue;
    }
    let target = address.slice(base.length);
    if (!target || target.endsWith('/')) target += 'index.html';
    const found = servedAs(target) ?? (jekyll && target.endsWith('index.html') ? ['index.md', 'README.md'].map(name => target.slice(0, -10) + name).find(path => files.has(path)) : undefined);
    if (!found) {
      const sameLetters = byCase.get(target.toLowerCase()) ?? byCase.get(target.toLowerCase() + '/index.html');
      if (sameLetters) add('wrong-case', source, item, {target, hint: sameLetters});
      else add('missing-file', source, item, {target, hint: !pages && files.has(target + '.html') ? target + '.html' : similarFile(target, all, byName) ?? ''});
      continue;
    }
    if (tracked && !tracked.has(found)) {
      const inGit = trackedByCase.get(found.toLowerCase());
      add(inGit ? 'wrong-case' : 'not-in-git', source, item, {target: found, hint: inGit ?? ''});
      continue;
    }
    if (jekyll && found.split('/').some(hidden)) { add('hidden-by-jekyll', source, item, {target: found}); continue; }
    if (url.hash.length > 1 && ids.has(found)) {
      let id;
      try { id = decodeURIComponent(url.hash.slice(1)); } catch { add('bad-anchor', source, item); continue; }
      const known = ids.get(found);
      if (id.startsWith(':~:') || !strictTop && id.toLowerCase() === 'top' || known.has(id)) continue;
      add('missing-anchor', source, item, {target: id, hint: closest(id, known)});
    }
  }
  const order = Object.keys(KINDS);
  issues.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.file.localeCompare(b.file, 'en') || a.line - b.line || a.column - b.column);
  return {...stats, issues, errors: issues.filter(issue => issue.severity === 'error').length, warnings: issues.filter(issue => issue.severity === 'warning').length};
}
