# ULT Arcade

A small retro game arcade by ULT Games for the browser, phones and Android: a pixel-art screen of game cards. Tap or click a game and it opens full screen.

**Play it:** https://ult-arcade.vercel.app (on an iPhone, open it in Safari, then Share → Add to Home Screen)
**Android app:** download `ULT-Arcade.apk` from the [latest release](https://github.com/zixiao-14is/ult-arcade/releases/latest)

The website is hosted on **Vercel** and updates by itself about a minute after every push to `main`. The repository is connected to the Vercel project `ult-arcade`. It's a plain static site with no build step (`vercel.json`), and `.vercelignore` keeps `app/`, the Node tools, the README and Vercel's private files off it. To publish by hand: `npx vercel deploy --prod`.

There's also a GitHub Pages copy at https://zixiao-14is.github.io/ult-arcade/, published by `.github/workflows/pages.yml`, but it only updates when GitHub Actions is running for the account.

| Game | What it is |
| --- | --- |
| Pulse Runner | Neon rhythm auto-runner with music generated live in the browser, 7 levels including Asian Mode, 17 minutes that only a bot can beat |
| Snake | Classic snake with a local top-10 leaderboard |
| Tic-Tac-Toe | 2 players on one keyboard, a perfect minimax bot, or ranked online play with Elo (website only) |
| Connect 4 | The classic 7×6 board game, 2 players on one keyboard |
| Only Up | Retro climbing game: a 50 km climb from a city yard, out of the solar system and into empty space, to the black hole Phoenix A |
| Pebble Solitaire | The classic 33-hole cross board puzzle: jump pebbles until one is left |

Plain HTML, CSS and JavaScript. No build step, no dependencies, nothing to install. It runs straight from disk or a USB stick.

Every game has keyboard and touch controls. The arcade also comes as an Android app, and it can be added to an iPhone home screen. See [Phones](#phones).

## Quick start

Open `index.html` in a modern browser (Chrome, Edge, Firefox or Safari). After a short "ULT ARCADE" loading screen you get the game cards:

| Input | Action |
| --- | --- |
| Tap or click a card | Play that game |
| `←` `→` `↑` `↓` then `Enter` (or `Space`) | Pick a card with the keyboard |
| `1`–`6` | Open a game directly |
| `F3` | Show or hide the FPS counter (computers only, also works inside games) |
| The gear button top left | Settings: FPS counter, and uncapped frame rate (computers only) |
| `Esc` on a game's main menu, or the ← button top left | Back to the arcade |

Every game also works on its own: open its `index.html` inside `games/` directly.

On a computer, the frame rate shows faintly in the top-right corner (`60 FPS`), on the arcade and on top of every game. It updates twice a second. Press **`F3`** to hide it or show it again, on the arcade or inside any game. The browser remembers your choice (`localStorage` key `ult:fps`). Phones, tablets and the Android app don't show it.

The frame rate can't go above the screen's refresh rate: browsers draw one frame per screen refresh. So `60 FPS` on a fast graphics card means the screen is running at 60 Hz. If the monitor can do more (144 Hz, say), set it in Windows under **Settings → System → Display → Advanced display → Choose a refresh rate**, and make sure the browser has graphics acceleration on (Chrome and Edge: **Settings → System → Use graphics acceleration when available**). Pulse Runner and Only Up move smoothly at any refresh rate (see [Smooth motion](#smooth-motion)).

**Settings** (the gear button at the top left of the arcade, computers only) has the FPS counter and the **frame rate**:

- **Screen** (the default): games draw once per screen refresh, the normal way for a browser.
- **Uncapped**: games draw as many frames as the computer can, often hundreds or thousands a second. The counter shows those frames. The screen still only shows its refresh rate, but each picture it shows is the newest one drawn, so what you see is up to one frame fresher. It keeps one CPU core busy while a game runs, so laptops get warmer and use more battery. It pauses like normal when the tab is hidden.

The choice is remembered (`localStorage` key `ult:uncap`) and starts with the next game you open. How it works: when a game page loads, `fps.js` replaces that page's `requestAnimationFrame` with one that runs the next frame straight away (through a `MessageChannel` message, which has no minimum delay) instead of waiting for the screen. Every game times its movement by the clock, not by frames, so nothing speeds up. Uncapped also needs nothing from the games: a new game gets it for free, as long as it moves by the time between frames.

## File layout

```
.
├── index.html                 The arcade page: GAMES list, opens games in an <iframe>
├── launcher.js                The arcade itself (ArcadeLauncher): loading screen, game cards, back button
├── visitor.js                 ULT ID or username in the corner, stats and live check-ins for /admin
├── account.js                 Sign up / log in / guest window, ban screen
├── ult-shared.js              Username rules and bad-word filter, merging stats (page and server)
├── fps.js                     Computers only: FPS counter top right (F3 toggles it), settings (uncapped frame rate)
├── updater.js                 Android app only: offers a newer version from GitHub Releases
├── manifest.webmanifest       Lets phones add the games to the home screen
├── sw.js                      Offline support for the home-screen version
├── icons/                     App icons (made by app/scripts/make-icons.js)
├── app/                       Android app project (Capacitor), see "Phones"
├── .tools/                    Java, Android SDK and Gradle for building the app; safe to delete
└── games/
    ├── pulse-runner/
    │   ├── index.html         Page that loads the three scripts below
    │   ├── engine.js          Physics + level data (PulseEngine), no DOM, runs headless in Node
    │   ├── bot.js             The bot's solved runs for every level (made by make-bot.js)
    │   ├── game.js            PulseRunner: canvas drawing, input, music, menus, pause, bot
    │   └── make-bot.js        Node tool: solves every level and writes bot.js (not part of the game)
    ├── snake/
    │   ├── index.html
    │   └── snake.js           The whole game + leaderboard
    ├── tic-tac-toe/
    │   ├── index.html         Menu + board markup
    │   ├── style.css
    │   ├── bot.js             Rules + minimax bot, no DOM, runs in Node
    │   ├── tictactoe.js       Menus, board, input
    │   └── online.js          Online play: queue, clocks, Elo (website only; left out of the app)
    ├── connect-four/
    │   ├── index.html         Page that loads the two scripts below
    │   ├── rules.js           Rules (Connect4), no DOM, runs in Node
    │   └── connect4.js        Canvas drawing, input, menu
    ├── only-up/
    │   ├── index.html         Page that loads the two scripts below
    │   ├── engine.js          Physics + generated level (OnlyUp), no DOM, runs in Node
    │   ├── game.js            Low-res drawing, input, sound, saving
    │   └── pace.js            Node tool, not loaded by the game: checks every jump and estimates climb time
    └── pebble-solitaire/
        ├── index.html         Page that loads the two scripts below
        ├── rules.js           Rules (PebbleSolitaire), no DOM, runs in Node
        └── pebble.js          Canvas drawing, input, menu
```

Each game lives in its own folder with everything it needs (HTML, scripts, styles, any assets). Opening a card loads that folder's `index.html` into a full-screen `<iframe>` on top of the arcade. When you press **Esc** on a game's main menu (or the back button), the game sends `postMessage('exit-game')` and the arcade closes the iframe and shows the cards again.

## Pulse Runner

You're a glowing cube that runs forward on its own. Time your jumps to the beat to get past spikes, blocks and portals, and reach 100%.

### Controls

| Input | Action |
| --- | --- |
| `Space`, `↑`, `W`, click or tap | Jump (hold to keep jumping, or to climb in ship mode) |
| `1`–`7` or click a card | Start a level |
| Arrow keys then `Enter` | Pick a level from the menu |
| `P` (menu) | Toggle practice mode |
| `B` (menu) | Toggle the bot: pick a level and watch it play a perfect run |
| `P` (during a run) | Pause. While paused, drag, scroll the mouse wheel or use `←` `→` (`Shift` = faster, `Home` / `End` = start / finish) to look through the whole level. `P` again to carry on |
| `Esc` | Back to the menu, or back to the arcade from the menu |

### Levels

| # | Name | Difficulty | Speed (tiles/s) | BPM |
| --- | --- | --- | --- | --- |
| 1 | Neon Drift | Easy | 10.4 | 128 |
| 2 | Skyline Steps | Easy | 10.4 | 120 |
| 3 | Static Bloom | Normal | 11.2 | 140 |
| 4 | Pulse Cascade | Normal | 11.2 | 134 |
| 5 | Overclock | Hard | 12 | 156 |
| 6 | Hyperdrive | Hard | 12 | 160 |
| 7 | **Asian Mode** | **Impossible** | 12 | 174 |

### Asian Mode

The special level: possible, but not for a human.

- **17 minutes long** (12,294 tiles, about 45 times a normal level), with no checkpoints outside practice mode.
- **No loop and no warm-up.** A seeded random mix of **running**, **running upside down**, **flying** and **flying upside down** (where holding takes you *down*), switching every 1.5 to 4.5 seconds in an order you can't predict. Every flight starts from the top of a jump.
- **Every column has a spike under you and a spike over you**, hugging one perfect run. The level is built backwards from that run: first the button presses are made up (random waits between jumps, random climbs and dives), then the spikes are placed tight around that path, and around the same path with any *one* press a single physics tick off.
- So **every press has a window of 2 physics ticks: 8.3 ms.** That's the nearest the 240 Hz physics gets to 10 ms without going over. One tick off still works; two ticks off hits a spike. There are **1,452 such presses**, about one every 0.7 s, and 4 of them are tighter still (4.2 ms).
- **The screen blurs every 1.5 seconds** for 0.6 s (8 px). It goes by how far you are, so it always lands on the same spots. It only changes the picture, not the physics.
- **The portals are invisible.** They still work, but nothing is drawn and the pause strip doesn't mark them, so the 290 mode changes come with no warning (48 into flying, 45 back to running, 197 that flip gravity). 72 of them need the button changed 8 to 33 ms after the change, far quicker than anyone can react (about 200 ms), so they can only be played from memory.

**Presses count to the physics tick.** The game keeps the exact moment of every press and release and applies it at the 1/240 s tick it fell in, not at the next screen frame. On a 60 Hz screen a frame is 4 ticks, so without this an 8 ms window would sometimes be impossible to hit at all. Now it only takes perfect timing.

How do we know it's possible? The perfect run it's built from beats the whole level (`make-bot.js` checks it), and the in-game **BOT** (press `B` in the menu) plays it, all 17 minutes. Every press was also tested from 6 ticks early to 6 ticks late with everything else unchanged, which is where the 8.3 ms figure comes from.

How hard is it? Say a player aims every press at the middle of its window, and their presses land with a given timing spread (standard deviation). The chance of hitting all 1,452 in one run, before counting the blur or screen and controller lag:

| Timing spread | One press in its window | Whole level in one attempt |
| --- | --- | --- |
| 10 ms (very good) | 32% | 1 in 10⁷¹³ |
| 5 ms (best rhythm-game players, on a great day) | 60% | 1 in 10³²⁸ |
| 3 ms (better than any human) | 84% | 1 in 10¹¹⁴ |
| 2 ms | 96% | 1 in 10²⁴ |
| 1 ms (a machine) | 99.99% | about 4 in 5 |

That table already assumes a player who knows the whole level by heart. Without the portals you can't sight-read it at all: anyone who hasn't memorised all 290 hidden mode changes dies at the first flight they don't see coming, which is within the first few seconds.

For scale: there are about 10⁸⁰ atoms in the observable universe. Practice mode still works, so you can play it in pieces. Its best score is kept separately, and the bot's runs never count toward your best.

### Objects

- **Spikes**: touch one and you die. Also hang from the ceiling (`hang`) for flipped-gravity sections.
- **Cubes**: 1×1 blocks on the grid. Land on top; hitting a side (or the underside, in normal gravity) kills you.
- **Slabs**: as wide as a cube, half as tall. Can sit on the ground, on cubes, or float in the air.
- **Jump pads** (yellow): launch you higher automatically.
- **Jump orbs** (pink rings): press while touching one for a mid-air jump.
- **Portals**: `FLY` switches to ship mode (hold to rise, release to fall), `RUN` switches back to the cube, and `↕` flips gravity or sets it back to normal.
- **Coyote time**: a jump still works for 80 ms after running off an edge.
- **Practice mode**: drops a checkpoint about every 1.6 seconds, and you respawn at the last one instead of the start. Practice bests are tracked apart from normal bests.

Best percentages are saved in `localStorage` under the keys `pulse:best` and `pulse:bestP`, and attempts per level under `pulse:tries`.

### Level design rules

Measured from the physics (jump timing window = how long a player has to press):

| Obstacle | Window at Easy speed |
| --- | --- |
| 1 / 2 / 3 spikes | 324 / 229 / 133 ms |
| 4 spikes | 37 ms (not allowed) |
| Step up ½ / 1 / 1½ / 2 blocks | 423 / 369 / 299 / 207 ms |
| Step up 2½ / 3 blocks | 49 ms / impossible (not allowed) |

So every level follows:

- At most **3 spikes in a row**, everywhere (including under pads and orbs).
- A single jump climbs at most **2 blocks**.
- Ship-mode openings are at least **4 tiles** tall.
- Leave room to land between obstacles before the next jump.

Every level is checked with a solver that may only press or release every 150 ms (roughly human precision) and must beat the level from 5 different timing offsets.

Asian Mode breaks these rules on purpose (see above). It keeps one rule of its own: its perfect run must beat it.

### Music

There are no audio files. `Music` builds every track with the Web Audio API: kick, snare and hi-hat from oscillators and filtered noise, a sawtooth bass, a square-wave arpeggio, and a pentatonic melody from a seeded random generator, so each level always plays the same tune. The background grid, rings and player all pulse on the beat.

## Snake

The classic. Eat apples to grow, and don't run into your own tail. There are no walls: go off one edge and you come back in from the opposite edge. Each apple is worth 10 points and makes the snake a little faster.

| Input | Action |
| --- | --- |
| `↑ ↓ ← →` or `W A S D`, or the on-screen arrows on a phone | Steer |
| `Enter` / `Space` | Start, or play again |
| `P` / `Space` | Pause |
| `L` | Leaderboard (from the menu or the game-over screen) |
| `C` twice | Clear the leaderboard (on the leaderboard screen) |
| `Esc` | Back to the menu, or back to the arcade from the menu |

### Leaderboard

The top 10 scores are kept with name, length and score. If a run makes the top 10 you're asked for a name (up to 10 characters). The last name you typed is filled in next time. It's saved in `localStorage` under `snake:leaderboard`, with your best score in `snake:best`, so it's local to that browser.

## Tic-Tac-Toe

Get three in a row. Pick a mode from the menu:

| Key | Mode |
| --- | --- |
| `1` | 2 players: take turns on one keyboard |
| `2` | vs Bot, you are X (you go first) |
| `3` | vs Bot, you are O (the bot goes first) |
| `4` | Play online, ranked (website only, not in the Android app) |

| Input | Action |
| --- | --- |
| `1`–`9` or click | Place your mark (squares are numbered left to right, top to bottom) |
| Arrow keys / `W A S D` then `Enter` | Move the highlight and place |
| `Enter` | Next round, once a round is over |
| `R` | Restart the round |
| `Esc` | Back to the menu, or back to the arcade from the menu |

The score (X wins, draws, O wins) is kept until you go back to the menu.

### Online play (website only)

`4` puts you in a queue. As soon as someone else queues you're paired (X or O at random, X moves first) and play a ranked game against them. You are your visitor number (`ULT #000042`), so your rating stays with your browser.

- **Clock:** 3 minutes each for the whole game, chess style. Yours only runs on your turn; run out and you lose.
- **First move:** if a side doesn't make its first move within 30 seconds, the game is aborted and nothing counts. (So someone who walked away doesn't cost the other player 3 minutes and Elo.)
- **Draw offers:** `OFFER DRAW`; the other player accepts or declines. Making a move instead also declines. You can offer again once a move has been made. If both offer, it's a draw.
- **Resign:** click `RESIGN` twice (the second click confirms). Resigning loses.
- **Leaving:** `Esc` or `CANCEL` leaves the queue. Closing the page mid-game doesn't end it: open Tic-Tac-Toe again and `4` takes you back to your game.

**Elo**, the classic formula. Everyone starts at exactly 1000. After each game:

```
expected score   E = 1 / (1 + 10^((opponent - you) / 400))
new rating       you + 32 × (S - E)        S = 1 win, 0.5 draw, 0 loss
```

A draw is half a win: between equal ratings nobody moves, and between unequal ratings the lower-rated player gains what the higher-rated one loses (1000 vs 1200: +8 / −8). A win between equals is +16 / −16. Ratings are whole numbers: the change is rounded, and the two changes always add up to zero. Aborted games change nothing.

**How it works:** the server is one Vercel function, `api/ttt.js`, using the same database as the visitor numbers. The queue holds one waiting player; a call waits up to 8 s, checking every 0.25 s, so a second player is paired at once and the first hears within about a quarter of a second. During a game the page asks the server to "tell me when something changes" the same way, so moves arrive within about a quarter of a second. The server keeps the clocks and decides when one runs out; every change to a game is a compare-and-set, so two things at once (two moves, a move and a resignation) can never both happen. `/admin` shows everyone's rating and record.

The Android app doesn't have online play: `app/scripts/build-www.js` leaves `online.js` and the line that loads it out of the app, and `online.js` also switches itself off inside the app.

### The bot

`bot.js` uses **minimax**: it tries every possible move, then every reply, all the way to the end of the game, and assumes both sides always pick their best move. A win scores `10 - depth` and a loss `depth - 10`, so it wins as fast as possible and loses as slowly as possible. When several moves are equally good it picks one at random, so games vary.

It's plain brute force, with no alpha-beta pruning and no caching, because tic-tac-toe is tiny. From an empty board there are only 549,945 positions to check, which takes about 50 ms in JavaScript, and every move after that is under a millisecond. The game shows how many positions the bot searched for each move. The bot plays perfectly, so the best you can do is a draw.

To test it in Node:

```bash
node -e "const T=require('./games/tic-tac-toe/bot.js'); console.log(T.bestMove(Array(9).fill(''), 'X'))"
```

## Connect 4

The classic board game for 2 players on one keyboard. Take turns dropping discs into a 7×6 board; the first to get four in a row (across, up or diagonally) wins. If the board fills up, it's a draw. Red goes first in the first round, then the players swap who starts each round.

| Input | Action |
| --- | --- |
| `1`–`7` or click a column | Drop a disc |
| `← →` or `A D` then `Enter`, `Space`, `↓` or `S` | Pick a column and drop |
| `Enter` / `Space` / click | Start, or next round once a round is over |
| `R` | Restart the round |
| `Esc` | Back to the menu, or back to the arcade from the menu |

The score (red wins, draws, yellow wins) is kept until you go back to the menu.

## Only Up

The only point of the game is to go up. There's no menu and no difficulty setting: it loads straight onto the ground, with only the name over it and no instructions, and you start climbing a 50 km tower of 11,723 platforms. There are no checkpoints for the first 1,300 m, so a missed jump drops you until something catches you, and you climb that part again. From Orbit on, every zone starts with a **checkpoint** (a beacon that turns green when you reach it): fall more than 6 m below your last one and you're put back on it.

| Input | Action |
| --- | --- |
| `←` `→` or `A` `D`, or hold the on-screen arrow buttons | Move |
| `Space`, `↑` or `W`, or tap the JUMP button or anywhere else on the screen | Jump (hold to go higher, tap for a short hop) |
| Hold `C`, or press left `Ctrl` or tap the CROUCH button (left of JUMP, lit while on) to switch crouching on and off | Crouch: duck down and walk at 40% speed, for careful steps on small platforms. You can still jump from a crouch. In the air, you tuck in and the wind (the Storm, Mars, Jupiter, Neptune) pushes you only a quarter as hard. |
| `Esc` or `P` | Pause (`Esc` again goes back to the arcade) |
| `R` twice, while paused | Start again from the ground |
| `M` | Sound on or off |
| `F` | Browser fullscreen on or off |

The game always fills the window. The tower stays the same width on every screen so the jumps don't change, and wider screens show scenery on both sides of it.

| Zone | What's new |
| --- | --- |
| The Yard | Wide crates, to learn the jump |
| Rooftops | Narrower, longer gaps |
| Scaffold | Moving girders |
| The Clouds | More moving platforms, and springs |
| The Ruins | Crumbling stone: it goes 1 second after you land and returns 4 seconds later |
| Frostline | Ice: you keep sliding, so hold the opposite way to stop |
| The Storm | Wind pushes you while you're in the air, changing direction every few seconds |
| Orbit | Low gravity, tiny platforms and the longest jumps. Earth below. First checkpoint |
| The Moon | Very low gravity and crumbling moon rock |
| Mars | Dust storms (wind) |
| Asteroid Belt | Lots of moving rocks |
| Jupiter | Strong gravity (short jumps) and storms |
| Saturn | Icy ring rock |
| Uranus | Ice and moving platforms |
| Neptune | Ice and the strongest wind |
| Pluto | Low gravity, ice and crumbling rock |
| Kuiper Belt | Moving and crumbling rock |
| Oort Cloud | The edge of the solar system: moving ice and springs |
| Empty Space | 17.5 km of almost nothing, with a checkpoint every 3.5 km. A quarter of the way in, someone who looks just like you watches from outside the wall, then drifts off to the right and comes apart, the way you will at the end |

Each zone past Earth is 3 to 3.8 km, and its planet drifts past in the background. At 50 km is **Phoenix A**, a supermassive black hole you can see growing for the last 600 m. Land on the last platform and it pulls you in, through a wormhole, and out into empty space: you're back where you met the other you, but now you are the one outside the right wall, watching a climber on that platform, until you drift away to the right and come apart, then the credits roll.

Someone climbed this before you. Their signs hang over the platforms on the way up, getting lonelier as they go, starting with a warning that flickers in the Storm. The replica in empty space is them, and the last sign is waiting on the top platform. While you float at the end, one line types itself out, and a soft falling note plays as you fade. The signs are `NOTES` in `games/only-up/game.js`: change a height or a line there.

How long it takes: roughly 5 to 7 hours for a speedrunner, and 20 to 40 hours, over many sittings, for most players.

Your climb is saved exactly where you are about once a second and when you leave, even mid-fall, so closing the game can't undo a fall. It's saved in `localStorage` under `onlyup:save`, with your fastest finish in `onlyup:best50` (`onlyup:bestTime` is the old 1.7 km tower's). `node games/only-up/pace.js route` checks that every jump on the route can be made.

### Changing the level

Platforms are one-way, so you jump up through them and land on top. The level is generated from a fixed seed in `engine.js`, so everyone climbs the same tower. `ZONES` sets each zone's size and difficulty, and `LENGTH` scales the whole climb.

After changing them, run:

```bash
node games/only-up/pace.js
```

It tries every jump on the route with the real physics and reports any that are impossible, then plays the whole game with simulated players who misjudge jumps and pause to look. It's a model of a player, not a real person, so treat its times as an estimate. `node games/only-up/pace.js` stops each run at 4 hours, which is shorter than the 50 km climb now takes; these numbers are from 3 runs each with an 80 hour limit (December 2026):

| Simulated player | Finished | Time | Falls |
| --- | --- | --- | --- |
| Above average | 3 of 3 | about 9 h 30 m | about 440 |
| Average | 2 of 3 | about 15 h 45 m | about 1,100 |
| Below average | 0 of 3 | stuck in Jupiter after 80 h | about 10,000 |

For the average player, the Earth zones (the Yard to Orbit) take about 45 minutes; Jupiter (about 2 h 45 m), Neptune (about 2 h) and the 17.5 km of Empty Space (about 3 h 20 m) take the longest. Below-average players get through Mars and then can't get through Jupiter. The simulated players never crouch, which cuts the wind. The third average run stopped making jumps in Orbit: the simulated player found no jump from the exact spot it stood on, which a real player would just step away from. A real casual player, with breaks, would likely need 20 to 30 hours or more.

Falls are an average per run. The tool also lists each player's hardest jumps. Fix any jump far below the rest, because one jump that's too hard can take up more time than the rest of the climb put together.

## Pebble Solitaire

The classic one-player puzzle, also known as peg solitaire. The 33-hole cross board starts full except for the centre. A pebble jumps straight over a neighbour (up, down, left or right, never diagonally) into the empty hole behind it, and the jumped pebble is removed. The game ends when no jumps are left. Leaving one pebble is a great result, and leaving it in the centre is a perfect game.

| Input | Action |
| --- | --- |
| Click or tap a pebble, then where it lands, or drag it there | Jump |
| Arrow keys / `W A S D` then `Enter` / `Space` | Move the highlight, pick a pebble, then pick where it lands |
| `U` or the UNDO button | Take back a jump, as many as you like |
| `R` or the RESTART button | Start again |
| `Esc` or the MENU button | Put the pebble down, or back to the menu (your game is kept). `Esc` on the menu goes back to the arcade |

Your best result is saved in `localStorage` under `pebble:best`.

## How it's built

### Pulse Runner engine

`PulseEngine` (in `games/pulse-runner/engine.js`) exposes:

- `PHYS`: physics constants (gravity, jump speed, pad and orb strength, ship acceleration and top speed, ceiling height, coyote time)
- `LEVELS`: the seven levels
- `newState()` / `cloneState(s)`: create or copy a player state (`cloneState` is used for practice checkpoints)
- `step(state, level, dt, held, pressed)`: advance the simulation by one tick
- `builder()` / `level(...)`: the level-building helpers below, so tools can build test levels

The game calls `step` at a fixed 240 Hz, separate from the render frame rate, so physics behaves the same on any display. `level()` sorts a level's objects by `x`, and `step` only looks at the ones near the player, so a long level like Asian Mode costs no more per tick than a short one.

### Smooth motion

Pulse Runner's physics moves in fixed 1/240 s ticks (Only Up's in 1/120 s ticks), but a screen frame rarely ends exactly on a tick. A 60 Hz frame holds 3, 4 or 5 ticks depending on tiny timing differences, and a 144 Hz frame 1 or 2. If each frame showed the player where the last tick left it, the world would jump 3.6 px one frame and 7.2 px the next on a 144 Hz screen, which looks like stutter even at a high frame rate.

So both games draw the player (and the camera, and Only Up's moving platforms) part of the way between the last two ticks, by how far the frame is into the next tick. The world then moves the same distance every frame: about 6 px per frame at 144 Hz and 14.4 px at 60 Hz on a 1080p screen. This only changes the picture, never the physics or the timing of presses, and what you see is less than one tick (4 ms in Pulse Runner) behind the physics.

Pulse Runner's spikes glow, and a glow (`shadowBlur`) is the most costly thing a canvas draws. Every spike looks the same, so its glowing picture is drawn once into a small hidden canvas and copied onto the screen for each spike. Asian Mode has about 100 spikes on screen at a time.

### Making levels

Levels are written in code with a small builder. Units are tiles; `x` is distance along the track and `y` is height above the floor.

```js
const L = builder();
L.spike(16);              // one spike
L.spikes(26, 3);          // three spikes in a row (max 3)
L.block(36, 0, 3, 1);     // cubes at x=36, y=0, 3 wide, 1 tall
L.slabs(50, 2, 1.5);      // 2 slabs side by side, floating at y=1.5
L.pad(90);                // jump pad
L.orb(104.5, 2.6);        // jump orb
L.hang(228, 2);           // spikes hanging from the ceiling
L.portal(116, 'ship');    // 'ship' | 'cube' | 'flip' | 'norm'
```

Wrap it with `level(name, diff, speed, end, L, color, color2, bg, music)` and add it to the `LEVELS` array. The menu and best scores pick up new levels automatically, and the menu centres a short last row of cards.

Asian Mode (`asianMode()` in `engine.js`) is generated instead, every time the game loads (about 0.1 s), from a seeded random generator, so it always comes out the same. It first plays a perfect run on a copy of the level with only its portals, then measures where the player can be in each column on that run and on every "one press one tick off" version of it, and puts a spike just under and just over that. Flights use the "one tick off" direction that ends up higher, so all of a flight's near-misses sit on one side of the perfect path and its gap stays one tick wide. `lv.plan` holds the perfect run. Solid `fill` objects behind the spikes are only drawn, never hit. A level with the difficulty name `IMPOSSIBLE` gets the throbbing red card in the menu.

### The bot

`games/pulse-runner/make-bot.js` is a Node tool (it isn't loaded by the game or copied into the app). It solves every level with a beam search at 60 fps (Asian Mode brings its own perfect run, which it just checks) and writes the button presses to `bot.js`, which the in-game bot replays tick for tick. **After changing any level, run it again** (about 20 seconds), or the bot will crash into the changed part:

```
node games/pulse-runner/make-bot.js
```

## Adding a new game

1. Make a folder for it, for example `games/my-game/`, with an `index.html` and whatever scripts, styles and assets it needs. Use relative paths inside the folder.
2. To let **Esc** return to the arcade, send this from the game (usually on its main menu):
   ```js
   if (window.parent !== window) window.parent.postMessage('exit-game', '*');
   ```
3. Register it in the `GAMES` array at the top of the script in `index.html`:
   ```js
   { id: 'mygame', name: 'My Game', file: 'games/my-game/index.html', desc: 'One line about it.' },
   ```
   Its card appears in the arcade in that position.

Then:

4. Add touch controls, and since phones have no Esc key, handle it the same way: the back button sends the game an `Escape` keydown.
5. Give it a card picture in `CARDS` in `launcher.js` (24×24 pixels drawn with rectangles). Without one, the card shows just the name.
6. Add its files to `FILES` in `sw.js` and change `VERSION`, so the home-screen version works offline.
7. Rebuild the Android app (see [Phones](#phones)).

## Phones

Phones get the same arcade as computers: a "ULT ARCADE, BY ZIXIAO" loading screen for about 2 seconds, then the game cards. Tap a game to play it.

Phones have no Esc key, so a back button sits in the top-left corner while a game is open (on computers too). It does whatever Esc does in that game: pause, go back to the game's menu, or go back to the arcade. The phone's own back gesture, or the browser's back button, does the same.

| Game | Touch controls |
| --- | --- |
| Pulse Runner | Tap to jump, hold to fly. Tap a level card to play |
| Snake | Arrow pad under the field (up, down, left, right). Tap the field to pause. Tap the bottom of the menu for the leaderboard |
| Tic-Tac-Toe | Tap a square. Tap anywhere for the next round |
| Connect 4 | Tap a column |
| Only Up | Hold the `<` `>` buttons at the bottom left to move (you can slide between them; the whole bottom-left corner counts, so a thumb a little off an arrow still walks). Tap JUMP, or anywhere else on the screen, to jump. Press jump a little before you land and keep holding, and you jump the moment you land. The buttons sit clear of the screen edges, and in the Android app the bottom of the left and right edges stop starting Android's back swipe while you climb, so the phone never takes a thumb that's playing. Fingers are read with touch events, which Android's WebView delivers straight away, and a lost finger lift can't leave a button stuck. In the Android app, with the phone turned sideways, the phone's volume buttons also walk: hold the one nearer your left hand to go left and the other to go right (it follows which way you turned the phone). They only do this while you are climbing; when paused, upright, or outside Only Up they change the volume as usual. Web pages and iPhones never receive the volume buttons, so this is Android-app only. The view sits above the buttons so they never cover you. The pause screen has tap-to-restart and sound buttons |
| Pebble Solitaire | Tap a pebble then where it lands, or drag it |

On a tall phone screen, Snake's field turns upright (18×24 instead of 24×18) and Pulse Runner shows at least 16 tiles ahead.

### Android app

`app/` wraps the games in an Android app with [Capacitor](https://capacitorjs.com). The finished file is `app/dist/ULT-Arcade.apk`. Copy it to an Android phone and open it to install. The phone will ask you to allow installing apps from that source. The app runs offline, full screen, with the phone's status bar hidden.

To rebuild it after changing a game:

```bash
cd app
npm run apk
```

That copies the games into `app/www` and builds with the Java, Android SDK and Gradle in `.tools/`, without changing anything else on the computer. It's a debug build: fine for installing on your own phones, but the Google Play Store needs a release build.

#### Updates

The app updates itself from this repository's [Releases](https://github.com/zixiao-14is/ult-arcade/releases). When it opens (and when it comes back on screen, at most once an hour) it checks for a newer release; if there is one, an **UPDATE AVAILABLE** window offers it, on the arcade, never during a game. **UPDATE** downloads the new APK inside the app and opens Android's installer, where you tap **Install**: Android never lets an app installed from a file replace itself without that one tap, and the first time it also asks you to allow installs from ULT Arcade. Progress is kept. (`updater.js` is the window; `MainActivity.java` downloads, checks that the file really is ULT Arcade and newer, and opens the installer.)

To publish a new version, which every installed app then offers:

```bash
cd app
npm run release -- 1.10 "What's new, in a sentence or two."
```

That sets the version in `app/package.json` (the app's version number comes from there: 1.10 is version code 11000), builds the APK, pushes, and makes the GitHub release `v1.10` with `ULT-Arcade.apk`.

**The signing key.** Every build is signed with `app/signing/ult-arcade.keystore`, and Android only installs an update over the app if both were signed with the same key. The key is never uploaded (`*.keystore` is in `.gitignore`), so **keep a copy of that file somewhere safe** (a USB stick or a private cloud folder). Without it, a new build can't update the installed apps: everyone would have to uninstall and install again. Versions up to 1.6 were signed with another computer's key, so a phone with 1.6 or older has to uninstall once and install 1.9 or later by hand; from then on it updates itself.

The website, and the website installed as an app (the browser's **Install** button on a computer, or Add to Home Screen on a phone), need none of this: `sw.js` fetches the newest files whenever there's a connection, so every launch is the latest version, and an app left open reloads itself on the arcade after it's been away for 30 minutes or open for 3 hours. The app is called ULT Arcade (package `com.ultgames.arcade`), set in `app/capacitor.config.json`. `npm run sync` copies the games in without building, and `node scripts/make-icons.js` redraws the app icon and start-up screen.

### iPhone

Apple only allows iPhone apps to be built on a Mac with Xcode, so there's no iPhone app file. Instead, the games are an installable web app:

1. Put this folder on any website with HTTPS. Static hosts such as GitHub Pages, Netlify or Cloudflare Pages work, and no server code is needed.
2. On the iPhone, open the site in Safari, tap Share, then **Add to Home Screen**.

It then opens from the home screen full screen with the ULT Arcade icon, and works offline after the first visit. The same works on Android from Chrome's menu.

## Visitors, accounts, stats and /admin

A browser (or the Android app) gets the next **visitor number** from the server the first time it needs one, kept on that device: its **ULT ID**. That's when the player picks **Continue as guest** or **Sign up**, or opens a game, not just by opening the arcade, so logging in to an account (or as the admin) on a new device never leaves an unused number behind. It shows as small gradient text in the bottom-right corner, on the arcade and inside every game, as `ULT #000042` (or the username, or `ADMIN`). The arcade then sends that visitor's stats: device type (computer, phone/tablet or Android app), visits, time played and opens per game, Pulse Runner bests and attempts per level, Snake best and top 10, Only Up best time, Pebble Solitaire best, and whether cheats are on. It sends them on load, when a game closes, while a game is open (every 10 seconds for an account, every minute for a guest), and when the tab or app is hidden. It also checks in every 30 seconds while the arcade is open (and when a game opens or closes), which is how `/admin` knows who is on the site right now. No email or IP address is stored. Snake's top 10 does include whatever names players typed for it.

### Syncing an account between devices

An account's progress follows it to every device it's logged in on: best scores, attempts, time played, Snake's top 10, and **Only Up's climb** (where you are on the tower). Every save goes to the server, which merges it with what the account's other devices saved (the best of each score; for the climb, the newest one wins) and sends the merged set straight back. A device saves and fetches when the arcade loads, when it comes back on screen, **just before a game opens** (it waits at most 1.5 seconds, so a game starts from what you did on the other device), every 10 seconds while a game is open, and when a game closes. Each check-in also says when the account was last saved, so a device that's sitting on the arcade fetches within 30 seconds of the other device saving. Starting Only Up again (`R` twice) or finishing it counts as the newest climb too, so an old climb from another device doesn't come back.

### Accounts

The **account button** in the top-right corner of the arcade (hidden while a game is open) opens the account window any time. It says **LOG IN / SIGN UP** for a guest, and the username (or **ADMIN**) once logged in, with **Log out** inside. On computers the FPS counter sits just below it on the arcade.

Until a player is logged in, the window also opens by itself once per visit. Logged in to an account or as the admin, it never does. It has three choices:

- **Sign up**: pick a username and password. The ULT ID itself becomes the account, so no progress is lost: the username just shows where `ULT #000042` did (in the corner, in `/admin`, and to online Tic-Tac-Toe opponents).
- **Log in**: an account made before, for example on another device. That device gets the account's best scores, and keeps its own if they're better: the best of both is kept. Logging out goes back to that device's own ULT ID if it had one, and never makes a new one.
- **Log in** also takes the **admin** username and password: the device then shows **ADMIN** and stays the admin until **Log out**, and it plays as the admin's own player number, named **ADMIN** (made the first time the admin logs in, `ult:admin:id`). That number saves and syncs progress between devices like an account, shows as **ADMIN · you** on the admin page, and can't be banned or deleted. The device's guest ID is put away until **Log out**, so the admin is never listed as a guest. Logging in on `/admin` does the same for the arcade in that browser. The account button opens a button to the admin panel, already logged in on the website (for 12 hours). In the Android app the admin page opens inside the app and asks for the password again. **← BACK TO THE ARCADE** at the top of the admin page goes back to the arcade (in the app too).
- **Continue as guest**: keep playing as the ULT ID (made now, on a new device).

**Usernames** are 3–16 letters, numbers or `_`: no spaces (they can't even be typed), at least one letter, unique however they're capitalised. Names like `admin`, `moderator` or `ULT000042` are reserved. A bad-word filter (`ult-shared.js`, the same file on the page and on the server) also reads the name with look-alike numbers and symbols turned back into letters (`5h1t`, `@ss`), with `_` and digits taken out (`f_u_c_k`), and with letters held down (`fuuuuck`). Short words that hide inside normal ones (`ass` in "class") only count as a whole word of the name, so `BigAss` and `big_ass` are caught and `Classic` isn't. To block another word, add it to `ANYWHERE` (bad anywhere in a name) or `WHOLE` (bad only as a whole word) in `ult-shared.js`.

**Passwords** are 6 to 72 characters and are never stored: the server keeps only a salted scrypt hash. The browser is asked to save the username and password in its password manager, and the device stays signed in until **Log out**. Log-in tries are limited to 10 per 15 minutes from one place, and new accounts to 10 an hour.

### Bans

`/admin` has a **Ban** button on every player, in the live list and the full list. A ban is either **temporary** (any number of hours, with 1 hour, 1 day, 7 days and 30 days as shortcuts; it lifts by itself) or **permanent**, with a reason the player sees. A banned player gets a full screen saying **BANNED**, **TEMPORARY BAN** with how long is left and when it ends, or **PERMANENT BAN**, and the reason. It covers the arcade and closes any open game, within 30 seconds, on every device signed in to that account. They can't log in, sign up, save stats or play online Tic-Tac-Toe. **Unban** (the same button, then Unban) lifts it, and the screen goes away within 30 seconds. A ban is on the ULT ID, so a guest who clears their browser's data gets a new ID and isn't banned any more.

### /admin

**`/admin`** (for example https://ult-arcade.vercel.app/admin) logs in as `admin` and shows:

- **Live now**: everyone with the arcade open, what device they're on and what they're playing (or "on the arcade menu"). It refreshes every 15 seconds.
- **Visitors and accounts**: every player with their stats, username (or "guest"), and ban, in three folders: **Ult arcade UUID** (guests, ULT ID only), **Users** (accounts) and **Admins** (ADMIN). Each folder shows how many players it holds and how many are on now; double-click one (or select it and press Enter) to open it, and **← All folders** to go back. Inside, click a player for everything they sent, or a column title to sort. Every player has three buttons (ADMIN only has **Cheats**):
  - **Ban** (see [Bans](#bans)).
  - **Cheats**: switch the cheats below on for that player, on every device they play on. Their arcade picks them up at its next check-in (within 30 seconds) and uses them from the next game they open; **All off** takes them away again. The Cheats column shows what their device reports and, under "given", what you switched on.
  - **Delete**: removes that guest ID or account for good. Unlike a ban, nothing is shown to them and they can keep playing: their record, scores, Tic-Tac-Toe rating, ban and cheats are deleted, an account's username and password stop working (the name is free again), and the number is never handed out again. Their device notices at its next check-in, forgets the ID (and logs out of the account), and carries on as a new guest, with a new number the next time it needs one.
- **Cheats (this device only)**: the same cheats for the browser you're using, saved on the device, not the server. A game with a cheat on shows **CHEATS ON** and saves no best scores:

| Game | Cheat |
| --- | --- |
| Pulse Runner | **Invincible**: spikes and walls can't kill you. **Start at %**: every level starts that far in, reached by playing the bot's run. |
| Only Up | **Fly**: hold jump to fly straight up, even in mid-air, through the platforms; let go to fall and land as normal. The longer you hold, the faster you go: 21 m/s at first, doubling every 1.5 seconds up to 750 m/s (the whole 50 km in about a minute). Letting go starts it slow again. |
| Snake | **Can't die**: go straight through yourself. **Slow motion**: half speed. |
| Tic-Tac-Toe | **Easy bot**: the bot plays random moves. Never in online games. |
| Connect 4 | **Undo**: `U` or `Backspace` (or tap the pink line at the bottom) takes back the last disc, as often as you like, even after a win. |
| Pebble Solitaire | **Remove pebbles**: a **REMOVE** button, then tap any pebble to take it off (`X` on the keyboard). **UNDO** puts it back. |

There are also buttons to set every Pulse Runner level to 100% and to reset this browser's scores.

**Forgot the admin password?** It can't be read back: it's a private (Sensitive) Vercel setting, and it was never in the code. Set a new one instead, in a terminal in the project folder, then redeploy (or push) so it takes effect:

```
npx vercel env rm ADMIN_PASSWORD production
npx vercel env add ADMIN_PASSWORD production
npx vercel deploy --prod
```

Or in the Vercel dashboard: the `ult-arcade` project → **Settings** → **Environment Variables** → `ADMIN_PASSWORD` → **Edit**, then **Deployments** → **Redeploy**. The username is `admin` (unless a Vercel setting `ADMIN_USER` says otherwise).

### How it works

The server part is a few Vercel functions in `api/` (Node, no packages):

| File | What it does |
| --- | --- |
| `api/visit.js` | `POST {token}`: gives a new browser the next number and a secret token, or counts a returning visit; says the username and any ban. With `ping: true`: "still here" for the live list (kept 75 s) |
| `api/stats.js` | `POST {token, stats}`: saves that visitor's latest stats (for an account, the best of the saved and the sent, and the merged set comes back). `pull: true` only fetches |
| `api/account.js` | `POST {do: 'register' / 'login' / 'logout'}`: accounts (see [Accounts](#accounts)) |
| `api/admin/ban.js` | `POST {id, kind: 'temp' / 'perm' / 'none', hours, reason}`: bans and unbans, admin only |
| `api/admin/cheats.js` | `POST {id, cheats}`: switches cheats on or off for one player, admin only |
| `api/admin/delete.js` | `POST {id}`: deletes a guest ID or an account for good, admin only |
| `api/admin/login.js` / `logout.js` | Checks the username and password, then sets or clears a signed admin cookie (12 hours, HttpOnly). At most 10 tries per 15 minutes from one place. |
| `api/admin/visitors.js` | Every visitor record with its Elo, ban and live status, for the admin page only |
| `api/_lib.js` | Database calls, the admin cookie, request limits, password hashing, bans |

In the database: `ult:v:<id>` is a visitor (with `name` once it's an account), `ult:user:<name>` an account (id, salted hash), `ult:tok:<hash>` a device's secret token, `ult:ban:<id>` a ban, `ult:seen:<id>` a live check-in, `ult:cheats:<id>` the cheats the admin gave that player, and `ult:gone:<id>` a number the admin deleted (its tokens no longer count).

`visitor.js` (ULT ID, stats, check-ins), `account.js` (the account window and the ban screen) and `ult-shared.js` (username rules, merging stats) are the browser side, and `admin/index.html` is the admin page. The Android app sends its stats to the website too.

### Setting it up on Vercel (once)

1. **Database:** in the Vercel dashboard, open the `ult-arcade` project → **Storage** → **Create Database** → **Neon** (Postgres; the free plan is plenty) → connect it to the project. Vercel adds its address as `DATABASE_URL` by itself, and the first visit creates the one table it needs (`ult_kv`). Upstash for Redis works too.
2. **Admin password:** run this in the project folder and type the password when it asks. It's stored as a private Vercel setting, never in the code or on GitHub:
   ```
   npx vercel env add ADMIN_PASSWORD production
   ```
3. Redeploy, or push, so the functions pick up both.

Until both are done, the arcade works as before, just without a visitor number, and `/admin` says what's missing.
