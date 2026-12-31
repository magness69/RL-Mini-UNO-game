<div align="center">

# Mini-Uno RL

**A 1v1 Mini-Uno card table where a tabular RL agent learns to play against random, greedy or self-play opponents.**

[![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)
[![No build](https://img.shields.io/badge/build-none-brightgreen)](#-how-to-run-locally)
[![GitHub Pages](https://img.shields.io/badge/demo-GitHub%20Pages-222?logo=githubpages&logoColor=white)](https://magness69.github.io/RL-Mini-UNO-game/)
[![Reinforcement Learning](https://img.shields.io/badge/Reinforcement-Learning-8A2BE2?logo=openai&logoColor=white)](#-how-it-learns)

### [▶ Play it live](https://magness69.github.io/RL-Mini-UNO-game/)

<img src="screenshot.png" alt="Mini-Uno RL game table screenshot" width="880">

</div>

## ✨ Features

- 🎴 **Mini-Uno on a 2D card table** — animated cards, fanned hands, draw deck, discard pile, wild color picker, and 2–6 players around the table.
- 🧠 **Three tabular algorithms** — Q-Learning, SARSA and first-visit Monte Carlo, switchable live.
- 🎛️ **Training controls** — Play/Pause, single Step, Train 1000 and Train 10000 (chunked so the UI stays responsive).
- 🆚 **Three opponents** — random, greedy and self-play using the live Q-table.
- 🙋 **Play vs AI** — take the human seat, pick cards and wild colors; the AI replies one move at a time using its greedy policy.
- 📊 **Live introspection** — Q-value badges for every action, episode/win-rate/ε counters, and a moving-average win-rate and reward chart (last 500 episodes).
- ⚙️ **Configurable rules** — 3 or 4 colors, special cards on/off, hand size, include-top-color flag, α, γ, ε, ε decay and all four rewards.
- 🚀 **Zero setup** — HTML, CSS and vanilla JS with classic `<script>` tags; no build step, runs even from `file://`.

## 🧠 How it learns

```mermaid
flowchart LR
    A["Agent<br/>(agent.js)"] -->|"action a"| E["UnoEnv<br/>(env.js)"]
    E -->|"next state s′<br/>reward r<br/>done"| A
```

The agent observes a compact string state, picks a valid action ε-greedily, and updates its Q-table from the step result. Player 0 is the agent; player 1 is the opponent (or the human in human mode). Training runs one full game per episode.

## 📜 Mini-Uno rules (`env.js`)

| Rule | Implementation |
|---|---|
| **Colors** | `R, B, G, Y`; `numColors` (3 or 4) selects how many are in play. |
| **Deck** | Per color: one `0`, two each of `1–4`. With `specialCards`: two `skip` and two `draw2` per color, plus 4 `wild` (`W`). Shuffled. |
| **Players** | `numPlayers` = 2–6. Player 0 is the agent; in Play vs AI, player 1 is you and the other seats are AI. |
| **Deal** | `handSize` (default 5) cards each; a random number card starts the discard pile and sets `topColor`; random starter. |
| **Matching a number** | `PLAY_MATCH_COLOR` if its color equals `topColor`; otherwise `PLAY_MATCH_NUMBER` if the top card is a number with the same value. |
| **Matching an action** | `skip` / `draw2` can be played as `PLAY_ACTION` if the color equals `topColor` or the top card has the same special type. |
| **Wild** | Always playable as `PLAY_WILD`; it sets the new `topColor`. Defaults to the player's most common color (`favoriteColor`) unless a color is supplied. |
| **Drawing** | If nothing is playable, the only action is `DRAW` (draw 1 card, turn passes). While a `draw2` stack is pending, `DRAW` takes the full accumulated penalty instead. |
| **Special effects** | Turn order follows the seats clockwise. `skip`: the next player is skipped. `draw2`: the next player is under threat and may stack another `draw2`; if they cannot, they draw the accumulated total (2 per stacked card) and lose their turn. With 2 players, drawing the penalty returns the turn to the player who played the `draw2`. |
| **Winning** | First player to empty their hand wins. A game reaching `maxTurns` (200) ends with `winner = null`. |
| **Empty deck** | The discard pile is reshuffled (top card kept); if still empty, no card is drawn. |
| **Training edge case** | `reset()` redeals until the agent gets to move (opponent cannot win before the agent's first turn). |

## 🗺️ MDP

### State

A string: `topColor|matchColor|matchNumber|action|wild|myBucket|oppBucket`, e.g. `R|1|0|0|0|4+|2-3`.

| Part | Meaning |
|---|---|
| `topColor` | Current color (`R`, `B`, `G` or `Y`), or `*` when `includeTopColor` is false. |
| `matchColor` | `1` if `PLAY_MATCH_COLOR` is currently valid, else `0`. |
| `matchNumber` | `1` if `PLAY_MATCH_NUMBER` is valid, else `0`. |
| `action` | `1` if `PLAY_ACTION` is valid, else `0`. |
| `wild` | `1` if `PLAY_WILD` is valid, else `0`. |
| `myBucket` | Agent's hand size, bucketed: `1`, `2-3`, `4+`. |
| `oppBucket` | Smallest opponent hand size (nearest threat), same buckets. |

### Actions

| Action | When it is valid |
|---|---|
| `PLAY_MATCH_COLOR` | A number card matches `topColor`. |
| `PLAY_MATCH_NUMBER` | A number card matches the top number's value (and color does not match). |
| `PLAY_ACTION` | A `skip`/`draw2` matches `topColor` or the top card's special type. |
| `PLAY_WILD` | A `wild` card is in hand. |
| `DRAW` | Only when no card is playable. |

When a play action is chosen, the concrete card is resolved automatically (preferring the color the player holds most of), so card identity is hidden from the state.

### Rewards

| Event | Default reward |
|---|---|
| Each agent decision (`step`) | `step` = −0.1 |
| Agent played a card during that decision | `shed` = +0.2 |
| Agent wins (after opponent's reply) | `win` = +10 |
| Any opponent wins (after opponents' replies) | `loss` = −10 |
| Game ends at `maxTurns` | neither win nor loss reward |

All values live in `config.rewards` and can be edited live in the sidebar.

## 🔁 Algorithms (`agent.js`)

All methods use the same tabular update with learning rate **α** (`alpha`) and discount **γ** (`gamma`):

```
Q(s, a) ← Q(s, a) + α · (target − Q(s, a))
```

Actions are chosen ε-greedily: a random valid action with probability ε, otherwise a random argmax of Q (ties broken randomly). After every episode ε decays as `ε ← max(εMin, ε · epsilonDecay)`. Defaults: α = 0.1, γ = 0.95, ε = 0.3, ε decay = 0.9995, εMin = 0.02.

<details>
<summary><strong>Update formulas for the three algorithms</strong></summary>

<br>

**Q-Learning** (off-policy, boots from the best next action):

```
target = r                                  if done
target = r + γ · max_a' Q(s', a')           otherwise
Q(s, a) ← Q(s, a) + α · (target − Q(s, a))
```

**SARSA** (on-policy, uses the next action `a'` actually sampled ε-greedily):

```
a' = ε-greedy(s')                           if not done
target = r                                  if done
target = r + γ · Q(s', a')                  otherwise
Q(s, a) ← Q(s, a) + α · (target − Q(s, a))
```

**Monte Carlo** (first-visit, constant α — no 1/N averaging):

```
# full episode trace stored as [(s0,a0,r0), ..., (sT,aT,rT)]
G = 0
for t = T down to 0:
    G ← r_t + γ · G
    if (s_t, a_t) not visited earlier in the episode:
        Q(s_t, a_t) ← Q(s_t, a_t) + α · (G − Q(s_t, a_t))
```

Episodes end when the game ends; `history` records `{reward, win}` per episode, alongside `episodes`, `wins`, `losses` and the current `epsilon`.

</details>

## 📈 Results

**Q-Learning, one run, 50k training + 100k test games**

| Opponent | Random play | Trained agent |
|---|---:|---:|
| vs Random | 50.3% | 60.1% |
| vs Greedy | 38.4% | 49.0% |

Single run on the default configuration; no error bars or multiple seeds.

## 💻 How to run locally

No install or build step is required.

```bash
# Option 1: open the file directly (works because scripts are classic <script> tags)
open index.html

# Option 2: serve the folder locally
python3 -m http.server 8000
# then open http://localhost:8000
```

Then press **Play**, **Step**, **Train 1000** or **Train 10000** to train, or **Play vs AI** to take the human seat.

**GitHub Pages:** push the repo and set **Settings → Pages → Deploy from a branch → `main` / root**. The live demo is at [magness69.github.io/RL-Mini-UNO-game](https://magness69.github.io/RL-Mini-UNO-game/).

## 📁 Project structure

```
RL_GAME/
├── index.html          # page markup: card table, sidebar controls, chart
├── styles.css          # dark-purple 2D card table, fanned cards, animations
├── env.js              # UnoEnv: deck, rules, state encoding, rewards, step API
├── agent.js            # Agent: Q-table, ε-greedy, Q-learning / SARSA / MC, opponents
├── renderer.js         # DOM rendering: cards, hands, Q badges, message, chart, flight animation
├── app.js              # wires env + agent + UI, human mode pacing, timers
├── screenshot.png      # README screenshot
├── README.md
└── PROJECT_HANDOFF.md  # implementation notes and interfaces
```

Script load order is `env.js → agent.js → renderer.js → app.js`; all shared symbols live on `window.MiniUno`.
