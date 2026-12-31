// Draws the grouped report. Everything is added as text, never as HTML.
const element = (name, className, text) => {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const SHOWN = 200;
const LINKS = 24;

/** The site as a chain: the share of torn links equals the share of problems. Decoration, the numbers say the same. */
function chain([, [checked], [errors], [warnings]]) {
  const total = Math.max(checked, errors + warnings, 1), length = Math.min(LINKS, total);
  const share = count => count && Math.max(1, Math.round(count / total * length));
  const torn = Math.min(share(errors), length), weak = Math.min(share(warnings), length - torn);
  const row = element('div', 'chain');
  row.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < length; i++) row.append(element('i', i < torn ? 'error' : i < torn + weak ? 'warning' : ''));
  return row;
}

export function renderReport(target, report, moreText) {
  const numbers = element('dl', 'numbers');
  report.numbers.forEach(([value, label], index) => {
    const box = element('div', value ? ['', '', 'error', 'warning'][index] : '');
    box.append(element('dt', '', label), element('dd', '', String(value)));
    numbers.append(box);
  });
  target.append(numbers, chain(report.numbers));
  if (!report.groups.length) target.append(element('p', 'clean', report.clean));
  for (const group of report.groups) {
    const details = element('details', 'reason ' + group.severity);
    details.open = true;
    const summary = element('summary');
    summary.append(element('span', '', group.title), element('b', '', String(group.items.length)));
    const list = element('ul');
    for (const item of group.items.slice(0, SHOWN)) {
      const row = element('li');
      if (item.link) row.append(element('code', '', item.link));
      if (item.place) row.append(element('small', '', item.place));
      row.append(element('span', '', item.reason));
      if (item.suggestion) row.append(element('strong', '', item.suggestion));
      list.append(row);
    }
    details.append(summary, element('p', '', group.advice), list);
    if (group.items.length > SHOWN) details.append(element('p', '', moreText));
    target.append(details);
  }
}
