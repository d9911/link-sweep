(() => {
  const hosted = location.protocol.startsWith('http'); // the page is on a web server: no local start is needed
  const $ = id => document.getElementById(id);
  const all = selector => document.querySelectorAll(selector);
  const picker = $('language');

  // Each mistake: the line in the code, its corrected form, the address on the server before and after.
  const cases = [
    {wrong: '<img src="Logo.PNG">', right: '<img src="logo.png">', local: ['Logo.PNG', 'logo.png'], server: ['project/Logo.PNG', 'project/logo.png']},
    {wrong: '<a href="/prices.html">', right: '<a href="prices.html">', local: ['prices.html', 'prices.html'], server: ['prices.html', 'project/prices.html']},
    {wrong: '<script src="_app.js">', right: '.nojekyll', local: ['_app.js', '_app.js'], server: ['project/_app.js', 'project/_app.js']},
    {wrong: '.gitignore: icons/', right: '.gitignore:', local: ['icons/a.png', 'icons/a.png'], server: ['project/icons/a.png', 'project/icons/a.png']},
  ];
  let current = 0, fixed = true; // the page opens with a whole chain, then the link breaks once

  const chain = window.createChain($('chain'));
  if (!chain) $('stage').classList.add('flat');

  const tabs = cases.map((_, index) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.addEventListener('click', () => { current = index; fixed = false; paint(); });
    $('tabs').append(tab);
    return tab;
  });

  function paint() {
    const words = window.texts[picker.value], item = cases[current], state = fixed ? 1 : 0;
    tabs.forEach((tab, index) => { tab.textContent = words.names[index]; tab.setAttribute('aria-pressed', String(index === current)); });
    $('local-address').textContent = 'localhost:5500/' + item.local[state];
    $('server-address').textContent = 'name.github.io/' + item.server[state];
    $('answer').textContent = fixed ? words.opens : words.missing;
    $('code').textContent = fixed ? item.right : item.wrong;
    $('why').textContent = (fixed ? words.fixed : words.why)[current];
    $('fix').textContent = fixed ? words.undo : words.fix;
    $('stage').dataset.state = fixed ? 'whole' : 'broken';
    chain?.setBroken(!fixed);
  }

  function show(language) {
    const words = window.texts[language];
    picker.value = language;
    document.documentElement.lang = language;
    for (const node of all('[data-t]')) node.textContent = words[node.dataset.t];
    for (const node of all('[data-label]')) node.setAttribute('aria-label', words[node.dataset.label]);
    for (const node of all('[data-alt]')) node.alt = words[node.dataset.alt];
    picker.setAttribute('aria-label', words.language);
    $('readme').href = 'https://github.com/d9911/link-sweep' + (language === 'en' ? '#readme' : `/blob/main/docs/README.${language}.md`);
    paint();
  }

  for (const node of all('[data-open]')) node.hidden = !hosted;
  for (const node of all('[data-start]')) node.hidden = hosted;
  for (const button of all('[data-copy]')) button.addEventListener('click', async () => {
    const label = () => window.texts[picker.value];
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = label().copied;
      setTimeout(() => { button.textContent = label().copy; }, 1800);
    } catch { getSelection().selectAllChildren(button.previousElementSibling); }
  });
  $('fix').addEventListener('click', () => { fixed = !fixed; paint(); });
  addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' && scrollY < innerHeight) chain?.look(event.clientX / innerWidth - 0.5, event.clientY / innerHeight - 0.5);
  }, {passive: true});
  picker.addEventListener('change', () => show(picker.value));

  show((navigator.languages || []).map(tag => tag.slice(0, 2)).find(tag => window.texts[tag]) || 'en');
  setTimeout(() => { if (fixed && current === 0) { fixed = false; paint(); } }, 700);
})();
