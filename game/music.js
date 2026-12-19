"use strict";
const $ = (id) => document.getElementById(id),
  modal = $("dialog"),
  board = $("board"),
  c = board.getContext("2d");
let pref = {
  keys: ["Digit1", "Digit2", "Digit3", "Digit4", "KeyS", "KeyB"],
  offset: 0,
  strict: false,
  speed: 1,
};
try {
  Object.assign(pref, JSON.parse(localStorage.getItem("tideKeys") || "{}"));
} catch {}
const keyname = (k) => k.replace(/^(Digit|Key)/, ""),
  clock = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const esc = (s) => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
let anim,
  ctx,
  src,
  base,
  paused,
  mode = "menu",
  auto = false,
  chart = [],
  held = {},
  press = {},
  flashes = [],
  combo,
  maxCombo,
  points,
  judged,
  selected = 0,
  db,
  notice;
function toast(s) {
  $("toast").textContent = s;
  $("toast").hidden = false;
  clearTimeout(notice);
  notice = setTimeout(() => ($("toast").hidden = true), 2400);
}
function pop(title, html) {
  modal.innerHTML = "<h2>" + title + "</h2>" + html;
  if (!modal.open) modal.showModal();
}
const closeBtn = '<button class="link" onclick="this.closest(\'dialog\').close()">返回</button>';
function scoreFor(i) {
  try {
    return Number(localStorage.getItem("seaRecord:" + songs[i].id) || 0);
  } catch {
    return 0;
  }
}
// Pair every written beat with a note in the generated instrumental.
function compose(id, name, bpm, bars) {
  const unit = 60 / bpm,
    notes = [],
    patterns =
      id === 1
        ? [
            [0, 1, 2, 3],
            [1, 3, 2, 0],
            [3, 2, 0, 1],
            [0, 2, 3, 1],
          ]
        : [
            [0, 3, 2, 1],
            [2, 0, 1, 3],
            [1, 2, 3, 0],
            [3, 0, 2, 1],
          ];
  for (let bar = 0; bar < bars; bar++)
    for (let beat = 0; beat < 4; beat++) {
      let lane = patterns[bar % 4][beat],
        dir = (bar + beat) % 3 === 0 ? -1 : 1,
        t = (4 * bar + beat + 2) * unit;
      notes.push({ t, lane, dir, len: beat === 2 && bar % 2 === 1 ? unit * 1.45 : 0 });
      if (id === 2 && beat === 0 && bar % 2) notes.push({ t, lane: (lane + 2) % 4, dir, len: 0 });
    }
  return { id, name, bpm, notes, duration: (bars * 4 + 4) * unit };
}
const songs = [compose(1, "潮汐来信", 104, 16), compose(2, "日落之前", 132, 24)];
async function synth(song) {
  const sr = 32000,
    ac = new OfflineAudioContext(2, Math.ceil(sr * song.duration), sr),
    beat = 60 / song.bpm;
  function voice(t, m, d, v, w = "sine", pan = 0) {
    let o = ac.createOscillator(),
      a = ac.createGain(),
      p = ac.createStereoPanner();
    p.pan.value = pan;
    o.type = w;
    o.frequency.value = 440 * 2 ** ((m - 69) / 12);
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(v, t + 0.012);
    a.gain.exponentialRampToValueAtTime(0.00001, t + d);
    o.connect(a).connect(p).connect(ac.destination);
    o.start(t);
    o.stop(t + d);
  }
  const roots = song.id === 1 ? [48, 43, 45, 41, 48, 40, 41, 43] : [45, 41, 48, 43];
  for (let i = 0; i < song.duration / beat - 1; i++) {
    let t = i * beat,
      r = roots[Math.floor(i / 4) % roots.length],
      triad = [0, [45, 40].includes(r) ? 3 : 4, 7, 12];
    if (i % 2 === 0) {
      voice(t, r - 12, beat * 2, 0.23, "triangle");
      triad.slice(0, 3).forEach((n) => voice(t, r + n, beat * 3, 0.063));
    }
    for (let j = 0; j < 2; j++)
      voice(
        t + (j * beat) / 2,
        r + 12 + triad[(i * 2 + j) % 4],
        beat * 0.86,
        0.058,
        "sine",
        j ? 0.45 : -0.45,
      );
    let kick = ac.createOscillator(),
      gain = ac.createGain();
    kick.frequency.setValueAtTime(140, t);
    kick.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    gain.gain.setValueAtTime(i % 2 ? 0.13 : 0.26, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
    kick.connect(gain).connect(ac.destination);
    kick.start(t);
    kick.stop(t + 0.2);
    let drum = ac.createBuffer(1, sr * 0.12, sr),
      arr = drum.getChannelData(0);
    for (let j = 0; j < arr.length; j++)
      arr[j] = (Math.random() - 0.5) * Math.exp(-j / (i % 2 ? 730 : 210)) * 0.22;
    const hiss = ac.createBufferSource();
    hiss.buffer = drum;
    hiss.connect(ac.destination);
    hiss.start(t + beat * 0.5);
  }
  for (let n of song.notes) {
    let pitch = [72, 74, 76, 79, 81, 84][n.lane + (n.dir < 0 ? 1 : 0)];
    voice(n.t, pitch, n.len + 0.64, 0.15, "triangle");
    voice(n.t + 0.21, pitch, n.len + 0.7, 0.04, "sine", -0.4);
  }
  return ac.startRendering();
}
function menu() {
  mode = "menu";
  $("lobby").hidden = false;
  $("stage").hidden = true;
  $("tracks").innerHTML = songs
    .map(
      (s, i) =>
        '<button class="track ' +
        (selected === i ? "pick" : "") +
        '" data-song="' +
        i +
        '"><span><b>' +
        esc(s.name) +
        "</b><small>" +
        s.notes.length +
        " 拍 · " +
        (s.bpm ? s.bpm + " BPM" : "本地制谱") +
        (scoreFor(i) ? " · 最佳 " + scoreFor(i) : "") +
        "</small></span>" +
        clock(s.duration) +
        "</button>",
    )
    .join("");
  $("tip").textContent =
    "四轨 " +
    pref.keys.slice(0, 4).map(keyname).join(" / ") +
    (pref.strict
      ? "　上加 " + keyname(pref.keys[4]) + "，下加 " + keyname(pref.keys[5])
      : "　·　触屏可直接点轨道") +
    "　·　长柱按住";
}
$("tracks").onclick = (e) => {
  const b = e.target.closest("button");
  if (b) {
    selected = +b.dataset.song;
    menu();
  }
};
$("help").onclick = () =>
  pop(
    "跟着海浪打节拍",
    "<p>每根 K 线从中央出发。红色向上碰 S，绿色向下碰 B。横杠碰线时按对应轨道，实体柱按住到尾端过线再松手。</p><p>触屏直接按住所在轨道，进阶模式要分上下半区。键盘进阶模式下，短音同时按轨道键与方向键，长音只按轨道键。上方始终标 S，下方始终标 B。</p><p>误差 35 毫秒以内为完美，70 毫秒以内为优秀，110 毫秒以内为良好。演示不会写入成绩。Esc 暂停。</p>" +
      closeBtn,
  );
let binding = -1;
$("keys").onclick = () => {
  pop(
    "按键与校准",
    '<p>点下方按键，再按键盘上的新键。</p><div id="bindings"></div><label><input type="checkbox" id="strict"> 进阶组合键</label><label>提前 / 延后判定 <input type="number" min="-500" max="500" step="5" id="offset"> 毫秒</label><small>总是慢半拍就调大，过早就调小。演示时也可用左右方向键微调。</small><label>流速 <select id="speed"><option>0.8</option><option>1</option><option>1.25</option><option>1.5</option></select></label><button class="go" id="save">保存</button>' +
      closeBtn,
  );
  const tmp = pref.keys.slice();
  $("strict").checked = pref.strict;
  $("offset").value = pref.offset;
  $("speed").value = pref.speed;
  function labels() {
    $("bindings").innerHTML = tmp
      .map(
        (k, i) =>
          '<button class="bind" data-i="' +
          i +
          '">' +
          ["轨一", "轨二", "轨三", "轨四", "上 S", "下 B"][i] +
          " " +
          (binding === i ? "…" : keyname(k)) +
          "</button>",
      )
      .join("");
  }
  labels();
  $("bindings").onclick = (e) => {
    if (e.target.dataset.i != null) {
      binding = +e.target.dataset.i;
      labels();
      bindings.children[binding].focus();
    }
  };
  modal.onkeydown = (e) => {
    if (binding < 0 || e.code === "Escape") return;
    e.preventDefault();
    if (!e.code || e.repeat) return;
    if (["Tab", "Space", "Enter"].includes(e.code)) return;
    const j = tmp.indexOf(e.code);
    if (j >= 0) tmp[j] = tmp[binding];
    tmp[binding] = e.code;
    binding = -1;
    labels();
  };
  $("save").onclick = () => {
    pref = {
      keys: tmp,
      offset: Math.min(500, Math.max(-500, +$("offset").value)),
      strict: $("strict").checked,
      speed: +$("speed").value,
    };
    persist();
    modal.close();
    menu();
  };
};
modal.onclose = () => {
  binding = -1;
  modal.onkeydown = null;
};
function persist() {
  try {
    localStorage.setItem("tideKeys", JSON.stringify(pref));
  } catch {
    toast("浏览器未允许保存设置");
  }
}
function store(song) {
  if (!db) return toast("本次可玩，未能写入浏览器曲库");
  const t = db.transaction("tracks", "readwrite");
  t.objectStore("tracks").put(song);
  t.oncomplete = () => toast("已保存在本机曲库");
  t.onabort = () => toast("空间不足，本次可玩但未保存");
}
try {
  const req = indexedDB.open("sea-beats-v1", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("tracks", { keyPath: "id" });
  req.onsuccess = () => {
    db = req.result;
    db.transaction("tracks").objectStore("tracks").getAll().onsuccess = (e) => {
      songs.push(...e.target.result);
      if (mode === "menu") menu();
    };
  };
} catch {}
// Positive changes of low-frequency and broadband energy. Suppress echoes, keep sustained notes.
function analyze(buf) {
  const x = buf.getChannelData(0),
    n = Math.max(1, Math.floor(buf.sampleRate * 0.02)),
    flux = [],
    raw = [];
  let prev = 0,
    lp = 0;
  for (let i = 0; i < x.length; i += n) {
    let sum = 0;
    for (let j = i; j < i + n && j < x.length; j += 2) {
      lp += 0.064 * (x[j] - lp);
      sum += lp * lp * 3 + x[j] * x[j];
    }
    let amp = Math.sqrt(sum / n);
    raw.push(amp);
    flux.push(Math.max(0, amp - prev));
    prev = amp;
  }
  const notes = [];
  let prevT = -1;
  for (let i = 9; i < flux.length - 14; i++) {
    const local = flux.slice(Math.max(0, i - 16), i + 17),
      t = (i * n) / buf.sampleRate;
    if (
      flux[i] < 0.006 ||
      flux[i] < Math.max(...local.slice(Math.max(0, Math.min(i, 16) - 4), Math.min(i, 16) + 5)) ||
      flux[i] * 15 < local.reduce((a, b) => a + b, 0) ||
      t - prevT < 0.29
    )
      continue;
    const j = notes.length,
      wide = raw[i + 9] > 0.54 * raw[i] && j % 4 === 2 && t + 0.55 < buf.duration;
    notes.push({
      t,
      lane: [0, 2, 1, 3, 2, 0, 3, 1][j % 8],
      dir: raw[i + 1] > raw[i] ? -1 : 1,
      len: wide ? 0.42 : 0,
    });
    prevT = t;
  }
  if (notes.length < 3) throw Error("未找到足够的节拍，请换首歌或附上谱面。");
  return notes;
}
$("add").onclick = () => {
  pop(
    "本地制谱",
    '<label>选择音乐<input type="file" accept="audio/*" id="file"></label><label>已有谱面，可选 JSON<input type="file" accept=".json" id="json"></label><small>仅在本机分析。可导入本版导出的谱面，或包含 time、lane（1–4）、direction 和 duration 的 notes 数组。</small><p id="status"></p><button class="go" id="import">分析并加入曲库</button>' +
      closeBtn,
  );
  $("import").onclick = async (e) => {
    const f = $("file").files[0],
      json = $("json").files[0],
      status = $("status");
    if (!f) return (status.textContent = "请先选一首歌");
    if (f.size > 100000000) return (status.textContent = "请使用小于 100 MB 的音乐文件");
    e.target.disabled = true;
    status.textContent = "正在分析节拍…";
    try {
      ctx ??= new AudioContext();
      let buf = await ctx.decodeAudioData(await f.arrayBuffer()),
        notes;
      if (json) {
        notes = JSON.parse(await json.text())
          .notes.map((n) => ({
            t: +n.time,
            lane: +n.lane - 1,
            dir: n.direction === "up" ? -1 : 1,
            len: +(n.duration || 0),
          }))
          .sort((a, b) => a.t - b.t);
        if (
          !notes.length ||
          notes.length > 12000 ||
          notes.some(
            (n) =>
              !Number.isInteger(n.lane) ||
              n.lane < 0 ||
              n.lane > 3 ||
              !(n.t >= 0 && n.len >= 0 && n.t + n.len <= buf.duration),
          )
        )
          throw Error("谱面轨道、时间或长度无效");
      } else notes = analyze(buf);
      const song = {
        id: Date.now(),
        name: f.name.replace(/\.[^.]+$/, ""),
        duration: buf.duration,
        notes,
        file: f,
      };
      store(song);
      songs.push(song);
      selected = songs.length - 1;
      modal.close();
      menu();
    } catch (err) {
      status.textContent = err.message;
      e.target.disabled = false;
    }
  };
};
function exportNotes() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify({
          notes: songs[selected].notes.map((n) => ({
            time: n.t,
            lane: n.lane + 1,
            direction: n.dir < 0 ? "up" : "down",
            duration: n.len,
          })),
        }),
      ],
      { type: "application/json" },
    ),
  );
  a.download = "sea-beats.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const now = () => ctx.currentTime - base - pref.offset / 1000;
