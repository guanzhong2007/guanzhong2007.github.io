"use strict";
const $ = (id) => document.getElementById(id),
  dlg = $("dialog"),
  graph = $("chart"),
  c = graph.getContext("2d");
const face = (i) =>
  '<span class="face" style="background-position:' +
  (i % 2) * 100 +
  "% " +
  Math.floor(i / 2) * 100 +
  '%"></span>';
let suppress = false,
  hero = 0,
  s,
  active = 0,
  target = 1,
  card = -1,
  running = false,
  notifier,
  loop,
  peek = [],
  drag;
const cash = (v) => Math.floor(v).toLocaleString("en-US"),
  secs = (n) => String(n).padStart(2, "0");
function toast(msg) {
  if (!msg) return;
  $("toast").textContent = msg;
  $("toast").hidden = false;
  clearTimeout(notifier);
  notifier = setTimeout(() => ($("toast").hidden = true), 1800);
}
function choose(i) {
  hero = i;
  $("cast").innerHTML = actors
    .map(
      (a, j) =>
        '<button data-hero="' +
        j +
        '" class="' +
        (j === i ? "pick" : "") +
        '">' +
        face(j) +
        a +
        "</button>",
    )
    .join("");
  const mobile = innerWidth <= 850;
  const side = mobile ? innerWidth : Math.max(innerHeight, innerWidth * 0.6);
  const bg = $("hero");
  bg.style.backgroundSize = side * 2 + "px " + side * 2 + "px";
  bg.style.backgroundPosition =
    -(side - bg.clientWidth) * 0.5 -
    side * (i % 2) +
    "px " +
    (-(side - bg.clientHeight) * 0.41 - side * Math.floor(i / 2)) +
    "px";
  $("quote").textContent = [
    "“先下手，还是等他先出牌？”",
    "“价格会骗人，持仓不会。”",
    "“我喜欢在收盘前翻盘。”",
    "“牌在我手里，急什么。”",
  ][i];
}
$("cast").onclick = (e) => {
  let b = e.target.closest("button");
  if (b) choose(+b.dataset.hero);
};
choose(0);
function chart() {
  if (!s || !graph.clientWidth) return;
  const w = graph.clientWidth,
    h = graph.clientHeight,
    d = Math.min(2, devicePixelRatio);
  graph.width = w * d;
  graph.height = h * d;
  c.setTransform(d, 0, 0, d, 0, 0);
  const bars = s.quotes[active].bars.slice(-Math.min(46, Math.floor(w / 9))),
    lo = Math.min(...bars.map((a) => a[2])),
    hi = Math.max(...bars.map((a) => a[1])),
    y = (v) => 8 + ((hi - v) / (hi - lo || 1)) * (h - 19),
    dx = (w - 49) / bars.length;
  for (let i = 0; i <= 3; i++) {
    let v = lo + ((hi - lo) * i) / 3;
    c.fillStyle = "#ffffff24";
    c.fillRect(0, y(v), w - 49, 1);
    c.fillStyle = "#e7e3d1";
    c.font = "11px sans-serif";
    c.fillText(v.toFixed(2), w - 44, y(v) + 4);
  }
  bars.forEach(([o, high, low, end], i) => {
    const x = (i + 0.5) * dx;
    c.fillStyle = end >= o ? "#ff8169" : "#64dcbc";
    c.fillRect(x - 0.6, y(high), 1.2, Math.max(1, y(low) - y(high)));
    c.fillRect(x - dx * 0.31, Math.min(y(o), y(end)), dx * 0.62, Math.max(2, Math.abs(y(o) - y(end))));
  });
}
new ResizeObserver(chart).observe(graph);
onresize = () => {
  if (!running && !$("lobby").hidden) choose(hero);
};
function paint() {
  const me = s.people[0],
    q = s.quotes[active],
    left = 480 - s.time;
  $("tick").textContent = secs(Math.floor(left / 60)) + ":" + secs(left % 60);
  $("tickers").innerHTML = s.quotes
    .map(
      (a, j) =>
        '<button data-stock="' +
        j +
        '" class="' +
        (j === active ? "pick" : "") +
        '">' +
        stocks[j] +
        '<b style="color:' +
        (a.price >= a.base ? "#ac3521" : "#126356") +
        '">' +
        a.price.toFixed(2) +
        "</b><small>持有 " +
        me.hold[j] +
        " 股</small><small>" +
        ((a.price / a.base - 1) * 100).toFixed(2) +
        "%</small></button>",
    )
    .join("");
  $("ticker").innerHTML =
    stocks[active] + "　" + q.price.toFixed(2) + "<span>10 秒一根 · 红涨绿跌</span>";
  $("impact").textContent =
    s.flows
      .filter((a) => a.i === active)
      .map((a) => deck[a.card][0] + " " + ((a.card === "bluff" ? 16 : 12) + a.start - s.time) + " 秒")
      .join(" · ") || "历史走势改编 · 模拟交易";
  chart();
  $("wallet").innerHTML =
    face(me.id) +
    "净值 <b>" +
    cash(total(s, me)) +
    "</b><small>现金 " +
    cash(me.cash) +
    "</small><small>" +
    (s.time < me.frozen
      ? "冻结 " + (me.frozen - s.time) + "s"
      : "可买 " + Math.floor(me.cash / q.price) + " 股") +
    (me.lock[active] > s.time ? " 锁仓 " + (me.lock[active] - s.time) + "s" : "") +
    "</small>";
  $("deal").textContent =
    "手牌 " +
    me.hand.length +
    "/6 · " +
    (me.hand.length === 6 ? "已满" : left <= 40 ? "收盘前" : "补牌 " + (40 - (s.time % 40)) + "s");
  const hand = me.hand
    .map(
      (id, j) =>
        '<button data-id="' +
        id +
        '" data-card="' +
        j +
        '" title="' +
        deck[id][1] +
        '" class="' +
        (j === card ? "pick" : "") +
        '">' +
        deck[id][0] +
        "</button>",
    )
    .join("");
  if (!drag && $("hand").innerHTML !== hand) $("hand").innerHTML = hand;
  const spec = deck[me.hand[card]];
  $("wallet").classList.toggle("targetMe", target === 0);
  $("explain").textContent = spec ? spec[1] + " · 再点出牌" : "点两次出牌，或拖到行情、头像上。";
  $("rivals").innerHTML = s.people
    .slice(1)
    .map(
      (p, j) =>
        '<div tabindex="0" role="button" data-target="' +
        (j + 1) +
        '" class="rival ' +
        (target === j + 1 ? "pick " : "") +
        (p.effect > s.time ? "shock" : "") +
        '">' +
        face(p.id) +
        "<div>" +
        actors[p.id] +
        "<b>" +
        cash(total(s, p)) +
        "</b>" +
        (p.frozen > s.time ? "<small>冻结中</small>" : "") +
        '</div><button data-peek="' +
        (j + 1) +
        '">查账户</button>' +
        (peek[j + 1] > s.time
          ? "<output>" +
            stocks.map((v, k) => v.slice(0, 2) + " " + p.hold[k]).join(" · ") +
            "　现金 " +
            cash(p.cash) +
            "</output>"
          : "") +
        "</div>",
    )
    .join("");
  $("feed").innerHTML = s.history.map((m) => "<div>" + m + "</div>").join("");
  const danger = s.pending.find((a) => !a.to);
  $("threat").hidden = !danger;
  if (danger)
    $("threat").innerHTML =
      actors[s.people[danger.from].id] +
      " · " +
      deck[danger.card][0] +
      " " +
      (danger.at - s.time) +
      "s " +
      (me.hand.includes("veto") ? "<button data-veto>豁免</button>" : "");
}
function use(idx, i = active, j = target) {
  let msg = play(s, 0, idx, i, j);
  if (msg) toast(msg);
  else {
    card = -1;
    toast(s.history[0]);
  }
  paint();
}
$("session").addEventListener("click", (e) => {
  if (!running || (suppress && e.target.closest("[data-card]"))) return;
  let b = e.target.closest("button,[data-target]");
  if (!b) return;
  let d = b.dataset;
  if (d.stock != null) active = +d.stock;
  else if (d.peek) {
    if (peek[d.peek] > s.time) return;
    peek[d.peek] = s.time + 3;
  } else if (d.target) {
    target = +d.target;
  } else if (d.card != null) {
    if (card === +d.card || d.id === "veto") return use(+d.card);
    card = +d.card;
  } else if (d.veto != null) return use(s.people[0].hand.indexOf("veto"));
  else if (d.b) toast(trade(s, 0, active, d.b, +$("qty").value, +d.r));
  else return;
  paint();
});
$("hand").onpointerdown = (e) => {
  let b = e.target.closest("button");
  if (!b) return;
  b.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, k: +b.dataset.card, b };
};
$("hand").onpointermove = (e) => {
  if (!drag || (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7 && !drag.ghost)) return;
  if (!drag.ghost) {
    drag.ghost = document.createElement("div");
    drag.ghost.className = "lift";
    drag.ghost.textContent = drag.b.textContent;
    document.body.append(drag.ghost);
  }
  drag.ghost.style.left = e.clientX + "px";
  drag.ghost.style.top = e.clientY + "px";
  document.querySelector(".target")?.classList.remove("target");
  document
    .elementFromPoint(e.clientX, e.clientY)
    ?.closest("[data-target],[data-stock],#graph")
    ?.classList.add("target");
};
$("hand").onpointerup = $("hand").onpointercancel = (e) => {
  if (!drag) return;
  const { k, ghost } = drag;
  drag = null;
  if (!ghost) return;
  suppress = true;
  setTimeout(() => (suppress = false), 80);
  ghost.remove();
  const dest = document.querySelector(".target");
  dest?.classList.remove("target");
  if (e.type === "pointercancel" || !dest) return;
  const type = deck[s.people[0].hand[k]]?.[2];
  if ((type === 0 && dest.dataset.target == null) || (type === 1 && dest.dataset.target != null))
    return toast("请拖到" + (type ? "行情" : "人物") + "上");
  use(k, +(dest.dataset.stock ?? active), +(dest.dataset.target ?? target));
};
function halt() {
  running = false;
  clearInterval(loop);
}
function run() {
  dlg.close();
  running = true;
  clearInterval(loop);
  loop = setInterval(() => {
    step(s);
    paint();
    if (s.time === 480) finish();
  }, 1000);
}
function start() {
  s = table(hero);
  peek = [];
  target = 1;
  active = 0;
  card = -1;
  $("lobby").hidden = true;
  $("session").hidden = false;
  paint();
  run();
}
$("start").onclick = start;
function rules() {
  return "<p>每人 60,000，收盘比较现金与持仓总值。先选股票，再用左侧买入、右侧卖出。查账户能看到对手三秒内的持仓。</p><p>每 40 秒自动发牌，最多六张。选中对手和股票后点两次牌，或直接拖动。行情牌作用于所有人，对手干扰延迟 2 秒，可用豁免抵挡。冻结拖到自己的头像立即生效。</p>";
}
function pause(help = false) {
  if (!running) return;
  drag?.ghost?.remove();
  drag = null;
  halt();
  dlg.innerHTML =
    "<h2>" +
    (help ? "玩法说明" : "暂时休市") +
    "</h2>" +
    (help ? rules() : "<p>本局已暂停，刷新将结束对局。</p>") +
    '<button class="go" id="resume">继续交易</button> <button id="quit">结束本局</button>';
  dlg.showModal();
  $("resume").onclick = run;
  $("quit").onclick = () => {
    if (confirm("结束本局并返回选人？")) back();
  };
}
function back() {
  halt();
  dlg.close();
  $("session").hidden = true;
  $("lobby").hidden = false;
  choose(hero);
}
function finish() {
  halt();
  dlg.innerHTML =
    "<h2>收盘结算</h2>" +
    [...s.people]
      .sort((a, b) => total(s, b) - total(s, a))
      .map(
        (p, i) =>
          "<p>" +
          (i + 1) +
          "　" +
          actors[p.id] +
          (p.id === hero ? "（你）" : "") +
          "　" +
          cash(total(s, p)) +
          "</p>",
      )
      .join("") +
    '<button class="go" id="return">再来一局</button>';
  dlg.showModal();
  $("return").onclick = back;
}
$("pause").onclick = () => pause();
$("help").onclick = () => pause(true);
$("guide").onclick = () => {
  dlg.innerHTML =
    "<h2>盘上斗法</h2>" + rules() + "<button onclick=\"this.closest('dialog').close()\">明白了</button>";
  dlg.showModal();
};
dlg.oncancel = (e) => {
  if (!$("session").hidden) {
    e.preventDefault();
    s.time === 480 ? back() : run();
  }
};
onkeydown = (e) => {
  if (e.key === "Escape" && running) {
    if (card !== -1) {
      card = -1;
      paint();
    } else pause();
  }
  if (e.key === "Enter" && e.target.matches(".rival")) e.target.click();
};
document.onvisibilitychange = () => {
  if (document.hidden) pause();
};
addEventListener("message", (e) => {
  if (e.source === parent && e.origin === location.origin && e.data === "pause") pause();
});
