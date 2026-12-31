(function (root) {
  const M = (root.MiniUno = root.MiniUno || {});

  const DEFAULT_CONFIG = {
    numPlayers: 2,
    numColors: 3,
    specialCards: true,
    handSize: 5,
    maxTurns: 200,
    includeTopColor: true,
    opponentType: 'random',
    algorithm: 'qlearning',
    alpha: 0.1,
    gamma: 0.95,
    epsilon: 0.3,
    epsilonDecay: 0.9995,
    epsilonMin: 0.02,
    rewards: { win: 10, loss: -10, step: -0.1, shed: 0.2 }
  };

  const COLORS = ['R', 'B', 'G', 'Y'];
  const ACTIONS = ['PLAY_MATCH_COLOR', 'PLAY_MATCH_NUMBER', 'PLAY_ACTION', 'PLAY_WILD', 'DRAW'];

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const bucket = n => (n <= 1 ? '1' : n <= 3 ? '2-3' : '4+');

  class UnoEnv {
    constructor(config = {}) {
      this.config = { ...DEFAULT_CONFIG, ...config,
        rewards: { ...DEFAULT_CONFIG.rewards, ...config.rewards } };
      this.opponent = null; // (env, player) => action
      this.pendingDraw = 0;
    }

    numPlayers() {
      const n = Math.floor(this.config.numPlayers || 2);
      return Math.max(2, Math.min(6, n));
    }

    buildDeck() {
      const deck = [];
      let id = 0;
      const add = (color, type, value = null) => deck.push({ id: id++, color, type, value });
      for (const c of COLORS.slice(0, this.config.numColors)) {
        add(c, 'num', 0);
        for (let v = 1; v <= 4; v++) { add(c, 'num', v); add(c, 'num', v); }
        if (this.config.specialCards) {
          for (const t of ['skip', 'draw2']) { add(c, t); add(c, t); }
        }
      }
      if (this.config.specialCards) for (let i = 0; i < 4; i++) add('W', 'wild');
      return shuffle(deck);
    }

    deal(starter = Math.floor(Math.random() * this.numPlayers())) {
      const n = this.numPlayers();
      this.deck = this.buildDeck();
      this.hands = [];
      for (let p = 0; p < n; p++) this.hands.push(this.deck.splice(0, this.config.handSize));
      const i = this.deck.findIndex(c => c.type === 'num');
      this.discard = this.deck.splice(i, 1);
      this.topColor = this.discard[0].color;
      this.turn = Math.max(0, Math.min(n - 1, starter));
      this.pendingDraw = 0;
      this.turnCount = 0;
      this.done = false;
      this.winner = null;
    }

    get top() { return this.discard[this.discard.length - 1]; }

    // { action: [playable cards] }
    getOptions(p = 0) {
      const top = this.top;
      const groups = {};
      if (this.pendingDraw > 0) {
        const stack = this.hands[p].filter(c => c.type === 'draw2');
        if (stack.length) groups.PLAY_ACTION = stack;
        else groups.DRAW = [];
        return groups;
      }
      for (const c of this.hands[p]) {
        let a = null;
        if (c.type === 'wild') a = 'PLAY_WILD';
        else if (c.type === 'num') {
          if (c.color === this.topColor) a = 'PLAY_MATCH_COLOR';
          else if (top.type === 'num' && c.value === top.value) a = 'PLAY_MATCH_NUMBER';
        } else if (c.color === this.topColor || c.type === top.type) a = 'PLAY_ACTION';
        if (a) (groups[a] = groups[a] || []).push(c);
      }
      if (Object.keys(groups).length === 0) groups.DRAW = [];
      return groups;
    }

    getValidActions(p = 0) {
      const o = this.getOptions(p);
      return ACTIONS.filter(a => a in o);
    }

    getState(p = 0) {
      const o = this.getOptions(p);
      const flags = ['PLAY_MATCH_COLOR', 'PLAY_MATCH_NUMBER', 'PLAY_ACTION', 'PLAY_WILD']
        .map(a => (a in o ? 1 : 0));
      let oppMin = Infinity;
      for (let i = 0; i < this.hands.length; i++) {
        if (i !== p) oppMin = Math.min(oppMin, this.hands[i].length);
      }
      return [this.config.includeTopColor ? this.topColor : '*', ...flags,
        bucket(this.hands[p].length), bucket(oppMin)].join('|');
    }

    favoriteColor(p, skipId) {
      const colors = COLORS.slice(0, this.config.numColors);
      const count = col => this.hands[p].filter(c => c.id !== skipId && c.color === col).length;
      return colors.reduce((best, col) => (count(col) > count(best) ? col : best));
    }

    drawCards(p, n) {
      let drawn = 0;
      for (; drawn < n; drawn++) {
        if (this.deck.length === 0) {
          const top = this.discard.pop();
          this.deck = shuffle(this.discard);
          this.discard = [top];
        }
        if (this.deck.length === 0) break;
        this.hands[p].push(this.deck.pop());
      }
      return drawn;
    }

    // One turn for player p. opts: { cardId, color } (used by the human player)
    play(p, action, opts = {}) {
      if (this.done || p !== this.turn) throw new Error('Not this player\'s turn');
      const cards = this.getOptions(p)[action];
      if (!cards) throw new Error('Invalid action: ' + action);

      const n = this.numPlayers();
      let card = null;
      let drawn = 0;
      let next = (p + 1) % n;

      if (action === 'DRAW') {
        if (this.pendingDraw > 0) {
          drawn = this.drawCards(p, this.pendingDraw);
          this.pendingDraw = 0;
        } else {
          drawn = this.drawCards(p, 1);
        }
      } else {
        const same = c => this.hands[p].filter(x => x.color === c.color).length;
        card = cards.find(c => c.id === opts.cardId) ||
          cards.reduce((best, c) => (same(c) > same(best) ? c : best));
        this.topColor = card.type === 'wild' ? opts.color || this.favoriteColor(p, card.id) : card.color;
        this.hands[p].splice(this.hands[p].indexOf(card), 1);
        this.discard.push(card);

        if (this.hands[p].length === 0) {
          this.done = true;
          this.winner = p;
        } else if (card.type === 'skip') {
          next = (p + 2) % n;
        } else if (card.type === 'draw2') {
          this.pendingDraw += 2;
          next = (p + 1) % n;
        }
      }

      this.turn = next;
      this.turnCount++;
      if (!this.done && this.turnCount >= this.config.maxTurns) this.done = true;
      return { player: p, action, card, drawn };
    }

    runOpponent(log) {
      while (!this.done && this.turn !== 0) {
        const p = this.turn;
        const valid = this.getValidActions(p);
        const a = this.opponent ? this.opponent(this, p) : valid[Math.floor(Math.random() * valid.length)];
        log.push(this.play(p, a));
      }
    }

    // Training API: player 0 is the agent
    reset() {
      do {
        this.deal();
        this.runOpponent([]);
      } while (this.done);
      return this.getState(0);
    }

    step(action) {
      const r = this.config.rewards;
      const log = [this.play(0, action)];
      let reward = r.step + (log[0].card ? r.shed : 0);
      this.runOpponent(log);
      if (this.winner === 0) reward += r.win;
      else if (this.winner !== null) reward += r.loss;
      return {
        state: this.getState(0),
        reward,
        done: this.done,
        winner: this.winner,
        validActions: this.done ? [] : this.getValidActions(0),
        log
      };
    }
  }

  Object.assign(M, { UnoEnv, DEFAULT_CONFIG, ACTIONS, COLORS });
  if (typeof module !== 'undefined') module.exports = M;
})(globalThis);
