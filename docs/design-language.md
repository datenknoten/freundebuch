# Design Language

This guide says what the app should feel like and why. The code holds the values: the tokens in [`app.css`](../apps/frontend/src/app.css) and the recipes in [`ui/`](../apps/frontend/src/lib/components/ui/). [`source-conventions.test.ts`](../apps/frontend/src/source-conventions.test.ts) checks many of the rules below.

## North star

Freundebuch is a place you tend, not a database you query: "a garden almanac", a warm, attentive notebook. Density is low and calm: soft white cards on a near-white ground, gently rounded corners, a quiet shadow. The common path stays obvious, and advanced features are disclosed progressively. The voice is that of a helpful friend who knows their stuff (see [brand.md](./brand.md)).

Warmth comes from the serif body text, the condensed headings and generous space, never from decoration for its own sake.

Rejected looks:

- **CRM and sales tools**: dense data grids, pipeline metrics, lead language
- **Cold enterprise SaaS**: clinical language, dashboard-metric templates
- **Social feeds**: follower counts, engagement bait
- **Generic AI slop**: identical icon-heading-text card grids, gray text on tinted near-white, tiny tracked uppercase eyebrows on every section, gradient text, decorative glassmorphism

## Colour

**Forest means act or active.** Use it for primary actions, the current navigation item, links and page headings, not to paint decorative surfaces.

- **forest / forest-light / forest-dark**: hover lightens, pressed darkens.
- **sage**: avatar initials only. It carries no interactive meaning. The secondary button is outlined grey, because two filled greens read as two primary actions.
- **amber-warm**: "needs attention soon", such as a birthday within a week. Deliberately rare: if two things on a screen are amber, neither is urgent.
- **Neutrals**: Tailwind's gray scale. Running text is `gray-700` or darker; `gray-500` is for hints and metadata only.
- **Semantic**: success `green-600`, error `red-600`, warning `amber-600`, info `blue-600`.

Data palettes (relationship categories) may use sage and amber; they live in [`relationship-categories.ts`](../apps/frontend/src/lib/utils/relationship-categories.ts).

## Typography

- **Headings**: Yanone Kaffeesatz (`font-heading`) at its regular weight. The typeface is condensed, and bold looks cramped, so no heading carries `font-bold`.
- **Body**: Merriweather (`font-body`). The serif is the warmth; do not switch body text to the heading face for "cleanliness".
- **Code**: `font-mono`.

Heading styles come from `HEADING_CLASSES` in [`ui/heading-classes.ts`](../apps/frontend/src/lib/components/ui/heading-classes.ts). The logged-out landing hero keeps `text-6xl` as the single exception.

Both fonts are self-hosted `woff2` files in `apps/frontend/static/fonts/`, so the app makes no request to a font service.

## Layout

Pages never pick their own container. `ui/PageShell.svelte` owns the width (by page kind), the white surface, the back link, the `h1` and the actions row. The navigation bar is fixed, `--nav-h` tall, and `NavBar.svelte` renders the spacer, so no page declares `min-h-screen`.

## Surfaces and radius

`SURFACE_CLASSES` in `ui/surface-classes.ts` is the full set of surfaces. Radius encodes hierarchy: `rounded-lg` for controls, cards and rows, `rounded-xl` for page surfaces and modals, `rounded-t-2xl` for bottom sheets, `rounded-full` for chips, avatars and the floating action button. Section headers are tinted (`bg-forest/10 text-forest`), never filled.

Z-index uses the named layers in `app.css`, as in `z-(--z-nav)`; never a number. Native `<dialog>` modals are outside the scale, because `showModal()` puts them in the top layer.

## Interaction

- **Focus** is keyboard only: `FOCUS_RING` from `ui/focus-ring.ts`, or the ring built into `FORM_CLASSES` for text inputs.
- Anything clickable is a real `<button>` or `<a>`.
- **Transitions** name their properties (`transition-colors` by default); never `transition-all`.
- `prefers-reduced-motion` is honoured globally in `app.css`.

## Components

Everything here is a component, not a class string to copy. Each lives in `apps/frontend/src/lib/components/ui/`, and you import it from its own module.

- **`Button.svelte`**: variants come from `BUTTON_VARIANTS` in `button-classes.ts`. `caution` is for reversible but disruptive actions. A loading button never swaps its label. Extra classes are for layout only; a colour that fights a variant means a variant is missing. `buttonClasses()` serves the rare element that is neither `<button>` nor `<a>`.
- **`FormInput`, `FormSelect`, `FormTextarea`, `FormCheckbox`**: own the label, the markers, the helper line and the error line. A control inside a composite widget stays a raw element with `FORM_CLASSES`.
- **`Modal.svelte`, `ConfirmDialog.svelte`**: native `<dialog>`, which gives the focus trap, Escape and an inert background. Because the platform owns Escape, the keyboard shortcut guard must never call `preventDefault()` on it while a modal is open. Every destructive action goes through `ConfirmDialog`, which names the item, says that the action cannot be undone, and stays open with the reason when the request fails.
- **`Spinner.svelte`, `EmptyState.svelte`**: nothing draws its own loading ring or "nothing here" block.
- **`Fab.svelte`**: one per page.
- **`SearchInput.svelte`**: the search field of every list page.
- **`dirty-tracker.svelte.ts`**: unsaved-changes tracking; no hand-rolled "skip the first run" guard.
- **Recipes**: `CHIP_CLASSES`, `LINK_CLASSES`, `CODE_CLASSES` (with `kbd` and `kbdDanger`), `HEADING_CLASSES`, `FORM_CLASSES`, `SURFACE_CLASSES`, `FOCUS_RING`.

Components that know about app concepts live one level up, in `lib/components/`: `AlertBanner`, `TabNav`, `KeyboardHintBadge`, `LegalLinks`.

**Feedback is inline.** There is no toast system. Errors and confirmations render where they happen, through `AlertBanner.svelte`, which carries a coloured left border per variant and the right role. The one floating surface is the keyboard shortcut hint.

A friend's or collective's sub-resources render through `lib/components/subresources/SubresourceSection.svelte`, driven by a descriptor. Empty sections stay hidden.

Categorical palettes (relationship categories, collective types) are data colours, not brand colours.

## Iconography

Heroicons through `svelte-heros-v2`, never inline SVG. Import each icon from its own module:

```svelte
<script lang="ts">
import UserCircle from 'svelte-heros-v2/UserCircle.svelte';
</script>

<UserCircle class="w-5 h-5 text-gray-600" strokeWidth="2" />
```

Sizes: `w-4 h-4` in buttons, rows and chips; `w-5 h-5` in headings and navigation; `w-6 h-6` on the floating action button and sheet entries; `w-12 h-12` in empty states. Decorative icons are `text-gray-400`, active or branded ones `text-forest`, and icons in buttons inherit `currentColor`.

## Accessibility

- WCAG 2.1 AA: 4.5:1 for normal text, 3:1 for large text.
- Icons that carry meaning have a translated `aria-label`.
- The viewport allows zoom.
- Mobile first. Check heading copy at every breakpoint for overflow.
- A single light theme with `color-scheme: light`; there is no dark mode.
