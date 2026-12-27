# Boston, 1765

A turn-based strategy game for iPhone: run the Revolution from a map of New England, from autumn 1765 to December 1776. Turns are seasons in peace and months in war. Build up towns, win others over, place spies, wreck what the Crown depends on, raise a few armies and decide where they go.
Win by arms, by the purse or by union. The Crown's temper decides whether troops, arrests or war come.
What comes of your choices is invented; what the game says happened follows the sources in `docs/HISTORY.md`.

It runs in the browser, works offline once loaded, and keeps its save on the phone (key `casco.war.v2`). It collects nothing.

    npm install
    npm run dev                          # http://localhost:8795
    npm test                             # rules, the quick set (npx vitest run)
    SLOW=1 npx vitest run tests/sim      # slow balance tests, takes minutes
    npx playwright test --workers=4      # play by taps
    npm run build

`src/war/sim` holds the rules (pure and seeded), `src/war/ui` the screens. `src/war/types.ts` joins them.
The page is `index.html`; `war.html` only forwards to it.
The paintings were made with an AI image model. The sheets in `public/iso` are packed by `tools/iso.mjs` into `src/war/ui/atlas.json`; the map, portraits and battlefields are in `public/war`.
