@AGENTS.md

## Colours and dark mode

Never write a raw colour (hex, rgb, white, black) in CSS or TSX. Use a token from the top of `src/app/globals.css` (`var(--card-bg)`, `var(--primary)`, `var(--amber-ink)`, ...). Each token has a light and a dark value, so dark mode works with no extra code. For a new colour, add a token with both values. `npm run check:colors` fails on raw colours.
