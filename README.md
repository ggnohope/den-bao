# Đèn Bão (Storm Lantern)

![Pirate ships close in on a merchant ship guarded by an admiral, a full moon over the sea](docs/gallery/siege.jpg)

A 3D pirate card game in the browser, alone against 1 to 5 computer players or online with friends in a private room,
with six at the table also in three pairs. Put merchant ships to sea on a
small carved ocean set into a captain's table, attack the others, and still be ahead when your turn comes round. The
storm lantern beside a player lights up when it is their turn. The page speaks Vietnamese.

Play: https://den-bao.onrender.com (a free server: after a quiet while the first visit takes about a minute)

The rules follow the card game *Loot* by Reiner Knizia (Gamewright). Names, characters, symbols and all pictures here
are our own. This is a private fan project, not affiliated with or endorsed by the makers.

## Gallery

All pictures are taken in the game itself, drawn by its own renderer (`npm run gallery`).

<table>
  <tr>
    <td width="50%"><img src="docs/gallery/between-two-fires.jpg" alt="A merchant ship with a 6 on its sails between red and blue pirate ships under the moon"><br><sub>Between two fires: two captains want the same six gold</sub></td>
    <td width="50%"><img src="docs/gallery/admiral.jpg" alt="A smiling wooden admiral stands on the stern of a big merchant ship"><br><sub>The admiral guards his own ship</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/gallery/lantern.jpg" alt="A wooden sailor beside a lit storm lantern and stacks of coins, the moon over the sea"><br><sub>The storm lantern burns beside whoever is on turn</sub></td>
    <td width="50%"><img src="docs/gallery/taking-the-gold.jpg" alt="A merchant ship glows while its coins fly to a player"><br><sub>Held until your next turn: the gold is yours</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/gallery/six-captains.jpg" alt="The whole table from above, six players and six battles on the water"><br><sub>A table for six, alone or in three pairs</sub></td>
    <td width="50%"><img src="docs/gallery/deck.jpg" alt="Merchant ships from 2 to 8 gold, four pirate factions with their captains, and the admiral"><br><sub>The deck: 78 cards, every picture taken from the 3D models</sub></td>
  </tr>
</table>

![The game screen: six players in pairs, the hand of cards below](docs/gallery/game-screen.jpg)

![Three phones: the start page, a game, and a room with friends](docs/gallery/phones.jpg)

Why it looks this way, with colours, type and materials: [docs/design.md](docs/design.md).

## Run it

Needs Node 22.

```bash
npm install
npm start            # builds dist/index.html and serves it on http://localhost:8080
```

`dist/index.html` also opens from disk, for playing alone. The page loads Three.js and two fonts from jsDelivr. Or run it like Render does: `docker build -t den-bao . && docker run -p 8080:8080 den-bao`.

## Deploy

Every push to `main` runs `.github/workflows/ci.yml`: the rule and room tests, 1,500 bot games, then whole games in Chrome
against the Docker image at desktop, tablet and phone size, one of them online between two browsers. Only when that is green does Render build and publish it
(`render.yaml`: Docker, free plan, Singapore). Online rooms live in memory, so a new deploy ends running games. Screenshots of each run are attached to the workflow.

## How it is built

`build.mjs` puts the files in `src/` into one page, without a bundler.

| File | What |
| --- | --- |
| `src/engine.js` | The rules. No screen, no clock, seeded shuffle, so a game number always gives the same deal |
| `src/bots.js` | Three levels of computer players |
| `src/texture.js` | Wood, sailcloth, rope, brass, parchment, leather and water, all painted by code |
| `src/art.js` | Ships, dolls, lanterns, table and sea |
| `src/view.js` | The 3D table: layout, camera, animation, card pictures taken from the models |
| `src/pace.js` | When to draw with fewer pixels on a slow machine |
| `src/sound.js` | Synthesised sound |
| `src/net.js` | The socket: reconnecting, stored seats |
| `src/game.js` | Turns, hand, labels, tutorial, rooms, saving |
| `server/` | Page, socket and rooms, on the same `engine.js` and `bots.js` |

`docs/rules.md` has the rules exactly as the engine plays them, `docs/online.md` the messages between page and server, and
`docs/design.md` the look: colours, type, materials, pieces, layout.

## Tests

```bash
npm install
npm test             # rules, rooms, secrecy of hidden cards, 1,500 games
npm run play         # one whole game in Chrome with real clicks and drags (set CHROME if it is not in /usr/bin)
npm run online       # two browsers at one online table, from the invite link to the result
npm run levels       # how the three bot levels do against each other
```

Hard wins 36 to 58% of 1,000 games against medium opponents at each table size, where an even split would be 17 to 50%.
`tools/tune.mjs` is the self-play search behind its weights.
