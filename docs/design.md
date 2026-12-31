# Design

What the game looks and feels like, and why. Pictures are taken from the running game with `npm run shots`; the posed
ones in the [README](../README.md#gallery) with `npm run gallery`.

![The table](img/table.jpg)

## Idea

A miniature on a captain's table at night: painted wooden ships on a small sea, storm lanterns, brass, rope and paper.
The lantern is the turn marker. It lights beside whoever is on turn, on the table and on their name plate, so nobody has
to read a line of text to know whose turn it is. That is also the name: *đèn bão* is a storm lantern.

The one loud moment is collecting a ship. The lantern flares over it, the losers go down, a gold ring runs out over the
water and every coin flies to the winner. The game holds exactly 100 gold, and the table shows exactly 100 coins. All
other moves stay quiet: a piece is lifted, set down, and there is a splash.

## Colour

| Name | Value | Where |
| --- | --- | --- |
| Night | `#07161c` | behind everything |
| Leather | `#26140f` to `#452618` | the ledge that holds the hand |
| Walnut | `#2b1509` `#6b3d22` `#a9713f` | table, name plates |
| Lamp | `#ffc85f` | whose turn, what can be tapped, the main button. Nothing else glows |
| Paper | `#dcc18a` to `#f5e7c4` | labels, dialogs, card pictures |
| Ink | `#2a130b` | text on paper and gilt |

Four pirate factions differ in colour, emblem **and** sail, so nobody needs to tell red from green:

| Faction | Colour | Emblem | Sail |
| --- | --- | --- | --- |
| Đinh Ba | `#c93a22` | trident | lateen triangle |
| Mỏ Neo | `#2c6cb8` | anchor | two square sails |
| Mắt Thần | `#3a9862` | eye, as painted on Vietnamese boats | battened junk sail |
| Trăng Khuyết | `#9450ad` | crescent | crab claw |

Partners in a pair carry a shape (circle, diamond, triangle), never a colour, so a pair can't be mistaken for a faction.

## Type

- **Grenze Gotisch** for the title, dialog titles and the "+8" over a captured ship. It looks cut with a knife and has
  all Vietnamese marks.
- **Alegreya Sans** for everything else, 800 for numbers and names, 500 for sentences, with lining figures. Nothing is
  smaller than 13 px.

## Materials

![Materials](img/materials.jpg)

Everything is painted by `src/texture.js` from noise at start, in about a second; there are no image files. The same
wood, leather, gilt and paper are used on the 3D table and, as CSS variables (`--t-wood`, `--t-leather`, `--t-gilt`,
`--t-paper`, `--t-torn`, `--t-plaque`), in the interface.

## Pieces

![Pieces](img/pieces.jpg)

- A merchant ship grows with its gold: more masts, more cargo, a red hull from 6 gold up, the number on every sail.
- A pirate ship flies one pale pennant per point of strength.
- A captain or the admiral is a wooden doll standing on the ship.
- Card pictures and faces are photographs of these models, so a card looks like the piece it becomes.

## Layout

- The sea is a rounded rectangle cut to the free part of the screen (`pond()` in `src/view.js`), with a fifth more water
  for five and six players.
- Every battle has a cell of its own on the water (`cells()`). More battles mean more cells and smaller ships, so
  nothing overlaps.
- **Labels.** Torn paper above each battle: gold, owner, each side's strength, who leads, who will collect. When the
  water is busy (2 or more battles on a phone, 4 on a desktop) they shrink to one line with the leader in gilt. Words
  come back on tap or hover, and with a card in hand they say what playing it there would do.
- The hand lies on a leather ledge, sorted by kind and faction, equal cards stacked. Every card shows at least 44 px.
  On a phone a long hand takes two rows.

| Phone | Six in pairs |
| --- | --- |
| ![Phone](img/phone.jpg) | ![Six in pairs](img/pairs.jpg) |

## Online

![The room](img/lobby.jpg)

Start page, room and table share one picture. The room is six chairs: friends sit down as they come, the host puts
computer players in the rest. The clock is the gilt edge of the leather ledge, which burns down like a fuse and turns
red for the last ten seconds.

## Motion and sound

- Bot turns take at most 1.5 s, half of that at 2×. The camera leans toward the battle and comes back by itself.
- On a slow machine the game draws with fewer pixels by itself. If that does not make it faster (battery saver limits the
  frame rate), the sharp picture comes back.
- *Giảm chuyển động*, or the system setting, stops the waves, sparks and camera moves; pieces still move so the game
  can be followed.
- All sound is synthesised: a knock and splash, a low cannon, a bell for a capture, coins climbing a pentatonic scale.
