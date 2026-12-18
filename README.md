# Huddle Poker

[Open the game](https://jeffreymjohnson.github.io/poker/)

Create a table, choose a nickname and game, then share the invite link. Two players are enough to deal. Each player needs their own browser profile or device.

| Game | Seats | Rules |
| --- | --- | --- |
| Texas Hold’em | 2–10 | Best five of seven |
| Omaha high | 2–9 | Exactly two hole cards and three community cards |
| Five Card Draw | 2–6 | One exchange of zero to three cards |

All games use no-limit betting, 10/20 blinds and 1,000 play chips per player. Empty stacks refill at the next deal. No currency, payouts or account registration.

## The deal

The first dealer is chosen randomly. The button moves clockwise each hand. When the table drops to two players, the previous big blind gets the button and posts the small blind if still seated.

The dealer uses Fisher–Yates with rejection sampling from Web Crypto to shuffle all 52 cards. The engine and animation follow one sequence, starting left of the button and dealing one card per seat on each pass. The first turn gets its full 45 seconds after the deal. The display compensates for polling delay, skips stale animations and respects reduced motion.

The multiplayer server keeps the deck private. Players can check the button and first recipient in hand history but cannot independently verify the server's shuffle.

## Practice

Choose a game tile to face all three opponents. Open **Meet the regulars** to pick a game and challenge one opponent. Juno waits for stronger openings, Milo bluffs and pressures checked pots, and Pip likes to call and chase draws. **Inside the hand** explains a decision from each opponent after the hand ends.

Practice runs in the browser. Each bot receives the same redacted view as a human in that seat. It applies variant-specific opening and discard rules, then estimates its share of the pot by sampling possible outcomes with unseen cards. This is an approximation against random opponents. In a heads-up pot, bluff frequency also responds to how often the human has folded to bets in this session. Leaving practice resets that history. Multiplayer tables remain human-only.

## Hosting a huddle

1. Send the [illustrated guide](https://jeffreymjohnson.github.io/poker/?guide=1) before the call.
2. Create a table. Open **Huddle screen** in another tab and share only that tab. Keep your playing tab private. The shared screen uses a read-only request with no seat credentials. Its QR code is generated locally and links to the player invitation.
3. Use **Why this hand won** to see the best five at showdown. Folded and uncontested cards stay private. The review remains available as **Last hand** during the following deal.
4. To switch games, select the next variant before dealing. The same invitation, seats and balances carry over. Games that cannot fit the current group are disabled.
5. Check **Standings** before people leave. Net chips reflect completed hands for players still seated and subtract refills. A split pot counts for every player receiving a share.

## Controls

Use the mouse, touch, Tab and Enter, or a browser-recognized standard gamepad. Press a button to activate the controller. Use the D-pad or left stick to move, bumpers to cycle, A / Cross to select, B / Circle to go back, and the right stick to scroll. Select a name or code field for the on-screen keyboard. When adjusting a bet use left/right for tens, up/down for hundreds, then confirm.

## Multiplayer

The GitHub Pages client sends actions and polls a Sites Worker over HTTPS. A D1 row holds each room. A conditional version update serializes concurrent changes. The server validates each move and sends each viewer only their own cards until showdown. The deck and seat credentials stay out of responses. Local storage keeps the nickname and a random seat token so refreshing the invite URL recovers the seat.

Treat the invite as private. Anyone who has it can take an open seat. The 45-second clock checks, folds or stands pat on timeout. An explicit exit passes hosting to another player. Between hands, after 35 seconds without a recorded heartbeat, the next connected player takes over hosting. Returning hosts keep their seats without reclaiming control. Seats inactive for 90 seconds are released between hands when a player accesses the room. Rooms expire after 24 hours of inactivity and are cleaned up on subsequent creation.

## Development

Use Node 22.17 or newer and npm. Run commands at the project root.

```sh
npm run install:ci
npm run check
npm test
npm run build
```

For a new local database, apply the migration once after building.

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_panoramic_domino.sql
npm start -- --port 8790
```

In a second terminal, run `node tests/multiplayer.mjs` for all three games and `node tests/table-races.mjs` for simultaneous joins, repeated moves, private hands and host departure. Add `--timers` after the base URL to the second command for a real-time disconnect and automatic fold test. Both scripts accept a base URL as the first argument, default to the local Worker and create temporary rooms. Use `npm run dev` for live UI changes. The dev proxy restricts cross-origin requests.

## Publishing

- Deploy the Worker and schema through Sites using the project in `.openai/hosting.json`.
- Run `npm run pages` to bundle the same React frontend into `out/`. Publish the generated HTML, JavaScript, CSS, favicon, regulars portrait sheet, fonts and corresponding license files to `poker/` in the personal Pages repository. Do not copy local credentials, development databases or source files.
- If either host changes, update the API URL in `app/use-table.ts` and the allowed origin in `app/api/table/route.ts` and the HTTP tests.
- Test an invite in a separate browser profile. Verify a ten-seat Hold’em game, mobile layout and controller input before a group session.
