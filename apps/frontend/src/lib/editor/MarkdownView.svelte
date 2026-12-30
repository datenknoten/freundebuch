<script lang="ts" module>
import DOMPurify from 'isomorphic-dompurify';
import MarkdownIt from 'markdown-it';

const md = new MarkdownIt({ html: false, linkify: true, breaks: true });
// No images: a note rendering `![](https://tracker/x.png)` would fire an
// external request on view, leaking the reader's IP. Disable at the parser
// (markers render as inert text) and forbid <img> at sanitize time.
md.disable('image');

// In-app route prefixes that should stay in-tab so SvelteKit's client router
// can take the click (no full reload, no new tab). Matches the allowlist in
// MarkdownEditor.svelte; `@`-mentions insert paths under these prefixes.
const APP_ROUTE_PREFIXES = ['/friends/', '/collectives/', '/encounters/', '/circles'];
function isAppRoute(href: string) {
  // markdown-it linkifies bare URLs to absolute hrefs; `[text](path)` keeps
  // the raw path. Only path-relative hrefs can be app routes here — absolute
  // URLs would have to match origin at click time, which we can't know at
  // render time. Mentions always insert `/…` paths, so this covers them.
  if (href.startsWith('/') === false) {
    return false;
  }
  return APP_ROUTE_PREFIXES.some((p) => href.startsWith(p));
}

// Harden every rendered link at render time (this markdown-it instance is
// module-local, so this is scoped to encounter notes — unlike a global
// DOMPurify.addHook, which would mutate every sanitize() call in the app).
// Covers both `[text](url)` links and linkified bare URLs.
type RenderRule = NonNullable<typeof md.renderer.rules.link_open>;

function renderTokenDefault(...[tokens, idx, options, _env, self]: Parameters<RenderRule>) {
  return self.renderToken(tokens, idx, options);
}

const defaultLinkOpen = md.renderer.rules.link_open ?? renderTokenDefault;

function hardenLinkOpen(...[tokens, idx, options, env, self]: Parameters<RenderRule>) {
  const token = tokens[idx];
  const href = token?.attrGet('href') ?? '';
  if (isAppRoute(href) === true) {
    // App-route link (e.g. an `@`-mention target) — no `target="_blank"`, so
    // SvelteKit's same-origin click interception routes it through the
    // client-side router instead of opening a new tab.
    token?.attrSet('rel', 'noopener');
  } else {
    token?.attrSet('target', '_blank');
    token?.attrSet('rel', 'noopener noreferrer nofollow');
  }
  return defaultLinkOpen(tokens, idx, options, env, self);
}
md.renderer.rules.link_open = hardenLinkOpen;

export function renderMarkdown(source: string) {
  // html:false already neutralizes raw HTML; DOMPurify is the belt to that
  // suspenders, and the only thing standing between note text and the DOM.
  // FORBID_TAGS img backstops the parser-level image disable above;
  // ADD_ATTR keeps the target/rel that markdown-it added on links.
  return DOMPurify.sanitize(md.render(source ?? ''), {
    FORBID_TAGS: ['img'],
    ADD_ATTR: ['target', 'rel'],
  });
}
</script>

<script lang="ts">
interface Props {
  /** Raw markdown to render read-only. */
  source?: string;
}

let { source = '' }: Props = $props();

let html = $derived(renderMarkdown(source));
</script>

<div class="fb-md-view">
  <!-- html is sanitized in renderMarkdown (markdown-it html:false + DOMPurify). -->
  {@html html}
</div>

<style>
/* Tailwind's preflight strips default element styling, so the rendered
 * markdown needs its own typography. Tokens match the rest of the app
 * (Merriweather body, Yanone headings, forest links). :global because the
 * markup arrives via {@html}. */
.fb-md-view {
  font-family: var(--font-body);
  color: #374151;
  line-height: 1.7;
}
.fb-md-view :global(h1),
.fb-md-view :global(h2),
.fb-md-view :global(h3),
.fb-md-view :global(h4),
.fb-md-view :global(h5),
.fb-md-view :global(h6) {
  font-family: var(--font-heading);
  color: #111827;
  font-weight: 700;
  line-height: 1.3;
  margin: 0.75em 0 0.4em;
}
.fb-md-view :global(h1) { font-size: 1.5em; }
.fb-md-view :global(h2) { font-size: 1.3em; }
.fb-md-view :global(h3) { font-size: 1.15em; }
.fb-md-view :global(h4) { font-size: 1em; }
.fb-md-view :global(p) { margin: 0.5em 0; }
/* Trim only the outer block's leading/trailing margin — direct children
 * (`>`) so nested first/last items (e.g. a list's first <li>) keep theirs. */
.fb-md-view > :global(:first-child) { margin-top: 0; }
.fb-md-view > :global(:last-child) { margin-bottom: 0; }
.fb-md-view :global(a) {
  color: var(--color-forest);
  text-decoration: underline;
  overflow-wrap: anywhere;
}
.fb-md-view :global(a:hover) { color: var(--color-forest-light); }

/* Entity-kind indicator on rendered `@`-mention links so the reader can tell
 * at a glance whether `[Anja](/friends/…)` points to a friend, a collective,
 * or an encounter. Pure CSS, keyed off the in-app route prefix, so it stays
 * locale-neutral and needs no markup change. `aria-hidden`-equivalent: the
 * emoji is decorative noise to screen readers, so wrap it in a way that
 * doesn't change the accessible name — `content: "…"` is announced, but the
 * URL + visible text already carry the meaning, so the redundancy is mild. */
.fb-md-view :global(a[href^="/friends/"])::before { content: "👤\00a0"; }
.fb-md-view :global(a[href^="/collectives/"])::before { content: "👥\00a0"; }
.fb-md-view :global(a[href^="/encounters/"])::before { content: "📅\00a0"; }
/* Slight nudge so the emoji doesn't underline alongside the link text. */
.fb-md-view :global(a[href^="/friends/"])::before,
.fb-md-view :global(a[href^="/collectives/"])::before,
.fb-md-view :global(a[href^="/encounters/"])::before {
  text-decoration: none;
  display: inline-block;
}
.fb-md-view :global(strong) { font-weight: 700; }
.fb-md-view :global(em) { font-style: italic; }
.fb-md-view :global(ul),
.fb-md-view :global(ol) {
  margin: 0.5em 0;
  padding-left: 1.5em;
}
.fb-md-view :global(ul) { list-style: disc; }
.fb-md-view :global(ol) { list-style: decimal; }
.fb-md-view :global(li) { margin: 0.2em 0; }
.fb-md-view :global(blockquote) {
  margin: 0.5em 0;
  padding-left: 0.75em;
  border-left: 3px solid var(--color-sage);
  color: #6b7280;
}
.fb-md-view :global(code) {
  font-family: ui-monospace, "SF Mono", Menlo, monospace;
  font-size: 0.875em;
  background: #f3f4f6;
  padding: 0.1em 0.3em;
  border-radius: 0.25rem;
}
.fb-md-view :global(pre) {
  background: #f3f4f6;
  padding: 0.75em;
  border-radius: 0.5rem;
  overflow-x: auto;
}
.fb-md-view :global(pre code) {
  background: none;
  padding: 0;
}
.fb-md-view :global(hr) {
  border: none;
  border-top: 1px solid #d1d5db;
  margin: 1em 0;
}
</style>
