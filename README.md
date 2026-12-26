# Boston, 1765 to 1777

A real-time strategy game for iPhone: build Boston, trade, spy and scout, and fight the American Revolution in fourteen chapters, from the stamped paper to Saratoga.
Townspeople and many of the fights are invented and the map is condensed; dates and events follow the sources in `docs/HISTORY.md`.

It runs in the browser, works offline once loaded, and keeps its save on the phone. It collects nothing.

    npm install
    npm run dev        # http://localhost:8795
    npm test           # rules, the quick set
    SLOW=1 npm test    # whole campaigns, takes minutes
    npm run e2e        # play by taps
    npm run build

`src/rts/sim` holds the rules, `src/rts/view` the painted map, `src/rts/ui` the interface. `src/rts/types.ts` joins them.
The paintings in `public/iso` were made with an AI image model and cut into sprites by `tools/iso.mjs`.
