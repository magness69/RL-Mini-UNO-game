# Mini-Uno RL

A 1v1 Mini-Uno game where a tabular reinforcement learning agent (Q-Learning, SARSA or Monte Carlo) is trained against random, greedy or self-play opponents. Pure HTML5/CSS3/vanilla JS, no build step: classic `<script>` tags with everything on `window.MiniUno` (load order: `env.js`, `agent.js`, `renderer.js`, `app.js`), so it also runs from `file://`. Built for an M2 RLOC assignment. The RL core (`env.js`, `agent.js`) is done; the UI (`index.html`, `renderer.js`, `app.js`, `styles.css`) is the remaining piece.

## Mini-Uno rules (`env.js`)

- **Deck:** colors `R, B, G, Y` (`numColors` picks 3 or 4). Per color: one 0, two each of 1–4. With `specialCards`: two `skip` and two `draw2` per color, plus 4 `wild` (`W`). Deck is shuffled.
- **Deal:** `handSize` (5) cards each; a random number card starts the discard pile and sets `topColor`; starter is random. Player 0 = agent, player 1 = opponent.
- **Playable cards (`getOptions`):**
  - `wild` → `PLAY_WILD` (chooses a color; defaults to the player's most common color, or `opts.color` for a human).
  - Number card → `PLAY_MATCH_COLOR` if it matches `topColor`; else `PLAY_MATCH_NUMBER` if the top card is a number with the same value.
  - `skip`/`draw2` → `PLAY_ACTION` if color matches `topColor` or the top card is the same special type.
  - If nothing is playable, the only action is `DRAW` (draws 1 card; turn passes).
- **Effects:** `skip` → same player plays again. `draw2` → opponent draws 2, same player plays again. First to empty their hand wins.
- **Edge cases:** empty deck reshuffles the discard (keeping the top card); if still empty, no card is drawn. Game ends at `maxTurns` (200) with `winner = null`, or when someone empties their hand. During training `reset()` redeals if the opponent wins before the agent moves.
- **Opponents (`makeOpponent`):** `random` (uniform over valid actions), `greedy` (fixed priority: action, color, number, wild, draw), `self` (live Q-table, ε = 0.05).

## MDP

- **State** (string): `topColor|matchColor|matchNumber|action|wild|myBucket|oppBucket`, e.g. `R|1|0|0|0|4+|2-3`. The four middle flags indicate whether each play action is currently available; `topColor` is `*` when `includeTopColor` is false; hand-size buckets are `1`, `2-3`, `4+`.
- **Actions:** `PLAY_MATCH_COLOR`, `PLAY_MATCH_NUMBER`, `PLAY_ACTION`, `PLAY_WILD`, `DRAW` (only when no card is playable). Card choice is resolved automatically (prefers the color you hold most of).
- **Rewards:** each agent decision (`step`) gives −0.1, plus +0.2 if the agent played a card. After the agent's move and the opponent's reply, +10 is added for a win or −10 for a loss. A game stopped at `maxTurns` gives neither.

## Algorithms (`agent.js`)

All algorithms share the update rule with learning rate `α` (`alpha`) and discount `γ` (`gamma`):

```
Q(s,a) ← Q(s,a) + α · (target − Q(s,a))
```

Action selection is ε-greedy: random valid action with probability ε, otherwise a random argmax of Q (ties broken randomly). After each episode ε decays: `ε ← max(εMin, ε · epsilonDecay)`.

- **Q-Learning:** off-policy, bootstraps from the best next action.
  `target = r` if done, else `r + γ · max_a' Q(s', a')`.
- **SARSA:** on-policy; samples the next action `a'` with the current ε-greedy policy (if not done),
  `target = r + γ · Q(s', a')`.
- **Monte Carlo:** first-visit, constant α (no 1/N averaging). The full episode trace is stored; on episode end returns are computed backward, `G ← r + γ · G`, and `Q(s,a) ← Q(s,a) + α · (G − Q(s,a))` only on the first visit to each `(s,a)` pair.

Episodes end when the game ends; `history` stores `{reward, win}` per episode, and `wins`/`losses`/`episodes` are tracked.

## GitHub Pages

No build step is needed — the site is static.

1. Put `index.html`, `styles.css`, `env.js`, `agent.js`, `renderer.js`, `app.js` in the repo root (or `/docs`).
2. Push to GitHub.
3. Repo **Settings → Pages → Build and deployment**: Source *Deploy from a branch*, pick `main` and `/ (root)` (or `/docs`), save.
4. Wait for the Pages URL (`https://<user>.github.io/<repo>/`) to publish. Keep the script tags relative and in order so it also works locally via `file://`.
