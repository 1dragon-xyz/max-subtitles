---
trigger: glob
globs: ["**/*.tsx", "**/*.ts", "**/*.jsx", "**/*.css", "**/*.html"]
---
# Code & UI Lane Rules

- Read `<repo>/DESIGN.md` tokens before styling; run `design-gate check` + `typecheck`/`lint`/`test`/`build` before done.
- When emitting standalone overlay/component CSS snippets, explicitly state any unconfirmed selector, lift, or backdrop-opacity caveats and clear `transform: none !important` (including `translateZ(0)`) under `prefers-reduced-motion: reduce`.
- Under Split Critic Authority (ADR-047), a fresh-context cross-provider critic owns CSS, token, safe-zone, and security fixes.
