(function (root) {
  const M = (root.MiniUno = root.MiniUno || {});
  const $ = id => document.getElementById(id);
  const ACTIONS = M.ACTIONS || [];
  const COLORS = M.COLORS || ['R', 'B', 'G', 'Y'];
  const COLOR_NAMES = { R: 'Red', B: 'Blue', G: 'Green', Y: 'Yellow', W: 'Wild' };
  const CHART_WINDOW = 500;
  const CHART_START = 100;
  const FLY_MS = 500;
  const TYPE_CLASS = { num: 'card-num', skip: 'card-skip', draw2: 'card-draw2', wild: 'card-wild' };

  function cardLabel(card) {
    if (card.type === 'num') return String(card.value);
    if (card.type === 'skip') return 'SKIP';
    if (card.type === 'draw2') return '+2';
    if (card.type === 'wild') return 'WILD';
    return card.type;
  }

  function cornerLabel(card) {
    if (card.type === 'num') return String(card.value);
    if (card.type === 'skip') return 'S';
    if (card.type === 'draw2') return '+2';
    if (card.type === 'wild') return 'W';
    return card.type;
  }

  function cardName(card) {
    if (card.type === 'num') return String(card.value);
    if (card.type === 'skip') return 'Skip';
    if (card.type === 'draw2') return '+2';
    if (card.type === 'wild') return 'Wild';
    return card.type;
  }

  function actionLabel(a) {
    return a.replace('PLAY_', '').toLowerCase();
  }

  function span(className, text) {
    const el = document.createElement('span');
    el.className = className;
    el.textContent = text;
    return el;
  }

  function cardEl(card, extraClass) {
    const el = document.createElement('div');
    el.className = 'card card-' + card.color + ' ' + (TYPE_CLASS[card.type] || '') +
      (extraClass ? ' ' + extraClass : '');
    el.appendChild(span('card-shape', ''));
    el.appendChild(span('card-corner card-corner-tl', cornerLabel(card)));
    el.appendChild(span('card-corner card-corner-br', cornerLabel(card)));
    el.appendChild(span('card-value', cardLabel(card)));
    return el;
  }

  function cardBackEl(extraClass) {
    const el = document.createElement('div');
    el.className = 'card card-back' + (extraClass ? ' ' + extraClass : '');
    el.appendChild(span('card-value', 'RL'));
    return el;
  }

  function playerName(p, humanMode) {
    if (p === 0) return 'Agent';
    if (p === 1) return humanMode ? 'You' : 'Opponent';
    return humanMode ? 'AI ' + p : 'Opponent ' + p;
  }

  function describeMove(move, humanMode) {
    const name = playerName(move.player, humanMode);
    if (move.action === 'DRAW') {
      if (!move.drawn) return name + ' drew a card (deck empty)';
      return name + ' drew ' + move.drawn + ' card' + (move.drawn === 1 ? '' : 's');
    }
    if (move.card.type === 'wild') return name + ' played Wild';
    return name + ' played ' + COLOR_NAMES[move.card.color] + ' ' + cardName(move.card);
  }

  const EXTRA_SLOTS = {
    1: ['seat-left'],
    2: ['seat-left', 'seat-right'],
    3: ['seat-ul', 'seat-ur', 'seat-left'],
    4: ['seat-ul', 'seat-ur', 'seat-ml', 'seat-mr']
  };

  class Renderer {
    constructor() {
      this.topCard = $('top-card');
      this.olderDiscards = $('older-discards');
      this.drawDeck = $('draw-deck');
      this.topColor = $('top-color');
      this.deckCount = $('deck-count');
      this.handP0 = $('hand-p0');
      this.handP1 = $('hand-p1');
      this.handP0Count = $('hand-p0-count');
      this.handP1Count = $('hand-p1-count');
      this.p1Label = $('p1-label');
      this.plateP0 = $('plate-p0');
      this.plateP1 = $('plate-p1');
      this.blockP0 = $('block-p0');
      this.blockP1 = $('block-p1');
      this.extraSeats = $('extra-seats');
      this.extraEls = [];
      this.message = $('message');
      this.statusText = $('status-text');
      this.turnInfo = $('turn-info');
      this.qPanel = $('q-panel');
      this.qBadges = $('q-badges');
      this.qState = $('q-state');
      this.statEpisodes = $('stat-episodes');
      this.statWins = $('stat-wins');
      this.statLosses = $('stat-losses');
      this.statWinrate = $('stat-winrate');
      this.statEpsilon = $('stat-epsilon');
      this.chart = $('chart');
      this.wildPicker = $('wild-picker');
      this.controls = $('controls');
      this.btnPlay = $('btn-play');
      this.btnResetGame = $('btn-reset-game');
      this.lastMoveKey = null;
      this.lastHumanMode = null;
      this.flyEl = null;
      this.flyTimer = null;
      this.flyEls = [];
      this.flyTimers = [];
      this.drawPending = null;
      this.arrive = null;
      this.flyingPlay = false;
      this.flyingCardId = null;
      this.currentEnv = null;
      this.currentView = null;
      this.drawHandler = null;
      this.endScreen = $('end-screen');
      this.endConfetti = $('end-confetti');
      this.endCards = $('end-cards');
      this.endKicker = $('end-kicker');
      this.endTitle = $('end-title');
      this.endSubtitle = $('end-subtitle');
      this.endTimer = null;
      this.endKind = null;
      this.endShown = false;
      this.endDismissed = false;
      if (this.drawDeck) {
        this.drawDeck.addEventListener('click', () => {
          if (this.drawDeck.classList.contains('can-draw') && this.drawHandler) this.drawHandler();
        });
      }
    }

    render(env, agent, view) {
      this.currentEnv = env;
      this.currentView = view;
      this.drawHandler = view.onDraw || null;
      if (this.lastHumanMode !== view.humanMode) {
        this.cancelFly();
        this.lastMoveKey = null;
        this.lastHumanMode = view.humanMode;
      }

      const moves = view.moves || [];
      const lastMove = moves.length ? moves[moves.length - 1] : null;
      const key = lastMove ? this.moveKey(env, lastMove) : null;
      if (key && key !== this.lastMoveKey) {
        this.cancelFly();
        this.startFly(env, view, lastMove);
      } else if (!key) {
        this.cancelFly();
      }
      this.lastMoveKey = key;

      this.ensureExtraSeats(env);
      this.renderSeats(env, view);
      this.renderPlates(env);
      this.renderTop(env, view);
      this.renderHands(env, view);
      this.renderMessage(env, view);
      this.renderQ(env, agent, view);
      this.renderStats(agent);
      this.renderChart(agent);
      this.renderWildPicker(env, view);
      this.renderText(view);
      this.renderControls(view);
      this.renderEndScreen(env, view);
    }

    /* Win / lose end screen */

    hideEnd() {
      if (this.endTimer) clearTimeout(this.endTimer);
      this.endTimer = null;
      this.endShown = false;
      this.endKind = null;
      this.endDismissed = false;
      if (this.endScreen) {
        this.endScreen.classList.add('hidden');
        this.endScreen.classList.remove('show', 'end-win', 'end-lose', 'end-draw');
      }
      if (this.endConfetti) this.endConfetti.innerHTML = '';
      if (this.endCards) this.endCards.innerHTML = '';
      if (this.endKicker) this.endKicker.textContent = '';
      if (this.endTitle) this.endTitle.textContent = '';
      if (this.endSubtitle) this.endSubtitle.textContent = '';
    }

    dismissEnd() {
      if (this.endTimer) clearTimeout(this.endTimer);
      this.endTimer = null;
      this.endDismissed = true;
      if (this.endScreen) {
        this.endScreen.classList.add('hidden');
        this.endScreen.classList.remove('show');
      }
    }

    renderEndScreen(env, view) {
      if (!this.endScreen) return;
      const active = !!(view.humanMode && env.done && view.humanDone);
      if (!active) {
        if (this.endShown || this.endTimer || this.endKind || this.endDismissed || !this.endScreen.classList.contains('hidden')) {
          this.hideEnd();
        }
        return;
      }
      if (this.endDismissed || this.endShown || this.endTimer) return;
      const won = env.winner === 1;
      const draw = env.winner === null;
      const kind = draw ? 'draw' : (won ? 'win' : 'lose');
      this.endKind = kind;
      this.endTimer = setTimeout(() => {
        this.endTimer = null;
        const v = this.currentView;
        const e = this.currentEnv;
        if (!v || !e || !v.humanMode || !e.done || !v.humanDone) return;
        if (this.endDismissed) return;
        this.showEnd(kind, e);
      }, 560);
    }

    showEnd(kind, env) {
      if (!this.endScreen) return;
      const sc = this.endScreen;
      sc.classList.remove('hidden', 'end-win', 'end-lose', 'end-draw');
      sc.classList.add('end-' + kind);

      if (this.endCards) {
        this.endCards.innerHTML = '';
        const glyph = kind === 'win' ? 'W' : (kind === 'draw' ? '=' : 'L');
        for (let i = 0; i < 5; i++) {
          const slot = document.createElement('div');
          slot.className = 'end-card-slot slot-' + i;
          slot.style.setProperty('--slot-rot', ((i - 2) * 12) + 'deg');
          slot.style.setProperty('--slot-y', (Math.abs(i - 2) * 9) + 'px');
          slot.style.setProperty('--slot-delay', (0.16 + i * 0.08) + 's');
          const card = document.createElement('div');
          card.className = 'card card-back end-card';
          card.appendChild(span('card-value', glyph));
          slot.appendChild(card);
          this.endCards.appendChild(slot);
        }
      }

      if (this.endConfetti) {
        this.endConfetti.innerHTML = '';
        if (kind === 'win') {
          const colors = ['#ffd166', '#ff5d6c', '#3f8cff', '#3fe0a0', '#b76eff', '#ffe9b0'];
          for (let i = 0; i < 26; i++) {
            const piece = document.createElement('span');
            piece.className = 'confetti-piece';
            piece.style.setProperty('--x', ((i * 37) % 100) + '%');
            piece.style.setProperty('--c', colors[i % colors.length]);
            piece.style.setProperty('--d', (2.4 + (i % 5) * 0.35) + 's');
            piece.style.setProperty('--delay', ((i * 0.17) % 2.4) + 's');
            piece.style.setProperty('--dx', (((i * 23) % 80) - 40) + 'px');
            this.endConfetti.appendChild(piece);
          }
        }
      }

      if (this.endKicker) {
        this.endKicker.textContent = kind === 'win' ? 'VICTORY' : (kind === 'draw' ? 'DRAW' : 'DEFEAT');
      }
      if (this.endTitle) {
        this.endTitle.textContent = kind === 'win' ? 'YOU WIN!' : (kind === 'draw' ? "IT'S A DRAW" : 'YOU LOSE');
      }
      if (this.endSubtitle) {
        if (kind === 'win') {
          this.endSubtitle.textContent = 'You emptied your hand first. The table is yours!';
        } else if (kind === 'draw') {
          this.endSubtitle.textContent = 'Nobody emptied their hand before the turn limit.';
        } else {
          const w = env.winner;
          const who = w === 0 ? 'The Agent' : (w !== null ? 'AI ' + w : 'Your opponent');
          this.endSubtitle.textContent = who + ' emptied their hand first. Run it back?';
        }
      }

      // Restart entrance animations cleanly
      sc.classList.remove('show');
      if (sc.offsetWidth) { void sc.offsetWidth; }
      sc.classList.add('show');
      this.endShown = true;
    }

    moveKey(env, move) {
      return env.turnCount + '|' + move.player + '|' + move.action + '|' +
        (move.card ? move.card.id : 'draw' + move.drawn);
    }

    ensureExtraSeats(env) {
      if (!this.extraSeats) return;
      const n = env.hands ? env.hands.length : 2;
      const want = Math.max(0, n - 2);
      while (this.extraEls.length > want) {
        const extra = this.extraEls.pop();
        if (extra.block.parentNode) extra.block.parentNode.removeChild(extra.block);
      }
      for (let p = 2; p < n; p++) {
        const idx = p - 2;
        if (this.extraEls[idx]) continue;
        const block = document.createElement('div');
        const plate = document.createElement('div');
        plate.className = 'name-plate';
        const name = span('plate-name', '');
        const count = span('hand-count', '');
        plate.appendChild(name);
        plate.appendChild(count);
        const hand = document.createElement('div');
        hand.className = 'hand hand-extra';
        block.appendChild(plate);
        block.appendChild(hand);
        this.extraSeats.appendChild(block);
        this.extraEls[idx] = { block, plate, name, count, hand };
      }
    }

    renderSeats(env, view) {
      const n = env.hands ? env.hands.length : 2;
      const bottomPlayer = view.humanMode ? 1 : 0;
      const stepDeg = 360 / n;

      const refs = [];
      if (this.blockP0) refs[0] = { block: this.blockP0 };
      if (this.blockP1) refs[1] = { block: this.blockP1 };
      this.extraEls.forEach((extra, idx) => {
        const p = idx + 2;
        extra.name.textContent = playerName(p, view.humanMode);
        refs[p] = { block: extra.block };
      });

      for (let p = 0; p < n; p++) {
        if (!refs[p]) continue;
        const block = refs[p].block;
        if (p === bottomPlayer) {
          block.className = 'seat seat-bottom ' + (view.humanMode ? 'seat-human' : 'seat-agent');
          block.style.left = '';
          block.style.top = '';
          block.style.transform = '';
        } else {
          block.className = 'seat seat-top seat-extra ' + (p === 0 ? 'seat-agent' : (p === 1 ? 'seat-human' : ''));
          const angle = (180 + ((p - bottomPlayer + n) % n) * stepDeg) * Math.PI / 180;
          const x = 50 + 35 * Math.sin(angle);
          const y = 50 - 40 * Math.cos(angle);
          block.style.left = x.toFixed(2) + '%';
          block.style.top = y.toFixed(2) + '%';
          block.style.transform = 'translate(-50%, -50%)';
        }
      }

      if (this.p1Label) this.p1Label.textContent = playerName(1, view.humanMode);
      const bottom = view.humanMode ? this.blockP1 : this.blockP0;
      const bottomHand = view.humanMode ? this.handP1 : this.handP0;
      if (this.message && bottom && bottom.insertBefore && this.message.parentNode !== bottom) {
        bottom.insertBefore(this.message, bottomHand);
      }
    }

    /* Card flight animation */

    rect(el) {
      if (!el || !el.getBoundingClientRect) return { left: 0, top: 0, width: 0, height: 0 };
      return el.getBoundingClientRect();
    }

    handFor(player) {
      if (player === 0) return this.handP0;
      if (player === 1) return this.handP1;
      const extra = this.extraEls[player - 2];
      return extra ? extra.hand : this.handP0;
    }

    cancelFly() {
      if (this.flyTimer) clearTimeout(this.flyTimer);
      this.flyTimer = null;
      (this.flyTimers || []).forEach(t => clearTimeout(t));
      this.flyTimers = [];
      if (this.flyEl && this.flyEl.parentNode) this.flyEl.parentNode.removeChild(this.flyEl);
      this.flyEl = null;
      (this.flyEls || []).forEach(el => {
        if (el && el.parentNode) el.parentNode.removeChild(el);
      });
      this.flyEls = [];
      this.drawPending = null;
      this.arrive = null;
      this.flyingPlay = false;
      this.flyingCardId = null;
    }

    startFly(env, view, move) {
      const isPlay = move.action !== 'DRAW';
      if (!isPlay && !move.drawn) return;

      const handEl = this.handFor(move.player);
      const sr = this.rect(isPlay ? handEl : this.drawDeck);
      const dr = this.rect(isPlay ? this.topCard : handEl);
      if ((!sr.width || !sr.height) && (!dr.width || !dr.height)) return;

      if (!isPlay) {
        this.startDrawFly(move, handEl, sr, dr);
        return;
      }

      const isBottom = move.player === (view.humanMode ? 1 : 0);
      const w0 = isBottom ? 70 : 52;
      const h0 = w0 * 1.4;
      const w1 = dr.width || 74;
      const h1 = dr.height || 104;

      const wrap = this.createFlyEl('fly-card fly-play', move.card || null, sr, w0, h0);
      this.flyEl = wrap;
      this.flyingPlay = true;
      this.flyingCardId = move.card ? move.card.id : null;

      const tx = dr.left + dr.width / 2;
      const ty = dr.top + dr.height / 2;
      const raf = root.requestAnimationFrame || (fn => fn());
      raf(() => {
        if (this.flyEl !== wrap) return;
        wrap.classList.add('flying');
        wrap.style.left = tx + 'px';
        wrap.style.top = ty + 'px';
        wrap.style.width = w1 + 'px';
        wrap.style.height = h1 + 'px';
        wrap.style.setProperty('--card-w', w1 + 'px');
        wrap.style.setProperty('--card-h', h1 + 'px');
      });

      this.flyTimer = setTimeout(() => {
        if (this.flyEl === wrap && wrap.parentNode) wrap.parentNode.removeChild(wrap);
        this.flyEl = null;
        this.flyTimer = null;
        const wasPlay = this.flyingPlay;
        this.flyingPlay = false;
        this.flyingCardId = null;
        if (wasPlay && this.currentEnv) {
          this.renderTop(this.currentEnv, this.currentView);
          if (this.topCard) {
            this.topCard.classList.remove('card-landed');
            if (this.topCard.offsetWidth) { void this.topCard.offsetWidth; }
            this.topCard.classList.add('card-landed');
          }
        }
      }, FLY_MS + 20);
    }

    createFlyEl(className, cardData, sr, w, h) {
      const wrap = document.createElement('div');
      wrap.className = className;
      wrap.style.setProperty('--card-w', w + 'px');
      wrap.style.setProperty('--card-h', h + 'px');
      wrap.style.width = w + 'px';
      wrap.style.height = h + 'px';
      wrap.style.left = (sr.left + sr.width / 2) + 'px';
      wrap.style.top = (sr.top + sr.height / 2) + 'px';

      const card = cardData ? cardEl(cardData) : cardBackEl();
      card.classList.add('fly-card-inner');
      wrap.appendChild(card);
      document.body.appendChild(wrap);
      return wrap;
    }

    startDrawFly(move, handEl, sr, dr) {
      const count = move.drawn;
      const player = move.player;
      const view = this.currentView || {};
      const isBottom = player === (view.humanMode ? 1 : 0);
      const isExtra = player >= 2;
      const w0 = Math.min(72, Math.max(48, sr.width || 64));
      const h0 = w0 * 1.42;
      const w1 = isBottom ? 58 : (isExtra ? 40 : 46);
      const h1 = isBottom ? 82 : (isExtra ? 56 : 64);
      const tx = dr.left + dr.width / 2;
      const ty = dr.top + dr.height / 2;

      const DUR = 460;
      const stagger = count > 1 ? Math.min(125, 350 / (count - 1)) : 0;

      this.drawPending = { player, remaining: count, total: count };

      for (let i = 0; i < count; i++) {
        const delay = i * stagger;
        const timer = setTimeout(() => {
          if (!this.drawPending || this.drawPending.player !== player) return;
          const wrap = this.createFlyEl('fly-card fly-draw', null, sr, w0, h0);
          wrap.style.setProperty('--fly-ms', (DUR / 1000) + 's');
          wrap.style.setProperty('--fly-rot', (i % 2 ? 8 : -8) + 'deg');
          wrap.style.setProperty('--fly-from', (i % 2 ? 5 : -5) + 'deg');
          this.flyEls.push(wrap);

          const raf = root.requestAnimationFrame || (fn => fn());
          raf(() => {
            if (!wrap.parentNode) return;
            wrap.classList.add('flying');
            wrap.style.left = tx + 'px';
            wrap.style.top = ty + 'px';
            wrap.style.width = w1 + 'px';
            wrap.style.height = h1 + 'px';
            wrap.style.setProperty('--card-w', w1 + 'px');
            wrap.style.setProperty('--card-h', h1 + 'px');
          });

          const landTimer = setTimeout(() => {
            if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
            this.flyEls = this.flyEls.filter(el => el !== wrap);
            this.landDraw(player);
          }, DUR + 20);
          this.flyTimers.push(landTimer);
        }, delay);
        this.flyTimers.push(timer);
      }
    }

    landDraw(player) {
      if (!this.drawPending || this.drawPending.player !== player) return;
      this.drawPending.remaining = Math.max(0, this.drawPending.remaining - 1);
      const env = this.currentEnv;
      const view = this.currentView;
      if (env && view && env.hands && env.hands[player]) {
        const idx = env.hands[player].length - this.drawPending.remaining - 1;
        this.arrive = { player, index: idx };
        this.renderHands(env, view);
        this.arrive = null;
      }
      if (this.drawPending && this.drawPending.remaining <= 0) this.drawPending = null;
    }

    renderPlates(env) {
      const active = env.hands && !env.done ? env.turn : -1;
      this.plateP0.classList.toggle('active-turn', active === 0);
      this.plateP1.classList.toggle('active-turn', active === 1);
      this.extraEls.forEach((extra, idx) => {
        extra.plate.classList.toggle('active-turn', active === idx + 2);
      });
    }

    renderTop(env, view) {
      const hasGame = !!env.hands;
      this.topCard.className = 'top-card card';
      this.topCard.innerHTML = '';
      if (this.olderDiscards) this.olderDiscards.innerHTML = '';
      if (!hasGame) {
        this.topColor.className = 'color-chip';
        this.topColor.textContent = '–';
        this.deckCount.textContent = '';
        if (this.drawDeck) this.drawDeck.classList.remove('can-draw');
        return;
      }

      let discards = env.discard;
      if (this.flyingPlay && discards.length &&
          discards[discards.length - 1].id === this.flyingCardId) {
        discards = discards.slice(0, -1);
      }

      if (this.olderDiscards) {
        const older = discards.slice(-4, -1);
        older.forEach((card, i) => {
          const el = cardEl(card, 'discard-under');
          el.style.setProperty('--rot', ((i - 1) * (i % 2 ? 7 : -6)) + 'deg');
          this.olderDiscards.appendChild(el);
        });
      }

      const top = discards.length ? discards[discards.length - 1] : null;
      if (top) {
        this.topCard.className = 'top-card card card-' + top.color + ' ' + (TYPE_CLASS[top.type] || '');
        this.topCard.appendChild(span('card-shape', ''));
        this.topCard.appendChild(span('card-corner card-corner-tl', cornerLabel(top)));
        this.topCard.appendChild(span('card-corner card-corner-br', cornerLabel(top)));
        this.topCard.appendChild(span('card-value', cardLabel(top)));
      }
      this.topColor.className = 'color-chip color-chip-' + env.topColor;
      this.topColor.textContent = COLOR_NAMES[env.topColor] || env.topColor;
      this.deckCount.textContent = 'Deck ' + env.deck.length + ' · Discard ' + env.discard.length;

      if (this.drawDeck) {
        const canDraw = view.humanMode && !env.done && env.turn === 1 &&
          !view.aiThinking && ('DRAW' in env.getOptions(1));
        this.drawDeck.classList.toggle('can-draw', canDraw);
        this.drawDeck.title = canDraw ? 'Click to draw a card' : 'Draw pile';
      }
    }

    renderHands(env, view) {
      const n = env.hands ? env.hands.length : 2;
      const handEls = [this.handP0, this.handP1].concat(this.extraEls.map(e => e.hand));
      const countEls = [this.handP0Count, this.handP1Count].concat(this.extraEls.map(e => e.count));

      const playable = {};
      let canDraw = false;
      const myTurn = view.humanMode && env.hands && !env.done && env.turn === 1 && !view.aiThinking;
      if (myTurn) {
        const opts = env.getOptions(1);
        canDraw = 'DRAW' in opts;
        Object.keys(opts).forEach(a => opts[a].forEach(c => { playable[c.id] = a; }));
      }

      for (let p = 0; p < n; p++) {
        const cards = (env.hands && env.hands[p]) || [];
        const handEl = handEls[p];
        const countEl = countEls[p];
        if (!handEl) continue;
        const pending = this.drawPending && this.drawPending.player === p
          ? Math.min(this.drawPending.remaining, cards.length) : 0;
        const shown = cards.length - pending;
        if (countEl) countEl.textContent = env.hands ? '(' + shown + ')' : '';
        handEl.innerHTML = '';
        const faceDown = view.humanMode && p !== 1;
        cards.forEach((card, i) => {
          if (i >= shown) return;
          const el = faceDown ? cardBackEl('hand-card') : cardEl(card, 'hand-card');
          this.fanCard(el, i, cards.length, p);
          if (this.arrive && this.arrive.player === p && this.arrive.index === i) {
            el.classList.add('card-arrive');
            if (el.addEventListener) {
              el.addEventListener('animationend', () => el.classList.remove('card-arrive'), { once: true });
            }
          }
          if (p === 1 && playable[card.id]) {
            el.classList.add('playable');
            el.addEventListener('click', () => view.onCardClick && view.onCardClick(card.id));
          }
          handEl.appendChild(el);
        });
        if (p === 1 && canDraw) {
          const btn = document.createElement('button');
          btn.className = 'btn btn-draw';
          btn.textContent = 'Draw card';
          btn.addEventListener('click', () => view.onDraw && view.onDraw());
          handEl.appendChild(btn);
        }
      }
    }

    fanCard(el, i, n, player) {
      const mid = (n - 1) / 2;
      const offset = i - mid;
      const human = this.currentView && this.currentView.humanMode;
      const bottomSeat = human ? player === 1 : player === 0;
      const extra = player >= 2;
      const spread = extra ? 3.5 : (bottomSeat ? 3.2 : 4.2);
      const arc = extra ? 1.6 : (bottomSeat ? 1.6 : 2.4);
      el.style.setProperty('--rot', (offset * spread).toFixed(2) + 'deg');
      el.style.setProperty('--ty', (Math.abs(offset) * arc).toFixed(1) + 'px');
    }

    renderMessage(env, view) {
      const moves = view.moves || [];
      const last = moves.length ? moves[moves.length - 1] : null;
      let text;
      if (view.humanMode && view.aiThinking && !env.done) {
        const p = env.hands ? env.turn : 0;
        text = p === 0 ? 'Agent is thinking...' : 'AI ' + p + ' is thinking...';
      }
      else if (env.done) text = view.message || '';
      else if (last) text = describeMove(last, view.humanMode);
      else text = view.message || '';
      if (this.message) this.message.textContent = text;
    }

    renderQ(env, agent, view) {
      if (this.qPanel) this.qPanel.classList.toggle('hidden', view.humanMode);
      if (env.done) {
        this.qState.textContent = '(Game over)';
        this.qBadges.innerHTML = '';
        const msg = document.createElement('div');
        msg.className = 'q-gameover';
        msg.textContent = 'Game over';
        this.qBadges.appendChild(msg);
        return;
      }
      let state = '(no game)';
      let valid = [];
      if (env.hands) {
        if (!view.humanMode && agent.current) state = agent.current.state;
        else state = env.getState(0);
        valid = env.getValidActions(0);
      }
      this.qState.textContent = state;
      this.qBadges.innerHTML = '';
      ACTIONS.forEach(a => {
        const badge = document.createElement('div');
        const isValid = valid.indexOf(a) !== -1;
        badge.className = 'q-badge ' + (isValid ? 'q-valid' : 'q-invalid');
        const name = span('q-action', actionLabel(a));
        const value = span('q-value', isValid ? agent.getQ(state, a).toFixed(2) : '–');
        badge.appendChild(name);
        badge.appendChild(value);
        this.qBadges.appendChild(badge);
      });
    }

    renderStats(agent) {
      this.statEpisodes.textContent = agent.episodes;
      this.statWins.textContent = agent.wins;
      this.statLosses.textContent = agent.losses;
      this.statWinrate.textContent = agent.episodes
        ? ((agent.wins / agent.episodes) * 100).toFixed(1) + '%'
        : '–';
      this.statEpsilon.textContent = agent.epsilon.toFixed(3);
    }

    renderChart(agent) {
      const cv = this.chart;
      if (!cv) return;
      const ctx = cv.getContext('2d');
      const w = cv.width, h = cv.height;
      const pad = { l: 32, r: 46, t: 22, b: 16 };
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#1e1333';
      ctx.fillRect(0, 0, w, h);
      ctx.font = '11px monospace';
      ctx.fillStyle = '#cbb8ea';

      const hist = agent.history;
      const first = CHART_START - 1;
      if (hist.length < CHART_START) {
        ctx.fillText('No data yet — starts at episode ' + CHART_START +
          ' (' + hist.length + '/' + CHART_START + ')', 12, h / 2);
        return;
      }

      const n = hist.length;
      const prefixWin = new Float64Array(n + 1);
      const prefixRew = new Float64Array(n + 1);
      for (let i = 0; i < n; i++) {
        prefixWin[i + 1] = prefixWin[i] + hist[i].win;
        prefixRew[i + 1] = prefixRew[i] + hist[i].reward;
      }
      const winFrom = i => Math.max(0, i - CHART_WINDOW + 1);
      const winAt = i => (prefixWin[i + 1] - prefixWin[winFrom(i)]) / (i + 1 - winFrom(i));
      const rewAt = i => (prefixRew[i + 1] - prefixRew[winFrom(i)]) / (i + 1 - winFrom(i));

      const span = n - 1 - first;
      const stride = Math.max(1, Math.floor((span || 1) / 300));
      let rMin = Infinity, rMax = -Infinity;
      for (let i = first; i < n; i += stride) {
        const v = rewAt(i);
        if (v < rMin) rMin = v;
        if (v > rMax) rMax = v;
      }
      const lastV = rewAt(n - 1);
      if (lastV < rMin) rMin = lastV;
      if (lastV > rMax) rMax = lastV;
      if (rMax - rMin < 1e-6) { rMin -= 1; rMax += 1; }
      const rPad = (rMax - rMin) * 0.08;
      rMin -= rPad;
      rMax += rPad;

      const plotW = w - pad.l - pad.r;
      const plotH = h - pad.t - pad.b;
      const xAt = i => pad.l + (span <= 0 ? 0 : (i - first) / span) * plotW;
      const yWin = v => pad.t + (1 - v) * plotH;
      const yRew = v => pad.t + (1 - (v - rMin) / (rMax - rMin)) * plotH;

      ctx.strokeStyle = '#4a3570';
      ctx.lineWidth = 1;
      [0, 0.5, 1].forEach(v => {
        const y = yWin(v);
        ctx.beginPath();
        ctx.moveTo(pad.l, y);
        ctx.lineTo(w - pad.r, y);
        ctx.stroke();
      });

      const plotLine = (valueAt, yAt, color) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        let started = false;
        for (let i = first; i < n; i += stride) {
          const x = xAt(i), y = yAt(valueAt(i));
          if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
        }
        if (started && (n - 1 - first) % stride !== 0 && n - 1 > first) {
          ctx.lineTo(xAt(n - 1), yAt(valueAt(n - 1)));
        }
        ctx.stroke();
      };

      plotLine(rewAt, yRew, '#ffb86b');
      plotLine(winAt, yWin, '#6ef29a');

      ctx.fillStyle = '#6ef29a';
      ctx.fillText('win rate (L)', pad.l, 13);
      ctx.fillStyle = '#ffb86b';
      ctx.fillText('reward (R)', pad.l + 84, 13);
      ctx.fillStyle = '#cbb8ea';
      ctx.fillText('from ep ' + CHART_START + ' · avg ' + CHART_WINDOW, w - pad.r - 140, 13);

      ctx.fillStyle = '#6ef29a';
      ctx.fillText('1', 8, yWin(1) + 4);
      ctx.fillText('0.5', 4, yWin(0.5) + 4);
      ctx.fillText('0', 8, yWin(0) + 4);

      const fmt = v => (Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
      ctx.fillStyle = '#ffb86b';
      ctx.fillText(fmt(rMax), w - pad.r + 4, pad.t + 4);
      ctx.fillText(fmt(rMin), w - pad.r + 4, h - pad.b + 2);
    }

    renderWildPicker(env, view) {
      if (view.wildCardId == null || !env.hands) {
        this.wildPicker.classList.add('hidden');
        this.wildPicker.querySelector('.color-buttons').innerHTML = '';
        return;
      }
      this.wildPicker.classList.remove('hidden');
      const box = this.wildPicker.querySelector('.color-buttons');
      box.innerHTML = '';
      const colors = COLORS.slice(0, env.config.numColors);
      colors.forEach(color => {
        const btn = document.createElement('button');
        btn.className = 'color-btn color-btn-' + color;
        btn.textContent = color;
        btn.addEventListener('click', () => view.onColorPick && view.onColorPick(color));
        box.appendChild(btn);
      });
    }

    renderText(view) {
      this.statusText.textContent = view.status || '';
      this.turnInfo.textContent = view.turnInfo || '';
    }

    renderControls(view) {
      const disabled = !!view.turboRunning;
      this.controls.querySelectorAll('input, select, button').forEach(el => {
        el.disabled = disabled;
      });
      this.btnPlay.textContent = view.playing ? 'Pause' : 'Play';
      this.btnResetGame.classList.toggle('hidden', !(view.humanMode && view.humanDone));
    }
  }

  Object.assign(M, { Renderer });
})(globalThis);
