// Finds links, ids and their positions in HTML, CSS and web manifests. No DOM: the same code runs in the browser and in Node.js.
const NAMED = {amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: '\u00a0'};
const codePoint = (number, source) => number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : source;

export function decodeEntities(text) {
  return text.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|quot|apos|lt|gt|nbsp));/gi, (source, hex, decimal, name) =>
    hex ? codePoint(parseInt(hex, 16), source) : decimal ? codePoint(Number(decimal), source) : NAMED[name.toLowerCase()]);
}

const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title']);
const LINK_ATTRIBUTES = new Set(['href', 'src', 'poster', 'xlink:href']);
const SPACE = /[\s/]/;

/** Walks over the tags. A `>` inside quotes, comments and the text of scripts do not break the order. */
export function* tags(html) {
  let at = 0;
  while ((at = html.indexOf('<', at)) !== -1) {
    if (html.startsWith('<!--', at)) {
      const end = html.indexOf('-->', at + 4);
      if (end === -1) return;
      at = end + 3;
      continue;
    }
    const name = /^<([a-z][^\s/>]*)/i.exec(html.slice(at, at + 80))?.[1].toLowerCase();
    if (!name) { at++; continue; }
    const attributes = [];
    let i = at + 1 + name.length;
    while (i < html.length && html[i] !== '>') {
      if (SPACE.test(html[i])) { i++; continue; }
      const start = i;
      while (i < html.length && !/[\s/>=]/.test(html[i])) i++;
      if (i === start) { i++; continue; }
      const key = html.slice(start, i).toLowerCase();
      let next = i;
      while (/\s/.test(html[next] ?? '')) next++;
      if (html[next] !== '=') { attributes.push({key, value: '', index: start}); continue; }
      i = next + 1;
      while (/\s/.test(html[i] ?? '')) i++;
      const quote = html[i] === '"' || html[i] === "'" ? html[i++] : '';
      const from = i;
      if (quote) { i = html.indexOf(quote, i); if (i === -1) i = html.length; }
      else while (i < html.length && !/[\s>]/.test(html[i])) i++;
      attributes.push({key, value: decodeEntities(html.slice(from, i)), index: from});
      if (quote) i++;
    }
    const tag = {name, attributes, index: at, text: '', textIndex: i + 1};
    at = i + 1;
    if (RAW_TEXT.has(name)) {
      const close = new RegExp(`</${name}[\\s/>]`, 'gi');
      close.lastIndex = at;
      const end = close.exec(html)?.index ?? html.length;
      tag.text = html.slice(at, end);
      at = end;
    }
    yield tag;
  }
}

/** `a.png 1x, b.png 2x` → the addresses. A comma inside an address (`data:`) is kept. */
export function parseSrcset(value) {
  const links = [];
  const pattern = /[\s,]*(\S+)([^,]*)/g;
  for (let match; (match = pattern.exec(value)) && match[1];) {
    const link = match[1].replace(/,+$/, '');
    if (link) links.push({link, offset: match.index + match[0].indexOf(match[1])});
    if (match[1].endsWith(',')) pattern.lastIndex = match.index + match[0].indexOf(match[1]) + match[1].length;
  }
  return links;
}

/** url(…) and @import in CSS. */
export function scanCss(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, comment => comment.replace(/[^\n]/g, ' '));
  const links = [];
  const pattern = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s"')]+))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')/gi;
  for (const match of clean.matchAll(pattern)) {
    const link = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? match[5]).trim();
    if (link && !link.startsWith('#')) links.push({link, index: match.index});
  }
  return links;
}

/** Icons, screenshots, shortcuts and the start page of a web manifest. */
export function scanManifest(text) {
  const manifest = JSON.parse(text.replace(/^\uFEFF/, ''));
  const images = [manifest, ...(manifest.shortcuts ?? [])].flatMap(item => [...(item.icons ?? []), ...(item.screenshots ?? [])]).map(image => image?.src);
  const pages = [manifest.start_url, ...(manifest.shortcuts ?? []).map(item => item?.url)];
  return [...images, ...pages].filter(link => typeof link === 'string' && link)
    .map(link => {
      const value = JSON.stringify(link);
      const field = new RegExp('"(?:src|start_url|url)"\\s*:\\s*' + value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).exec(text);
      return {link, index: field ? field.index + field[0].length - value.length : 0};
    });
}

export function scanHtml(html) {
  const links = [], ids = new Set();
  let base = null, source = null;
  for (const tag of tags(html)) {
    const get = key => tag.attributes.find(attribute => attribute.key === key)?.value;
    const id = get('id'), name = get('name');
    if (id) ids.add(id);
    if (tag.name === 'a' && name) ids.add(name);
    if (tag.name === 'base' && get('href') !== undefined) { base = {link: get('href'), index: tag.index}; continue; }
    if (tag.name === 'meta' && get('http-equiv')?.toLowerCase() === 'refresh') {
      const link = /url\s*=\s*['"]?([^'"]+)/i.exec(get('content') ?? '')?.[1].trim();
      if (link) links.push({link, index: tag.index});
    }
    // A browser cannot run these files: the page belongs to the sources, not to the finished site.
    if (tag.name === 'script' && !source && /\.(?:tsx?|jsx|vue|svelte)(?:[?#]|$)/i.test(get('src') ?? '')) source = {link: get('src'), index: tag.index};
    if (tag.name === 'style') for (const found of scanCss(tag.text)) links.push({link: found.link, index: tag.textIndex + found.index});
    for (const {key, value, index} of tag.attributes) {
      if (LINK_ATTRIBUTES.has(key) || key === 'data' && tag.name === 'object') links.push({link: value.trim(), index});
      else if (key === 'srcset' || key === 'imagesrcset') for (const item of parseSrcset(value)) links.push({link: item.link, index: index + item.offset});
      else if (key === 'style') for (const found of scanCss(value)) links.push({link: found.link, index: index + found.index});
    }
  }
  return {links: links.filter(item => item.link), ids, base, source};
}

/** Turns an offset into a line and a column, both from 1. */
export function locator(text) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return index => {
    let low = 0, high = starts.length - 1;
    while (low < high) { const middle = (low + high + 1) >> 1; if (starts[middle] <= index) low = middle; else high = middle - 1; }
    return {line: low + 1, column: index - starts[low] + 1};
  };
}
