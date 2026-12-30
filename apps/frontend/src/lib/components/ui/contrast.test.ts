/**
 * Every text on a filled background reaches the WCAG AA ratio of 4.5:1.
 *
 * The colours come from the `@theme` blocks of app.css and of Tailwind itself, so a changed
 * token is measured again.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import friendAvatar from '$lib/components/friends/FriendAvatar.svelte?raw';
import userAvatar from '$lib/components/UserAvatar.svelte?raw';
import { type ButtonVariant, buttonClasses } from './button-classes.js';

const AA_NORMAL_TEXT = 4.5;

function readText(path: string) {
  return readFileSync(path, 'utf-8');
}

// Read from disk: Vitest empties CSS imports, and Tailwind's theme lies outside the Vite root.
const themeCss = [
  'src/app.css',
  createRequire(`${process.cwd()}/package.json`).resolve('tailwindcss/theme.css'),
]
  .map(readText)
  .join('\n');

const FILLED_VARIANTS: ButtonVariant[] = ['primary', 'danger', 'caution'];

function fallbackClasses(source: string) {
  return /class="([^"]*\bbg-sage\b[^"]*)"/.exec(source)?.[1] ?? '';
}

/** Name and class string of every text that sits on a filled background. */
const TEXT_ON_BACKGROUND: [string, string][] = [
  ['UserAvatar fallback', fallbackClasses(userAvatar)],
  ['FriendAvatar fallback', fallbackClasses(friendAvatar)],
  ...FILLED_VARIANTS.flatMap(variantStates),
];

/** The resting classes and, when the background changes on hover, the hover classes. */
function variantStates(variant: ButtonVariant) {
  const classes = buttonClasses(variant);
  const hover = / hover:(bg-[\w-]+)/.exec(classes)?.[1] ?? '';
  const states: [string, string][] = [
    [`${variant} button`, classes],
    [`hovered ${variant} button`, `${classes.replaceAll(/(?<= )bg-[\w-]+/g, '')} ${hover}`],
  ];
  return states;
}

function linearChannel(value: number) {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function fromHex(hex: string) {
  const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
  return [0, 2, 4].map((at) => linearChannel(Number.parseInt(full.slice(at, at + 2), 16) / 255));
}

/** OKLCH to linear sRGB, after https://bottosson.github.io/posts/oklab/ */
function fromOklch(lightness: number, chroma: number, hue: number) {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((channel) => Math.min(1, Math.max(0, channel)));
}

function rgbOf(token: string) {
  const value = new RegExp(`--color-${token}:\\s*([^;]+);`).exec(themeCss)?.[1];
  const hex = /^#([0-9a-f]+)$/i.exec(value ?? '')?.[1];
  if (hex !== undefined) {
    return fromHex(hex);
  }
  const [lightness, chroma, hue] = [...(value ?? '').matchAll(/[\d.]+/g)].map(Number);
  expect(value, `no colour token ${token}`).toMatch(/^oklch\(/);
  return fromOklch((lightness ?? 0) / 100, chroma ?? 0, hue ?? 0);
}

function luminance(token: string) {
  const [r = 0, g = 0, b = 0] = rgbOf(token);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function colorToken(classes: string, utility: 'text' | 'bg') {
  const pattern = new RegExp(
    `(?<![\\w:-])${utility}-(white|[a-z]+-\\d+|sage|forest[\\w-]*)(?![\\w/-])`,
  );
  return pattern.exec(classes)?.[1] ?? `${utility}-missing`;
}

function contrast(classes: string) {
  const [light, dark] = [
    luminance(colorToken(classes, 'text')),
    luminance(colorToken(classes, 'bg')),
  ].toSorted((one, other) => other - one);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

describe('text contrast', () => {
  it.each(TEXT_ON_BACKGROUND)('%s reaches 4.5:1', (_name, classes) => {
    expect(contrast(classes), classes).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
  });
});
