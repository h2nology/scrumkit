// The project language (`language` in scrum/config.json) and the reminder the hooks give the agent.
// Everything the plugin feeds the agent (skills, hook messages, CLI output) is English, which pulls the
// agent's replies toward English; the hooks restate the language so it does not drift.
import { readConfig } from './store.mjs';

export function projectLanguage(root) {
  const lang = readConfig(root)?.language;
  return typeof lang === 'string' && lang.trim() ? lang.trim() : null;
}

/** An English name for a language tag, such as "Chinese (China)" for zh-CN; the tag itself when unknown. */
export function languageName(tag) {
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(tag);
    if (name && name !== tag) return `${name} (${tag})`;
  } catch {
    // not a valid language tag: fall through and use it as written
  }
  return tag;
}

/** The reminder, or null when no language is set or it is English (the agent already answers in English). */
export function languageDirective(root) {
  const lang = projectLanguage(root);
  if (!lang || /^en\b/i.test(lang)) return null;
  return (
    `Project language: ${languageName(lang)}, from \`language\` in scrum/config.json. ` +
    'Always reply to the user in this language, and write the documents under scrum/ in it, even though the plugin\'s skills, hook messages and command output are in English. ' +
    'Code identifiers and Gherkin keywords stay in English.'
  );
}

/** Append the reminder to text the agent will read (a hook's block reason, for example). */
export function withLanguage(root, text) {
  const d = languageDirective(root);
  return d ? `${text}\n\n${d}` : text;
}

/** The languages the plugin ships ready-made texts in: the setup Stories (templates/setup) and the DoR / DoD (templates/governance). */
export const PRESET_LANGUAGES = ['en', 'ja', 'zh-CN'];

/**
 * The one of them to use for a project language: `ja-JP` gets ja, and `zh` and Simplified Chinese get zh-CN.
 * English for every other language, Traditional Chinese included.
 */
export function presetLanguage(tag) {
  const t = String(tag ?? '').trim().toLowerCase().replaceAll('_', '-');
  if (/^ja(-|$)/.test(t)) return 'ja';
  if (/^zh($|-hans(-|$)|-cn$|-sg$)/.test(t)) return 'zh-CN';
  return 'en';
}
