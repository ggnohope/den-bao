# Online tables

How the page and the server talk. Same idea as Fifth Watch: a room with a short code, the server owns the rules, and
every seat is sent only what that player may know.

| File | What |
| --- | --- |
| `server/index.mjs` | the page, and the socket at `/ws` |
| `server/lobby.mjs` | room codes, which connection sits in which room |
| `server/room.mjs` | seats, host, clock, bots, chat, the game |
| `src/engine.js`, `src/bots.js` | the same files the page uses when you play alone |
| `src/net.js` | the page's side: reconnecting, stored seats |

## Messages

Page to server: `ping`, `create {name}`, `join {code, name?, token?}`, `leave`, `rename {name}`, `chat {text}`, `sync`,
`act {a}`, and for the host `settings {timer?, teams?}`, `addBot {level}`, `botLevel {seat, level}`,
`swap {seat, with}`, `kick {seat}`, `start`, `restart`. The type is in `t`.

An action `a` is one of the engine's: `{t:'draw'}`, `{t:'merchant', card}`, `{t:'pirate'|'captain'|'admiral', card, battle}`,
`{t:'discard', card}`. Anything that is not in the engine's list of legal moves is refused and changes nothing.

Server to page:

| `t` | What |
| --- | --- |
| `joined` | `code` and the seat's secret `token` |
| `room` | seats, host, settings, chat; after every change |
| `sync` | the whole table; at the start and after a reconnect |
| `step` | one thing that happened and the table after it: `kind: 'begin'` with `caps`, or `'act'` with `p`, `a`, `auto`. `seq` rises by one |
| `error` | `no_room room_full game_started host_only need_players kicked busy not_joined not_started not_your_turn bad_move bad_param bad_message` |
| `replaced`, `kicked`, `pong` | |

`game` in `sync` and `step` is `Engine.seen(state, seat)`: turned so that the reader sits in seat 0, with other hands and
the piles as numbers. A partner's hand is open. Everything opens when the game is over. A drawn card is never named.

## Who is not there

- A seat is kept by its token, in the browser that took it. Reloading or opening the link again leads back to it.
- After 15 s without a connection the computer moves for that player until they return. When the clock runs out it moves
  once. With nobody left at the table the game waits.
- A host who is away for 30 s hands the room to the next person.
- Somebody taken off a running game by the host stays as a computer player.
- Rooms live in memory: a new deploy or a restart ends them. Empty ones go after an hour, a day with a game in progress.
