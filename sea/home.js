const $ = (id) => document.getElementById(id),
  home = $("home"),
  player = $("player"),
  scene = $("about");
let sound,
  immersive = false,
  active = "",
  visible = true;
function waves(on) {
  if (on && !sound) {
    sound = new AudioContext();
    const noise = sound.createBuffer(1, sound.sampleRate * 7, sound.sampleRate),
      data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    for (let i = 0; i < 2; i++) {
      const src = sound.createBufferSource(),
        filter = sound.createBiquadFilter(),
        gain = sound.createGain(),
        lfo = sound.createOscillator(),
        depth = sound.createGain();
      src.buffer = noise;
      src.loop = true;
      filter.frequency.value = i ? 1400 : 390;
      gain.gain.value = i ? 0.05 : 0.15;
      depth.gain.value = gain.gain.value * 0.76;
      lfo.frequency.value = i ? 0.215 : 0.133;
      src.connect(filter).connect(gain).connect(sound.destination);
      lfo.connect(depth).connect(gain.gain);
      lfo.start();
      src.start(0, i * 3);
    }
  }
  if (sound) on ? sound.resume() : sound.suspend();
  $("audio").setAttribute("aria-pressed", String(on));
  $("audio").setAttribute("aria-label", on ? "关闭海浪声" : "播放海浪声");
}
$("audio").onclick = () => waves($("audio").ariaPressed !== "true");
function watch() {
  immersive = !immersive;
  document.body.classList.toggle("quiet", immersive);
  for (const el of document.querySelectorAll("header,.down,#works,footer")) el.inert = immersive;
  $("watch").querySelector("span").textContent = immersive ? "回到主页" : "入座看海";
  $("watch").focus({ preventScroll: true });
  scrollTo(0, 0);
}
$("watch").onclick = document.querySelector(".chair").onclick = watch;
const canvas = $("glints"),
  ctx = canvas.getContext("2d"),
  reduce = matchMedia("(prefers-reduced-motion:reduce)");
let last = 0,
  glintFrame;
function schedule() {
  cancelAnimationFrame(glintFrame);
  glintFrame = requestAnimationFrame(render);
}
function render(t) {
  if (!visible || active || reduce.matches) return;
  schedule();
  if (t - last < 34) return;
  last = t;
  const w = canvas.width,
    h = canvas.height,
    m = matchMedia("(max-aspect-ratio:4/5)").matches,
    k = Math.max(w / (m ? 863 : 1859), h / (m ? 1823 : 846));
  const x = w * (m ? 0.5 : 0.75) - (m ? 15 : 110) * k,
    y = h * (m ? 0.72 : 0.55) + (m ? 0 : 75) * k;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#fff8ca";
  for (let i = 0; i < 75; i++) {
    const a = Math.sin(i * 373.1 + t * 0.0023);
    if (a < 0.15) continue;
    ctx.globalAlpha = a * 0.78;
    ctx.fillRect(
      x + Math.sin(i * 57) * k * (m ? 62 : 87) + Math.sin(t * 0.001 + i) * 8,
      y + k * (6 + ((i * 137) % 103)),
      a * 8 * k,
      1.5 * k,
    );
  }
}
new ResizeObserver(() => {
  canvas.width = scene.clientWidth;
  canvas.height = scene.clientHeight;
}).observe(scene);
new IntersectionObserver(([e]) => {
  const prev = visible;
  visible = e.isIntersecting;
  if (visible && !prev) schedule();
}).observe(scene);
reduce.onchange = () => schedule();
schedule();
const games = { game: "K 线节奏音游", duel: "盘上斗法" };
function route() {
  const to = location.hash.slice(1);
  if (immersive) watch();
  if (active) {
    $(active).contentWindow.postMessage("pause", location.origin);
    $(active).hidden = true;
  }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  player.classList.remove("expanded");
  $("full").textContent = "全屏";
  active = Object.hasOwn(games, to) ? to : "";
  home.hidden = !!active;
  player.hidden = !active;
  document.title = (active ? games[to] + " · " : "") + "观众席雅座一位";
  if (!active) {
    if (visible) schedule();
    if (["works", "me", "about"].includes(to)) $(to).scrollIntoView();
    return;
  }
  waves(false);
  $("now").textContent = games[to];
  $("direct").href = to + "/";
  let frame = $(to);
  if (!frame) {
    frame = document.createElement("iframe");
    frame.id = to;
    frame.title = games[to];
    frame.src = to + "/";
    frame.allow = "autoplay; fullscreen";
    $("wait").hidden = false;
    frame.onload = () => {
      if (active === to) {
        $("wait").hidden = true;
        frame.focus();
      }
    };
    $("stage").append(frame);
  } else {
    frame.hidden = false;
    $("wait").hidden = true;
    frame.focus();
  }
}
$("full").onclick = async () => {
  if (document.fullscreenElement) return document.exitFullscreen();
  if (!player.classList.contains("expanded"))
    try {
      await player.requestFullscreen();
    } catch {}
  player.classList.toggle("expanded");
  $("full").textContent = player.classList.contains("expanded") ? "退出全屏" : "全屏";
  $(active).focus();
};
document.onfullscreenchange = () => {
  if (!document.fullscreenElement) {
    player.classList.remove("expanded");
    $("full").textContent = "全屏";
  }
};
onkeydown = (e) => {
  if (e.key === "Escape" && immersive) watch();
};
onhashchange = route;
route();
