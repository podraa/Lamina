# Lamina design system, Phase 0

Branch: design/lamina-design-system, cut from cloudflare-staging 5c4ab47. Not merged, not deployed.

## Principle
There is one theme system. Colour roles come from SBLTheme.designPalette() (built on workspacePalette and normalizeTheme) and are applied as --dv-* custom properties. This work reuses them and does not derive colour anywhere else.

## What this change adds
- public/css/lamina-tokens.css: non-colour scales only, in the --dv- namespace (type sizes, spacing, radius, motion, overlay shadow). No colour.
- tools/design/contrast-matrix.mjs: runs the product's own designPalette() for every theme and checks text, text-2, text-3 and accent text on bg, surface and surface-muted (4.5:1), accent foreground on accent (4.5:1) and control border on surface (3:1). Result on this branch: 75 themes, 0 misses.
- Nothing consumes the scales yet. No visual, behaviour, API, schema, permission or calculation change.

## To apply
1. Cut a branch from current cloudflare-staging.
2. git apply the patch, or copy the three files.
3. Add <link rel="stylesheet" href="/css/lamina-tokens.css"> before the page stylesheets (left to the functional agent to avoid HTML conflicts).
4. node tools/design/contrast-matrix.mjs

## Decisions
- Default palette: Amber (bg #0e1218, panel #1e242e, panel-alt #2f3743, accent #ffb454, accent-text #1a1206, accent2 #ddfa48).
- Personal themes stay global: each user's chosen theme applies across their own workspace, as today. There is no scoped coach theme.
- Damage stays a formatted percentage with trailing zeros removed.
- Franchise colour appears only as a small pip, stripe or dot.

## Notes
- An earlier draft of this patch derived colour aliases from the raw theme values and produced 13 contrast failures against the corrected palettes. That layer is removed.
- sbl-themes.js sets --sbl-theme-gradient and --sbl-shadow, a decorative gradient and a tinted shadow. They conflict with the flat-surface rule and should be retired in Phase 1 once nothing reads them.
