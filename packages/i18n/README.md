# @pintell/i18n

Message catalogues (uz, en, ru) for `apps/web` and `apps/console`, split by
namespace. English is canonical; Uzbek and Russian are type-checked against it,
so a missing, misspelled or extra key is a compile error.

## Namespaces

| Namespace   | Contents                                                                    |
| ----------- | --------------------------------------------------------------------------- |
| `common`    | Buttons, navigation, generic states, pagination, time left, theme, language |
| `errors`    | `code.<ERROR_CODE>` for every API error code, `field.<issue>`, `client.*`   |
| `enums`     | A label for every value of every enum in `@pintell/contracts`               |
| `countries` | Upstream vocabularies: countries, regions, notice types, methods, statuses  |

## Wiring next-intl

```ts
// i18n/request.ts
import { getMessages, isLocale, DEFAULT_LOCALE } from '@pintell/i18n';

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = requested !== undefined && isLocale(requested) ? requested : DEFAULT_LOCALE;
  return { locale, messages: getMessages(locale) };
});

// global.d.ts
import type { AppMessages, Locale } from '@pintell/i18n';
declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale;
    Messages: AppMessages;
  }
}
```

Client providers should receive only what they render:
`pickMessages(messages, ['common', 'errors'])`.

`AppMessages` has string leaves, not English literals: next-intl types
`messages` as a deep partial of `AppConfig['Messages']`, and literal English
leaves would reject the Uzbek and Russian catalogues. Keys are fully checked;
ICU arguments are kept identical across locales by the tests.

## Adding a namespace (`web-*`, `console-*`)

1. Create `src/messages/<namespace>/en.ts` exporting the canonical object
   `as const`. Keys are camelCase and grouped by screen element.
2. Create `uz.ts` and `ru.ts` next to it, each ending in
   `satisfies Messages<'<namespace>'>` (import the type from `../../canonical.js`).
3. Register the English object in `CANONICAL_MESSAGES` and `NAMESPACES`
   (`src/canonical.ts`), and the translations in `CATALOGUES` (`src/catalogues.ts`).
4. Keep every file under 300 lines. A large namespace is split into parts
   (`<part>.en.ts`, `<part>.uz.ts`, `<part>.ru.ts`) merged by its `en/uz/ru.ts`,
   as `enums` does; each part is checked with `LocaleMessages<typeof partEn>`.
5. Run `bun run test`: key parity, ICU placeholder parity, plural categories
   and Uzbek orthography are checked for every namespace automatically.

## Writing messages

- ICU MessageFormat: `{count, plural, one {# day left} other {# days left}}`.
  Russian plurals need `one`, `few`, `many` and `other`; Uzbek nouns do not
  inflect after numbers, so `{count, plural, other {# kun qoldi}}` is enough.
- Every locale must use exactly the arguments (and rich-text tags) of the
  English message.
- Uzbek Latin: `oʻ` and `gʻ` use U+02BB (ʻ), the tutuq belgisi uses U+02BC (ʼ):
  `Oʻzbekiston`, `eʼlon`. ASCII `'`, backticks and curly quotes are rejected.
- English uses the typographic apostrophe `’`: an ASCII `'` starts an ICU quote.
- No HTML in messages; use rich-text tags (`<b>…</b>`) with `t.rich`.

## Upstream values

Country names, notice types, procurement methods, statuses and document types
arrive from the banks in English. `upstreamValueKey(raw)` turns a value into
its key in the `countries` namespace (`"Kyrgyz Republic"` → `kyrgyz_republic`);
look it up with `t.has()` and show the raw value when it is not listed. Free
text (notice bodies, supplier names) is never translated.

## Dates

Browsers ship no Uzbek month names (`Intl` renders "2026 M07 30"). Use
`UZ_MONTHS`, `UZ_SHORT_MONTHS` or `uzMonthName(index, width)`; Russian and
English come from `Intl` with the tags in `INTL_LOCALE_TAGS`.
