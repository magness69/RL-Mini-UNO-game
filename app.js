(function () {
  const { UnoEnv, Agent, makeOpponent, Renderer } = window.MiniUno;
  const $ = id => document.getElementById(id);

  const env = new UnoEnv();
  const agent = new Agent(env.config);
  const renderer = new Renderer();
  env.opponent = makeOpponent(env.config.opponentType, agent);

  let playing = false;
  let playTimer = null;
  let turboRunning = false;
  let turboTotal = 0;
  let turboDone = 0;

  let humanMode = false;
  let humanDone = false;
  let wildCardId = null;
  let pendingMsg = '';
  let lastMoves = [];
  let aiTimer = null;
  let aiThinking = false;
  const AI_DELAY = 1000;

  function buildView() {
    let status = 'Training mode';
    if (turboRunning) status = 'Training… ' + turboDone + '/' + turboTotal;
    else if (humanMode) status = 'Human vs AI';
    else if (playing) status = 'Playing';
    else if (agent.current) status = 'Paused';

    let message = pendingMsg;
    if (env.done) {
      if (env.winner === 0) message = 'Agent wins';
      else if (env.winner === 1) message = humanMode ? 'You win!' : 'Opponent wins';
      else if (env.winner !== null) message = humanMode ? 'AI ' + env.winner + ' wins' : 'Opponent wins';
      else message = 'Draw (turn limit)';
    } else if (humanMode && aiThinking) {
      const p = env.hands ? env.turn : 0;
      message = p === 0 ? 'Agent is thinking...' : 'AI ' + p + ' is thinking...';
    } else if (!humanMode) {
      message = env.hands
        ? 'Press Play or Step to train. Q-values update on every agent decision.'
        : 'Press Play, Step or Train to start.';
    }

    let turnInfo = '';
    if (env.hands) {
      turnInfo = 'Turn ' + env.turnCount + '/' + env.config.maxTurns;
      if (!humanMode) turnInfo += ' · ' + env.config.algorithm + ' vs ' + env.config.opponentType;
    }

    return {
      humanMode,
      humanDone,
      aiThinking,
      wildCardId,
      moves: lastMoves,
      playing,
      turboRunning,
      status,
      message,
      turnInfo,
      onCardClick: humanCardClick,
      onDraw: humanDraw,
      onColorPick: humanPickColor
    };
  }

  function render() {
    renderer.render(env, agent, buildView());
  }

  function stopPlay() {
    playing = false;
    if (playTimer) clearInterval(playTimer);
    playTimer = null;
  }

  function cancelAiTimer() {
    if (aiTimer) clearTimeout(aiTimer);
    aiTimer = null;
    aiThinking = false;
  }

  function exitHuman() {
    cancelAiTimer();
    humanMode = false;
    humanDone = false;
    wildCardId = null;
    pendingMsg = '';
    agent.abortEpisode();
  }

  function newHumanGame() {
    cancelAiTimer();
    env.deal();
    lastMoves = [];
    wildCardId = null;
    pendingMsg = '';
    humanDone = false;
    if (env.done) finishHuman();
    else scheduleAiTurn();
    render();
  }

  function finishHuman() {
    cancelAiTimer();
    humanDone = true;
    if (env.winner === 1) pendingMsg = 'You win!';
    else if (env.winner === 0) pendingMsg = 'Agent wins';
    else if (env.winner !== null) pendingMsg = 'AI ' + env.winner + ' wins';
    else pendingMsg = 'Draw (turn limit)';
  }

  function scheduleAiTurn() {
    if (!humanMode || env.done || env.turn === 1) return;
    if (aiTimer) clearTimeout(aiTimer);
    aiThinking = true;
    aiTimer = setTimeout(() => {
      aiTimer = null;
      aiStep();
    }, AI_DELAY);
  }

  function aiStep() {
    if (!humanMode || env.done || env.turn === 1) {
      aiThinking = false;
      return;
    }
    const p = env.turn;
    const state = env.getState(p);
    const valid = env.getValidActions(p);
    const action = agent.greedy(state, valid);
    lastMoves.push(env.play(p, action));
    if (env.done) {
      aiThinking = false;
      finishHuman();
    } else if (env.turn !== 1) {
      scheduleAiTurn();
    } else {
      aiThinking = false;
    }
    render();
  }

  function findAction(opts, cardId) {
    for (const action of Object.keys(opts)) {
      if (opts[action].some(c => c.id === cardId)) return action;
    }
    return null;
  }

  function humanCardClick(cardId) {
    if (!humanMode || humanDone || aiThinking || aiTimer || env.done || env.turn !== 1) return;
    const opts = env.getOptions(1);
    const action = findAction(opts, cardId);
    if (!action) return;
    if (action === 'PLAY_WILD') {
      wildCardId = cardId;
      render();
      return;
    }
    lastMoves.push(env.play(1, action, { cardId }));
    afterHumanMove();
  }

  function humanPickColor(color) {
    if (!humanMode || humanDone || aiThinking || aiTimer || env.done || env.turn !== 1) return;
    if (wildCardId == null) return;
    const cardId = wildCardId;
    wildCardId = null;
    lastMoves.push(env.play(1, 'PLAY_WILD', { cardId, color }));
    afterHumanMove();
  }

  function humanDraw() {
    if (!humanMode || humanDone || aiThinking || aiTimer || env.done || env.turn !== 1) return;
    lastMoves.push(env.play(1, 'DRAW'));
    afterHumanMove();
  }

  function afterHumanMove() {
    if (env.done) finishHuman();
    else scheduleAiTurn();
    render();
  }

  function startHuman() {
    if (turboRunning) return;
    stopPlay();
    cancelAiTimer();
    agent.abortEpisode();
    humanMode = true;
    newHumanGame();
  }

  function doStep() {
    if (turboRunning) return;
    if (humanMode) exitHuman();
    const res = agent.trainStep(env);
    lastMoves = res.log || [];
    render();
  }

  function togglePlay() {
    if (turboRunning) return;
    if (playing) {
      stopPlay();
      render();
      return;
    }
    if (humanMode) exitHuman();
    playing = true;
    playTimer = setInterval(() => {
      if (turboRunning) return;
      const res = agent.trainStep(env);
      lastMoves = res.log || [];
      render();
    }, 80);
    render();
  }

  function startTurbo(total) {
    if (turboRunning) return;
    stopPlay();
    if (humanMode) exitHuman();
    cancelAiTimer();
    turboRunning = true;
    turboTotal = total;
    turboDone = 0;
    render();
    const chunk = () => {
      agent.train(env, 500);
      turboDone += 500;
      lastMoves = [];
      render();
      if (turboDone < turboTotal) setTimeout(chunk, 0);
      else {
        turboRunning = false;
        render();
      }
    };
    setTimeout(chunk, 0);
  }

  function resetAgent() {
    if (turboRunning) return;
    stopPlay();
    cancelAiTimer();
    if (humanMode) exitHuman();
    agent.reset();
    env.reset();
    lastMoves = [];
    render();
  }

  function onRuleChange() {
    stopPlay();
    if (humanMode) {
      newHumanGame();
      return;
    }
    cancelAiTimer();
    agent.reset();
    env.reset();
    lastMoves = [];
    render();
  }

  function bindControls() {
    const cfg = env.config;

    $('cfg-players').addEventListener('change', e => {
      const v = parseInt(e.target.value, 10);
      if (v >= 2 && v <= 6) {
        cfg.numPlayers = v;
        onRuleChange();
      }
    });
    $('cfg-colors').addEventListener('change', e => {
      cfg.numColors = parseInt(e.target.value, 10);
      onRuleChange();
    });
    $('cfg-specials').addEventListener('change', e => {
      cfg.specialCards = e.target.checked;
      onRuleChange();
    });
    $('cfg-hand-size').addEventListener('change', e => {
      const v = parseInt(e.target.value, 10);
      if (v > 0) {
        cfg.handSize = v;
        onRuleChange();
      }
    });
    $('cfg-top-color').addEventListener('change', e => {
      cfg.includeTopColor = e.target.checked;
      onRuleChange();
    });

    $('cfg-opponent').addEventListener('change', e => {
      cfg.opponentType = e.target.value;
      env.opponent = makeOpponent(cfg.opponentType, agent);
      stopPlay();
      agent.abortEpisode();
      render();
    });
    $('cfg-algorithm').addEventListener('change', e => {
      cfg.algorithm = e.target.value;
      stopPlay();
      agent.abortEpisode();
      render();
    });

    $('cfg-alpha').addEventListener('change', e => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v)) cfg.alpha = v;
    });
    $('cfg-gamma').addEventListener('change', e => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v)) cfg.gamma = v;
    });
    $('cfg-epsilon').addEventListener('change', e => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v)) {
        cfg.epsilon = v;
        agent.epsilon = v;
      }
    });
    $('cfg-epsilon-decay').addEventListener('change', e => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v)) cfg.epsilonDecay = v;
    });

    $('cfg-rw-win').addEventListener('change', e => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v)) cfg.rewards.win = v;
    });
    $('cfg-rw-loss').addEventListener('change', e => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v)) cfg.rewards.loss = v;
    });
    $('cfg-rw-step').addEventListener('change', e => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v)) cfg.rewards.step = v;
    });
    $('cfg-rw-shed').addEventListener('change', e => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v)) cfg.rewards.shed = v;
    });

    $('btn-play').addEventListener('click', togglePlay);
    $('btn-step').addEventListener('click', doStep);
    $('btn-train-1000').addEventListener('click', () => startTurbo(1000));
    $('btn-train-10000').addEventListener('click', () => startTurbo(10000));
    $('btn-reset-agent').addEventListener('click', resetAgent);
    $('btn-human').addEventListener('click', startHuman);
    $('btn-reset-game').addEventListener('click', () => {
      if (humanMode) {
        cancelAiTimer();
        newHumanGame();
      }
    });
    const endAgain = $('btn-end-again');
    if (endAgain) endAgain.addEventListener('click', () => {
      if (humanMode) newHumanGame();
    });
    const endClose = $('btn-end-close');
    if (endClose) endClose.addEventListener('click', () => {
      if (renderer.dismissEnd) renderer.dismissEnd();
    });
  }

  function syncControls() {
    const cfg = env.config;
    $('cfg-players').value = String(cfg.numPlayers || 2);
    $('cfg-colors').value = String(cfg.numColors);
    $('cfg-specials').checked = cfg.specialCards;
    $('cfg-hand-size').value = cfg.handSize;
    $('cfg-top-color').checked = cfg.includeTopColor;
    $('cfg-opponent').value = cfg.opponentType;
    $('cfg-algorithm').value = cfg.algorithm;
    $('cfg-alpha').value = cfg.alpha;
    $('cfg-gamma').value = cfg.gamma;
    $('cfg-epsilon').value = cfg.epsilon;
    $('cfg-epsilon-decay').value = cfg.epsilonDecay;
    $('cfg-rw-win').value = cfg.rewards.win;
    $('cfg-rw-loss').value = cfg.rewards.loss;
    $('cfg-rw-step').value = cfg.rewards.step;
    $('cfg-rw-shed').value = cfg.rewards.shed;
  }

  syncControls();
  bindControls();
  env.reset();
  render();
})();
