# Tailwind CSS 4 for styling

Status: accepted (as implemented).

## Context

Five very different screens (a touch kiosk, a phone customer page, a dense staff board, a full-screen kitchen display, an admin back office) need a consistent look, a brand palette and responsive layouts, built quickly by a small team.

## Options

1. **Plain CSS or CSS modules.** Full control, but more files and naming effort for around 800 `className` uses across the screens.
2. **A component library (Material UI, Chakra and similar).** Fast, but imposes its own look and a larger dependency.
3. **Tailwind CSS utility classes** (chosen).

## Decision

Tailwind CSS 4 through the `@tailwindcss/vite` plugin. `src/index.css` imports Tailwind, defines the brand theme tokens in an `@theme` block (brand teal scale, navy, surface, line, ink, muted, and font families) and a few shared utilities (`card`, `btn`, `btn-primary`, `btn-ghost`, `chip`, `input`) built with `@apply`. Screens use utility classes directly; inline `style` is used in only a dozen places.

**Rationale to confirm with team**: why Tailwind over the alternatives (the repo gives no reason), and who chose the palette and fonts.

## Consequences

- Styling lives next to the markup, so a restyle touches many files. The shared utilities and theme tokens limit that for buttons, cards and colours.
- The Tailwind 4 plugin is part of the build (`devDependencies`); nothing styling-related ships as a runtime dependency.
- Fonts (Inter, Plus Jakarta Sans, Cormorant Garamond) are loaded from Google Fonts by a `<link>` in `index.html`. Offline, the browser falls back to the system fonts in the `font-family` lists. This conflicts with the README's "runs offline" claim only for typography, not for function.
- Long class strings make some components hard to read; extracting more shared utilities would help.
