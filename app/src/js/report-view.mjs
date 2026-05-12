// Draws the grouped report. Everything is added as text, never as HTML.
const element = (name, className, text) => {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const SHOWN = 200;

export function renderReport(target, report, moreText) {
  const numbers = element('dl', 'numbers');
  for (const [value, label] of report.numbers) {
    const box = element('div');
    box.append(element('dt', '', label), element('dd', '', String(value)));
    numbers.append(box);
  }
  target.append(numbers);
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
      row.append(element('span', '', item.reason));
      if (item.suggestion) row.append(element('strong', '', item.suggestion));
      if (item.place) row.append(element('small', '', item.place));
      list.append(row);
    }
    details.append(summary, element('p', '', group.advice), list);
    if (group.items.length > SHOWN) details.append(element('p', '', moreText));
    target.append(details);
  }
}
