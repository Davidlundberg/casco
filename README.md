# Boston, 1774

A turn-based strategy game for iPhone: run the Revolution from a map of New England, season by season, from autumn 1774 to spring 1776. Build up towns, win others over, raise a few armies and decide where they go.
What comes of your choices is invented; what the game says happened follows the sources in `docs/HISTORY.md`.

It runs in the browser, works offline once loaded, and keeps its save on the phone. It collects nothing.

    npm install
    npm run dev        # http://localhost:8795
    npm test           # rules, the quick set
    SLOW=1 npm test    # whole campaigns, takes minutes
    npm run e2e        # play by taps
    npm run build

`src/war/sim` holds the rules (pure and seeded), `src/war/ui` the screens. `src/war/types.ts` joins them.
The page is `index.html`; `war.html` only forwards to it.
The paintings were made with an AI image model. The sheets in `public/iso` are packed by `tools/iso.mjs` into `src/war/ui/atlas.json`; the map, portraits and battlefields are in `public/war`.