function launch(at) {
  src = ctx.createBufferSource();
  src.buffer = songs[selected].buffer;
  src.connect(ctx.destination);
  const delay = at === 0 ? 1.9 : 0.8;
  base = ctx.currentTime + delay - at;
  src.start(ctx.currentTime + delay, at);
  mode = "play";
  held = {};
  press = {};
  cancelAnimationFrame(anim);
  anim = requestAnimationFrame(draw);
}
async function start(demo) {
  if (mode === "loading") return;
  modal.close();
  mode = "loading";
  auto = demo;
  ctx ??= new AudioContext();
  await ctx.resume();
  try {
    const s = songs[selected];
    for (const old of songs) if (old !== s && old.file) delete old.buffer;
    s.buffer ??= s.file ? await ctx.decodeAudioData(await s.file.arrayBuffer()) : await synth(s);
    chart = s.notes.map((n) => ({ ...n, done: false }));
    combo = maxCombo = points = judged = 0;
    flashes = [];
    $("song").textContent = s.name;
    $("lobby").hidden = true;
    $("stage").hidden = false;
    size();
    launch(0);
    if (document.hidden || window.frameElement?.hidden) pause();
  } catch {
    menu();
    toast("音频无法播放，请换用其他文件");
  }
}
$("start").onclick = () => start(false);
$("demo").onclick = () => start(true);
function pause() {
  if (mode !== "play") return;
  paused = Math.max(0, Math.min(ctx.currentTime - base, songs[selected].duration - 0.01));
  cancelAnimationFrame(anim);
  src.stop();
  mode = "pause";
  for (let n of chart)
    if (n.holding) {
      n.holding = false;
      n.t = paused + 0.06;
      n.len = Math.max(0.1, n.end - n.t);
    }
  pop(
    "暂停演奏",
    "<p>" +
      esc(songs[selected].name) +
      "　" +
      clock(paused) +
      '</p><button class="go" id="resume">继续</button><button id="again">重来</button><button id="back">选曲</button><button id="export">导出谱面</button>',
  );
  $("resume").onclick = () => {
    modal.close();
    ctx.resume();
    launch(paused);
  };
  $("again").onclick = () => start(auto);
  $("back").onclick = () => {
    modal.close();
    menu();
  };
  $("export").onclick = exportNotes;
}
$("pause").onclick = pause;
modal.oncancel = (e) => {
  if (mode === "pause" || mode === "results") {
    e.preventDefault();
    modal.close();
    menu();
  }
};
addEventListener("message", (e) => {
  if (e.source === parent && e.origin === location.origin && e.data === "pause") pause();
});
document.onvisibilitychange = () => {
  if (document.hidden) pause();
};
function grade(n, delta) {
  n.done = true;
  judged++;
  let d = Math.abs(delta),
    v = d <= 0.035 ? 1 : d <= 0.07 ? 0.8 : d <= 0.11 ? 0.55 : 0;
  points += v;
  combo = v ? combo + 1 : 0;
  maxCombo = Math.max(combo, maxCombo);
  flashes[n.lane] = {
    dir: n.dir,
    label: v === 1 ? "完美" : v === 0.8 ? "优秀" : v ? "良好" : "错过",
    v,
    until: performance.now() + 360,
  };
}
function hit(l, dir, release = false) {
  if (mode !== "play" || auto) return;
  const t = now();
  if (release) {
    let n = chart.find((n) => !n.done && n.lane === l && n.holding);
    if (n) grade(n, Math.max(n.first, Math.abs(t - n.end) * 0.7));
    return;
  }
  const n = chart.find((n) => !n.done && !n.holding && n.lane === l && Math.abs(t - n.t) <= 0.16);
  if (!n || (pref.strict && !n.len && n.dir !== dir)) return;
  if (n.len) {
    n.holding = true;
    n.first = Math.abs(t - n.t);
    n.end = n.t + n.len;
  } else grade(n, t - n.t);
}
onkeydown = (e) => {
  if (e.repeat || modal.open) return;
  if (mode !== "play") return;
  if (e.code === "Escape") return pause();
  if (auto && ["ArrowLeft", "ArrowRight"].includes(e.code)) {
    pref.offset = Math.max(-500, Math.min(500, pref.offset + (e.code === "ArrowLeft" ? -10 : 10)));
    persist();
    toast("判定偏移 " + pref.offset + " ms");
    return;
  }
  const i = pref.keys.indexOf(e.code);
  if (i < 0) return;
  e.preventDefault();
  held[i] = true;
  press[i] = performance.now();
  if (i < 4) hit(i, held[4] ? -1 : held[5] ? 1 : 0);
  else if (pref.strict)
    for (let l = 0; l < 4; l++)
      if (held[l] && performance.now() - press[l] < 125) hit(l, i === 4 ? -1 : 1);
};
onkeyup = (e) => {
  const i = pref.keys.indexOf(e.code);
  if (i < 0) return;
  delete held[i];
  if (i < 4) hit(i, 0, true);
};
const touches = new Map();
board.onpointerdown = (e) => {
  let r = board.getBoundingClientRect(),
    l = Math.min(3, Math.floor(((e.clientX - r.left) * 4) / r.width));
  touches.set(e.pointerId, l);
  board.setPointerCapture(e.pointerId);
  held[l] = true;
  hit(l, e.clientY - r.top < r.height / 2 ? -1 : 1);
};
board.onpointerup = board.onpointercancel = (e) => {
  let l = touches.get(e.pointerId);
  touches.delete(e.pointerId);
  delete held[l];
  hit(l, 0, true);
};
let w, h;
function size() {
  const ratio = Math.min(2, devicePixelRatio);
  w = board.clientWidth;
  h = board.clientHeight;
  board.width = w * ratio;
  board.height = h * ratio;
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
}
new ResizeObserver(size).observe(board);
function draw() {
  if (mode !== "play") return;
  const t = now(),
    s = songs[selected],
    u = w / 4,
    y = h / 2,
    d = h * 0.375,
    lead = 1.42 / pref.speed;
  c.fillStyle = "#10293b";
  c.globalAlpha = 0.89;
  c.clearRect(0, 0, w, h);
  c.fillRect(0, 0, w, h);
  c.globalAlpha = 1;
  c.textAlign = "center";
  c.font = "bold 15px sans-serif";
  for (let i = 0; i < 4; i++) {
    let x = (i + 0.5) * u,
      f = flashes[i];
    if (f?.until < performance.now()) f = null;
    c.fillStyle = held[i] ? "#ffe5a52c" : "#fff3d40a";
    c.fillRect(i * u + 2, 0, u - 4, h);
    for (let a of [-1, 1]) {
      c.fillStyle = (f?.dir === a && f.v) || held[a === -1 ? 4 : 5] ? "#ffca62" : "#fff7e09c";
      c.fillRect(i * u + 7, y + d * a, u - 14, 2);
      c.fillText(a < 0 ? "S" : "B", x, y + (d + 22) * a + 5);
    }
    c.fillStyle = "#f6e9d7";
    c.fillText(keyname(pref.keys[i]), x, y + 4);
    if (f) {
      c.fillStyle = f.v ? "#ffcb6a" : "#ffb29d";
      c.fillText(f.label, x, y + f.dir * (d - 25));
    }
  }
  for (const n of chart) {
    if (n.done) continue;
    const dt = t - n.t;
    if (dt < -lead) break;
    if (auto && dt >= n.len) {
      grade(n, 0);
      continue;
    }
    if (!auto && dt > (n.holding ? n.len + 0.17 : 0.16)) {
      grade(n, 1);
      continue;
    }
    const x = (n.lane + 0.5) * u,
      a = n.dir,
      r = Math.min(28, u * 0.24),
      head = y + a * d * (1 + dt / lead);
    c.fillStyle = n.holding ? "#ffcd68" : a < 0 ? "#ff8065" : "#60e1bd";
    if (n.len) {
      let tail = y + a * d * Math.max(0, 1 + (dt - n.len) / lead),
        top = dt > 0 ? y + a * d : head;
      c.fillRect(x - r, top, 2 * r, tail - top);
    } else {
      c.fillRect(x - r, head - 3, 2 * r, 6);
      c.fillRect(x - 2, head, 4, -a * Math.min(52, Math.abs(y - head)));
    }
  }
  if (t < 0) {
    c.font = "bold 44px sans-serif";
    c.fillStyle = "#ffe4b7";
    c.fillText(Math.ceil(-t), w / 2, y - 35);
  }
  const score = Math.round((points * 1000000) / chart.length);
  $("line").style.width = Math.max(0, (t / s.duration) * 100) + "%";
  $("time").textContent = clock(Math.max(0, t)) + " / " + clock(s.duration);
  $("combo").textContent = combo + " 连击";
  $("score").textContent = score.toString().padStart(6, "0");
  $("state").textContent = auto
    ? "演示 · ← → 调整判定"
    : "准确率 " + (judged ? (points * 100) / judged : 100).toFixed(1) + "%";
  if (t >= s.duration + 0.25) {
    mode = "results";
    if (!auto)
      try {
        localStorage.setItem("seaRecord:" + s.id, Math.max(scoreFor(selected), score));
      } catch {}
    pop(
      auto ? "演示结束" : "演奏结束",
      "<p>" +
        score +
        " 分 · 最高连击 " +
        maxCombo +
        '</p><button id="replay" class="go">再来一次</button><button id="home">选曲</button><button id="export">导出谱面</button>',
    );
    $("replay").onclick = () => start(false);
    $("home").onclick = () => {
      modal.close();
      menu();
    };
    $("export").onclick = exportNotes;
    return;
  }
  anim = requestAnimationFrame(draw);
}
menu();
