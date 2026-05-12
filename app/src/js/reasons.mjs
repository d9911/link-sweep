// Words for every kind of problem, one source for the page, the terminal and GitHub.
import {tr, msg} from './i18n.mjs';

export function kindTitle(kind) {
  return {
    'wrong-case': tr('Другой регистр букв'), 'outside-site': tr('Ссылка уводит из папки сайта'),
    'not-in-git': tr('Файл не добавлен в Git'), 'hidden-by-jekyll': tr('GitHub Pages не публикует этот файл'),
    'missing-file': tr('Файла нет'), 'bad-url': tr('Неправильный адрес'), 'not-built': tr('Это исходники, а не готовый сайт'), 'bad-manifest': tr('Манифест не читается'),
    'no-index': tr('Нет стартовой страницы'), 'missing-anchor': tr('Нет такого места на странице'),
    'bad-anchor': tr('Неправильный якорь'), 'base-tag': tr('Страница с <base> не проверена'),
  }[kind];
}

export function kindAdvice(kind) {
  return {
    'wrong-case': tr('В Windows и macOS такая ссылка обычно открывается, а на сервере с Linux даёт 404. Напишите имя точно как у файла.'),
    'outside-site': tr('Сайт лежит в папке, а ссылка начинается от корня домена. Уберите первую косую черту или добавьте имя папки.'),
    'not-in-git': tr('Файл есть на диске, но на GitHub не попадёт. Проверьте .gitignore и добавьте файл.'),
    'hidden-by-jekyll': tr('Имена с _, . или # пропускает Jekyll. Положите в корень сайта пустой файл .nojekyll.'),
    'missing-file': tr('Файла нет среди файлов сайта.'), 'bad-url': tr('Адрес невозможно разобрать.'),
    'not-built': tr('Браузер не запускает такие файлы, страница будет пустой. Соберите проект и публикуйте папку сборки, обычно dist или build.'),
    'bad-manifest': tr('Файл манифеста не является правильным JSON.'),
    'no-index': tr('В корне сайта нет index.html, поэтому вместо сайта откроется 404 или README.'),
    'missing-anchor': tr('Страница откроется, но не перейдёт к нужному месту.'), 'bad-anchor': tr('Часть после # невозможно разобрать.'),
    'base-tag': tr('Тег <base> меняет все адреса страницы, такие страницы пока не проверяются.'),
  }[kind];
}

/** One line about one link. */
export function reason(issue) {
  switch (issue.kind) {
    case 'missing-file': return tr('Файл отсутствует: ') + issue.target;
    case 'missing-anchor': return tr('Якорь отсутствует: ') + issue.target;
    case 'bad-url': return tr('Некорректный URL');
    case 'bad-anchor': return tr('Некорректный якорь');
    case 'wrong-case': return msg`Файл называется ${issue.hint}`;
    case 'outside-site': return msg`Адрес вне сайта: ${issue.target}`;
    case 'not-in-git': return msg`Нет в Git: ${issue.target}`;
    case 'hidden-by-jekyll': return msg`Не будет опубликован: ${issue.target}`;
    default: return kindTitle(issue.kind);
  }
}

export function suggestion(issue) {
  if (!issue.hint || issue.kind === 'wrong-case') return '';
  return msg`Возможно, нужно: ${issue.kind === 'missing-anchor' ? '#' + issue.hint : issue.hint}`;
}
