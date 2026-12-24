# Design: the table

Everyone in a league is a man on a table-football rod. Win and you stay standing. Slip up
and you're left hanging upside down. The drawing *is* the game state, so it reads by
posture and works in greyscale. Words always back it up.

## Where things live

| What | Where |
|---|---|
| Every colour, size and rule | `src/app/globals.css`, one plain stylesheet |
| Contrast checks | `src/app/theme-tokens.test.ts` |
| Page frame and tabs | `src/components/table/Shell.tsx` |
| The men, and the one drawing they share | `src/components/table/Man.tsx` |
| Crests | `src/components/table/Crest.tsx` |
| Sheets, confirmations, messages to send | `Sheet.tsx`, `MessageSheet.tsx` |
| Poster, QR code and paper sizes | `Poster.tsx`, `PrintPoster.tsx` |
| Share images | `src/components/table/shareImage.tsx` |
| The league screen and weekly reveal | `src/app/c/[id]/LeagueTable.tsx` |

## Rules

**Yellow is you.** Your man, your choice, your next move. One yellow button per screen, so
people who don't use apps much always know what to press. A paid tick is ink, not yellow.

**Blue table, not green.** Green baize with yellow reads as a casino.

**One blue field per screen.** It holds the people. The rest is a plain list with hairlines.

**Crests are kit.** They sit on the shirt, never flipped, tinted or cropped on a standing
man. Used teams are the only greyed crests, and always say "Used week 2".

**Crests are hotlinked.** They load straight from football-data.org. Never download, store,
bundle or proxy them, including through `next/image`. If one won't load, the club's short
code takes its place.

**Shirts are blank until picks lock.** Last week's crest beside "Pick is in" would look like
this week's pick.

**Results wait for you.** The server doesn't send a week's results to a browser until its
owner asks to see them. `leagueView.ts` decides; the page can't leak what it never got.

**Say it on the screen.** Errors, PINs and confirmations stay put. No toasts.

## Phone and tablet first

- Tap targets are at least 48px. Text is at least 15px, and sized in rem so the phone's own
  text setting works.
- League, My pick and Organise sit at the bottom, in reach of a thumb. They move beside the
  logo from 75rem.
- From 56.25rem the table and the list sit side by side.
- What happened to you, and your button, stay in view however big the league is.
- The table shows up to 30 people: you, then whoever is still standing. The list has everyone.

## Type and colour

Dela Gothic One for headings and big numbers, Onest for everything else, both through
`next/font`. Sentence case. Every colour is a `light-dark()` pair in `:root`. Add a new
pairing to the contrast test when you use one.

## Motion

The crest flying to your shirt, the men hopping or swinging over, and the sheets. With
reduced motion set, everything goes straight to its end state.

## Words

"League" and "week" everywhere. "What it's for", never "pot" or "kitty". British spelling.
No em dashes. Keep it short and friendly. See [Contributing](CONTRIBUTING.md) for the voice.
