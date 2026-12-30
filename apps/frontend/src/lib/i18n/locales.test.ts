import { describe, expect, it } from 'vitest';
import de from '$lib/i18n/locales/de.json';
import en from '$lib/i18n/locales/en.json';

/** Words that make the friendship book sound like a CRM; whole words, any case. */
const BANNED_EN = [
  'contact',
  'contacts',
  'crm',
  'lead',
  'leads',
  'prospect',
  'interaction',
  'interactions',
  'touchpoint',
  'pipeline',
  'engagement',
  'user',
  'users',
  'database',
];

const BANNED_DE = [
  'kontakt',
  'kontakte',
  'interaktion',
  'interaktionen',
  'benutzer',
  'benutzer-id',
  'datenbank',
];

/** Keys where a banned term is the right word, as `<language>:<key>`. */
const TERM_ALLOWED_KEYS: Record<string, string> = {
  'en:profile.carddav.fields.userName': 'field label of the macOS CardDAV account dialog',
  'en:profile.carddav.fields.user': 'field label of the iOS CardDAV account dialog',
  'en:profile.carddav.steps.ios.1': 'name of the iOS Contacts settings menu',
  'en:profile.carddav.steps.macos.3': 'name of the macOS "Contacts Account" menu entry',
  'de:profile.carddav.fields.user': 'field label of the iOS CardDAV account dialog',
  'de:profile.carddav.steps.ios.1': 'name of the iOS Kontakte settings menu',
  'de:profile.carddav.steps.macos.3': 'name of the macOS "Kontakte-Account" menu entry',
  'de:home.hero.description': 'idiom "in Kontakt bleiben" (to stay in touch)',
  'de:home.features.stayInTouch.title': 'idiom "In Kontakt bleiben" (stay in touch)',
};

function flatten(node: object, prefix: string) {
  const leaves: [string, string][] = [];
  for (const [name, value] of Object.entries(node)) {
    const key = `${prefix}${name}`;
    if (typeof value === 'string') {
      leaves.push([key, value]);
    } else {
      leaves.push(...flatten(value as object, `${key}.`));
    }
  }
  return leaves;
}

const english = new Map(flatten(en, ''));
const german = new Map(flatten(de, ''));

function placeholders(value: string) {
  return (value.match(/\{\{[^}]+\}\}/g) ?? []).toSorted();
}

function bannedPattern(terms: string[]) {
  // `\b` treats umlauts as separators, so letters are matched by property.
  return new RegExp(`(?<![\\p{L}\\p{N}])(${terms.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
}

function bannedUses(language: string, bundle: Map<string, string>, terms: string[]) {
  const pattern = bannedPattern(terms);
  return [...bundle]
    .filter(([, value]) => pattern.test(value) === true)
    .map(([key, value]) => ({ id: `${language}:${key}`, value }));
}

const uses = [...bannedUses('en', english, BANNED_EN), ...bannedUses('de', german, BANNED_DE)];

describe('locale bundles', () => {
  it('hold the same keys', () => {
    expect([...english.keys()].filter((key) => german.has(key) === false)).toEqual([]);
    expect([...german.keys()].filter((key) => english.has(key) === false)).toEqual([]);
  });

  it('use the same placeholders per key', () => {
    const mismatched = [...english].filter(
      ([key, value]) =>
        placeholders(value).join() !== placeholders(german.get(key) ?? value).join(),
    );

    expect(mismatched.map(([key]) => key)).toEqual([]);
  });

  it('have no empty value', () => {
    const empty = [...english, ...german].filter(([, value]) => value.trim() === '');

    expect(empty.map(([key]) => key)).toEqual([]);
  });

  it('avoid CRM words (say friend, encounter, you, your Freundebuch)', () => {
    expect(uses.filter((use) => TERM_ALLOWED_KEYS[use.id] === undefined)).toEqual([]);
  });

  it('list no allowed key that no longer uses a banned term', () => {
    const used = new Set(uses.map((use) => use.id));

    expect(Object.keys(TERM_ALLOWED_KEYS).filter((id) => used.has(id) === false)).toEqual([]);
  });
});
