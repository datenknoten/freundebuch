# Frontend

- Build UI from `src/lib/components/ui/` and the recipes in its `*-classes.ts` files; read their JSDoc before you write a class string.
- A friend's or collective's CRUD section is a descriptor in `components/{friends,collectives}/subresource-descriptors.ts`, rendered by `SubresourceSection.svelte`. Add a descriptor, not a section component.
- Tests import helpers from `src/lib/test/` (`render.js`, `fetch-mock.js`, `fixtures.js`, `locale.js`, `i18n-key-mock.js`). To test wiring, mock i18n with `i18n-key-mock.js`; to test copy, call `await useLanguage('en')` and assert the real text.
