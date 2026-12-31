# PROJECT_HANDOFF — Mini-Uno RL

## 1. Overview & Stack
1v1 Mini-Uno played by a tabular RL agent (Q-Learning, SARSA, Monte Carlo) for an M2 RLOC assignment. HTML5 + CSS3 + vanilla JS, no build, GitHub Pages. **Classic `<script>` tags, not ES modules** (must work from `file://`). Everything lives on `window.MiniUno`. Load order: `env.js`, `agent.js`, `renderer.js`, `app.js`. Code style: simple, few comments. UI: dark purple (#140d21–#1e1333), panels #26193f, 2px borders #5b3f8c/#b76eff, retro 90s bevelled cards, pixel/mono font for stats.

## 2. Files
- [DONE] env.js, agent.js (tested: Q-Learning vs random; SARSA, Monte Carlo and self-play still untested), README.md, index.html, renderer.js, app.js
- [TODO] styles.css

## 3. Interfaces
**config** (one shared object, `DEFAULT_CONFIG`): `numPlayers`(2-6), `numColors`(3|4), `specialCards`, `handSize`(5), `maxTurns`(200), `includeTopColor`, `opponentType`('random'|'greedy'|'self'), `algorithm`('qlearning'|'sarsa'|'mc'), `alpha`, `gamma`, `epsilon`, `epsilonDecay`, `epsilonMin`, `rewards{win,loss,step,shed}`

**Card** `{id, color:'R'|'G'|'B'|'Y'|'W', type:'num'|'skip'|'draw2'|'wild', value}`
**Actions** `PLAY_MATCH_COLOR, PLAY_MATCH_NUMBER, PLAY_ACTION, PLAY_WILD, DRAW` (DRAW only if nothing is playable)
**State** `"topColor|matchColor|matchNumber|action|wild|myBucket|oppBucket"`, e.g. `"R|1|0|0|0|4+|2-3"`; buckets `1, 2-3, 4+`; topColor is `*` if `includeTopColor=false`

**UnoEnv(config)** — player 0 = AI, 1 = opponent/human
- `opponent = (env, p) => action`
- `reset() -> state`, `step(action) -> {state, reward, done, winner, validActions, log}` (training/watch; runs opponent turns)
- `deal(starter?)`, `play(p, action, {cardId, color}) -> {player, action, card, drawn}` (human mode, turn by turn)
- `getState(p)`, `getValidActions(p)`, `getOptions(p) -> {action:[cards]}`
- fields: `hands, deck, discard, top, topColor, turn, turnCount, done, winner` (null = turn limit)

**Agent(config)**
- `Q[state][action]`, `getQ(s,a)`, `act(s, valid, eps?)`, `greedy(s, valid)`
- `trainStep(env)` = step result + `{prevState, action}`; `runEpisode(env)`; `train(env, n)`
- `reset()`, `abortEpisode()`; stats `episodes, wins, losses, epsilon, history[{reward,win}]`

**makeOpponent(type, agent)** -> opponent function

**app.js rules**
- Update the config object in place; `env.config` and `agent.config` must be the same object: `const env = new UnoEnv(); const agent = new Agent(env.config);`
- Set `env.opponent = makeOpponent(...)` at start and on change
- Rule change (colors, specials, hand size, includeTopColor): `agent.reset()`. Algorithm/opponent change: `agent.abortEpisode()`
- New epsilon from UI: also set `agent.epsilon`
- Turbo: `agent.train(env, 500)` chunks with `setTimeout`
- After human mode: `agent.abortEpisode()`. Human mode does not learn; AI uses `agent.greedy`

## 4. Edge cases
- Empty deck reshuffles the discard; if still empty, no card is drawn
- Player 0 = agent, player 1 = human in human mode, players 2+ are AI; opponents win counts as loss for any winner != 0
- Skip: next player is skipped ((p+2)%n). +2: stacking — `pendingDraw` accumulates 2 per stacked draw2; next player either stacks another draw2 or draws the full pending amount and loses the turn. With 2 players this returns the turn to the +2 player as before
- If the opponent wins before the agent's first move, `reset()` redeals (slight bias in agent's favor)
- Self-play uses the live Q-table (only player 0's moves train it)
- MC uses constant alpha, not 1/N averaging

## 5. Next step
Write `index.html` + `app.js` + `renderer.js` against section 3 (table, sidebar, Play/Pause/Step/Turbo/Reset/Human, Q badges, win-rate + reward chart).

## 6. UI (index.html, renderer.js, app.js)
All UI hooks live in the shared config object; `app.js` owns `env`, `agent`, `env.opponent = makeOpponent(...)`, Play/Pause timer, Turbo chunks (`agent.train(env, 500)` via `setTimeout`), and Human mode (player 1 = human clicks card / picks wild color via `#wild-picker`; player 0 = AI via `agent.greedy`, no learning). Renderer exports `MiniUno.Renderer` with `render(env, agent, view)`.

Class names used by `renderer.js` / `index.html` (for `styles.css`):
- Layout: `layout`, `table-panel`, `sidebar`, `status-bar`, `status-text`, `turn-info`, `opponent-area`, `center-area`, `info`, `pile`, `player-area`, `q-panel`, `chart-panel`, `controls`, `control-row`, `buttons`, `hidden`
- Cards/hands: `hand`, `hand-p0`, `hand-p1`, `hand-count`, `card`, `card-R`, `card-B`, `card-G`, `card-Y`, `card-W`, `card-back`, `card-value`, `playable`, `top-card`, `top-color`, `color-chip`, `color-chip-R`, `color-chip-B`, `color-chip-G`, `color-chip-Y`, `deck-count`
- Text/Q: `last-move`, `message`, `q-state`, `q-badges`, `q-badge`, `q-valid`, `q-invalid`, `q-action`, `q-value`
- Stats/chart: `stats`, `stat`, `stat-label`, `stat-value`, `chart`
- Controls: `btn`, `btn-play`, `btn-step`, `btn-train`, `btn-reset`, `btn-human`, `btn-new-game`, `btn-draw`
- Wild picker: `wild-picker`, `wild-label`, `color-buttons`, `color-btn`, `color-btn-R`, `color-btn-B`, `color-btn-G`, `color-btn-Y`

Input ids: `cfg-colors`, `cfg-specials`, `cfg-hand-size`, `cfg-top-color`, `cfg-opponent`, `cfg-algorithm`, `cfg-alpha`, `cfg-gamma`, `cfg-epsilon`, `cfg-epsilon-decay`, `cfg-rw-win`, `cfg-rw-loss`, `cfg-rw-step`, `cfg-rw-shed`.
