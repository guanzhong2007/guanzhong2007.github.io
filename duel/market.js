"use strict";
const actors = ["夏棠", "顾远", "沈葵", "路衍"],
  stocks = ["晚潮航运", "栖云科技", "赤屿能源"];
const deck = {
  rise: ["拉升", "选中行情在 12 秒内上涨约 7%", 1],
  fall: ["打压", "选中行情在 12 秒内下跌约 7%", 1],
  bluff: ["虚假繁荣", "先涨 10%，随后回落", 1],
  force: ["强制买入", "2 秒后用目标一半现金买入", 0],
  dump: ["强制卖出", "2 秒后卖出目标一半持仓", 0],
  ice: ["冻结资金", "冻结现金 12 秒，对自己立刻生效", 0],
  lock: ["锁仓", "12 秒内不能卖出所选股票", 0],
  veto: ["豁免", "遭到攻击时抵消一次干扰", 2],
};
const drawCard = () => Object.keys(deck)[Math.floor(Math.random() * 8)];
function table(hero) {
  const tapeOrder = Math.floor(Math.random() * 3);
  const state = {
    time: 0,
    flows: [],
    pending: [],
    history: ["开盘，四位交易员各有 60,000。"],
    id: 0,
    people: [0, 1, 2, 3].map((j) => ({
      id: (j + hero) % 4,
      cash: 60000,
      hold: [0, 0, 0],
      frozen: 0,
      lock: [0, 0, 0],
      hand: [j ? "fall" : "rise", j ? "force" : "ice", "veto"],
      effect: 0,
    })),
    quotes: stocks.map((_, j) => {
      const tape = tapes[(j + tapeOrder) % 3],
        skip = 24 + Math.floor(Math.random() * 22),
        unit = [98, 54, 138][j],
        adjust = (x) => Math.max(8, unit * (1 + 0.024 * (x - tape[skip][0])));
      const bars = tape.slice(skip - 20, skip).map((b) => b.map(adjust));
      return {
        tape: tape.slice(skip, skip + 48).map((b) => b.map(adjust)),
        bars,
        price: unit,
        base: unit,
      };
    }),
  };
  return state;
}
function total(s, p) {
  return p.cash + p.hold.reduce((v, n, i) => v + n * s.quotes[i].price, 0);
}
function log(s, msg) {
  s.history.unshift(msg);
  s.history.length = Math.min(12, s.history.length);
}
function trade(s, who, i, side, n, ratio) {
  const p = s.people[who],
    price = s.quotes[i].price,
    buy = side === "buy";
  if (buy && p.frozen > s.time) return "资金已冻结";
  if (!buy && p.lock[i] > s.time) return "该股票已锁仓";
  const max = buy ? Math.floor(p.cash / price) : p.hold[i];
  if (ratio) n = Math.ceil(max * ratio);
  if (!Number.isSafeInteger(n) || n < 1 || n > max) return buy ? "检查股数或可用现金" : "检查股数或持仓";
  p.cash = Math.round((p.cash + (buy ? -1 : 1) * n * price) * 100) / 100;
  p.hold[i] += buy ? n : -n;
  log(s, actors[p.id] + (buy ? "买入" : "卖出") + stocks[i] + " " + n + " 股");
  return "";
}
function play(s, who, k, i, target) {
  const p = s.people[who],
    card = p.hand[k],
    spec = deck[card];
  if (!spec) return "请重新选牌";
  if (spec[2] === 2) {
    const idx = s.pending.findIndex((a) => a.to === who);
    if (idx < 0) return "遭到干扰时再用豁免";
    s.pending.splice(idx, 1);
  } else if (spec[2] === 1) s.flows.push({ i, card, start: s.time });
  else {
    if (who === target && card !== "ice") return "请选择一位对手";
    if (who === target) p.frozen = s.time + 12;
    else s.pending.push({ key: ++s.id, from: who, to: target, card, i, at: s.time + 2 });
  }
  log(
    s,
    actors[p.id] +
      " → " +
      (spec[2] === 1 ? stocks[i] : actors[s.people[spec[2] === 2 ? who : target].id]) +
      " · " +
      spec[0],
  );
  p.hand.splice(k, 1);
  return "";
}
function step(s) {
  if (s.time >= 480) return;
  const t = ++s.time;
  for (let i = 0; i < 3; i++) {
    const q = s.quotes[i],
      frame = q.tape[Math.floor((t - 1) / 10)],
      k = (t - 1) % 10;
    const path =
      frame[3] > frame[0]
        ? [frame[0], frame[2], frame[1], frame[3]]
        : [frame[0], frame[1], frame[2], frame[3]];
    const sample = (x) => {
      let j = Math.min(2, Math.floor(x * 0.3));
      return path[j] + (path[j + 1] - path[j]) * (x * 0.3 - j);
    };
    let move = sample(k + 1) / sample(k);
    for (const f of s.flows)
      if (f.i === i) {
        let age = t - f.start;
        move *=
          f.card === "bluff" ? (age <= 8 ? 1.012 : 1 / 1.012) : f.card === "rise" ? 1.0057 : 0.9943;
      }
    if (!k) q.bars.push(Array(4).fill(q.price));
    q.price = Math.max(1, Math.round(q.price * move * 100) / 100);
    const b = q.bars.at(-1);
    b[1] = Math.max(b[1], q.price);
    b[2] = Math.min(b[2], q.price);
    b[3] = q.price;
  }
  s.flows = s.flows.filter((f) => t - f.start < (f.card === "bluff" ? 16 : 12));
  for (let a of s.pending.filter((a) => a.at <= t)) {
    const p = s.people[a.to];
    p.effect = t + 2;
    if (a.to && p.hand.includes("veto") && Math.random() < 0.55) {
      p.hand.splice(p.hand.indexOf("veto"), 1);
      log(s, actors[p.id] + "使用豁免");
      continue;
    }
    if (a.card === "ice") p.frozen = t + 12;
    else if (a.card === "lock") p.lock[a.i] = t + 12;
    else {
      let fail = trade(s, a.to, a.i, a.card === "force" ? "buy" : "sell", 0, 0.5);
      if (fail) log(s, deck[a.card][0] + "未生效 · " + fail);
    }
  }
  s.pending = s.pending.filter((a) => a.at > t);
  s.people.forEach((p, j) => {
    if (t % 40 === 0 && t < 480 && p.hand.length < 6) p.hand.push(drawCard());
    if (!j || t >= 480) return;
    if (t % (13 + j * 3) === j) {
      const i = Math.floor(Math.random() * 3);
      trade(
        s,
        j,
        i,
        p.hold[i] && Math.random() < 0.58 ? "sell" : "buy",
        0,
        [0.45, 0.4, 0.25, 0.6][p.id],
      );
    }
    if (t % (36 + j * 4) === j + 18) {
      const idx = j === 1 && t < 60 ? p.hand.indexOf("force") : p.hand.findIndex((x) => x !== "veto");
      if (idx < 0) return;
      let target = s.people
        .map((_, i) => i)
        .filter((n) => n !== j)
        .sort((a, b) => total(s, s.people[b]) - total(s, s.people[a]))[0];
      if (j === 1 && t < 60) target = 0;
      let i = p.hold.indexOf(Math.max(...p.hold));
      play(s, j, idx, i, target);
    }
  });
}
