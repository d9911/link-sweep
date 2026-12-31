import messages from './messages.mjs';
// Tool metadata is authored in Russian; preserve its source until the UI sets a locale.
let language = 'ru';
const TRANSLATIONS = ['en', 'es', 'zh', 'ja', 'ko', 'pt'];
export function setLanguage(value) {language = value === 'ru' || TRANSLATIONS.includes(value) ? value : 'en';}
export function tr(source) {return language === 'ru' ? source : messages[source]?.[TRANSLATIONS.indexOf(language)] ?? messages[source]?.[0] ?? source;}
export function msg(strings, ...values) {
  const source = strings.reduce((text, part, i) => text + part + (i < values.length ? '{' + i + '}' : ''), '');
  return tr(source).replace(/\{(\d+)\}/g, (match, index) => index < values.length ? String(values[index]) : match);
}
