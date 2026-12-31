(function (root) {
  const M = (root.MiniUno = root.MiniUno || {});
  if (typeof require !== 'undefined') require('./env.js');

  const pick = a => a[Math.floor(Math.random() * a.length)];

  class Agent {
    constructor(config) {
      this.config = config; // shared object, so UI changes apply live
      this.reset();
    }

    reset() {
      this.Q = {};
      this.epsilon = this.config.epsilon;
      this.episodes = 0;
      this.wins = 0;
      this.losses = 0;
      this.history = []; // { reward, win }
      this.abortEpisode();
    }

    // call after switching algorithm, rules or mode in the middle of a game
    abortEpisode() {
      this.current = null;
    }

    getQ(s, a) {
      return (this.Q[s] && this.Q[s][a]) || 0;
    }

    update(s, a, target) {
      this.Q[s] = this.Q[s] || {};
      this.Q[s][a] = this.getQ(s, a) + this.config.alpha * (target - this.getQ(s, a));
    }

    greedy(s, valid) {
      const best = Math.max(...valid.map(a => this.getQ(s, a)));
      return pick(valid.filter(a => this.getQ(s, a) === best));
    }

    act(s, valid, epsilon = this.epsilon) {
      return Math.random() < epsilon ? pick(valid) : this.greedy(s, valid);
    }

    // One agent decision + learning. Used by Step, Play and Turbo.
    trainStep(env) {
      if (!this.current) {
        const state = env.reset();
        this.current = { state, action: this.act(state, env.getValidActions(0)), trace: [], total: 0 };
      }
      const ep = this.current;
      const { state: s, action: a } = ep;
      const res = env.step(a);
      const { state: s2, reward: r, done, validActions } = res;
      const { gamma, algorithm } = this.config;
      ep.total += r;

      let a2 = null;
      if (algorithm === 'sarsa') {
        if (!done) a2 = this.act(s2, validActions);
        this.update(s, a, r + (done ? 0 : gamma * this.getQ(s2, a2)));
      } else if (algorithm === 'qlearning') {
        const max = done ? 0 : Math.max(...validActions.map(x => this.getQ(s2, x)));
        this.update(s, a, r + gamma * max);
        if (!done) a2 = this.act(s2, validActions);
      } else {
        ep.trace.push({ s, a, r });
        if (done) this.learnMonteCarlo(ep.trace);
        else a2 = this.act(s2, validActions);
      }

      if (done) this.endEpisode(res.winner, ep.total);
      else Object.assign(ep, { state: s2, action: a2 });
      return { ...res, prevState: s, action: a };
    }

    // first-visit, constant alpha
    learnMonteCarlo(trace) {
      const first = {};
      trace.forEach((t, i) => {
        const key = t.s + '#' + t.a;
        if (!(key in first)) first[key] = i;
      });
      let G = 0;
      for (let i = trace.length - 1; i >= 0; i--) {
        const { s, a, r } = trace[i];
        G = r + this.config.gamma * G;
        if (first[s + '#' + a] === i) this.update(s, a, G);
      }
    }

    endEpisode(winner, total) {
      this.episodes++;
      if (winner === 0) this.wins++;
      else if (winner !== null) this.losses++;
      this.history.push({ reward: total, win: winner === 0 ? 1 : 0 });
      this.epsilon = Math.max(this.config.epsilonMin, this.epsilon * this.config.epsilonDecay);
      this.current = null;
    }

    runEpisode(env) {
      let res;
      do { res = this.trainStep(env); } while (!res.done);
      return res;
    }

    train(env, n) {
      for (let i = 0; i < n; i++) this.runEpisode(env);
    }
  }

  const GREEDY_ORDER = ['PLAY_ACTION', 'PLAY_MATCH_COLOR', 'PLAY_MATCH_NUMBER', 'PLAY_WILD', 'DRAW'];

  function makeOpponent(type, agent) {
    return (env, p) => {
      const valid = env.getValidActions(p);
      if (type === 'greedy') return GREEDY_ORDER.find(a => valid.includes(a));
      if (type === 'self') return agent.act(env.getState(p), valid, 0.05);
      return pick(valid);
    };
  }

  Object.assign(M, { Agent, makeOpponent });
  if (typeof module !== 'undefined') module.exports = M;
})(globalThis);
