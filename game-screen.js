(() => {
  const d = document, root = d.documentElement;
  const active = () => d.fullscreenElement || d.webkitFullscreenElement;
  const standalone = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
  let locked = false;
  function update() {
    const label = active() ? '退出全屏' : '全屏';
    for (const el of d.querySelectorAll('.fullscreen,#landingTools .fullBtn span')) el.textContent = label;
    const button = d.querySelector('#landingTools .fullBtn');
    if (button) button.setAttribute('aria-label',label);
    if (!active() && locked) {
      locked = false;
      try { screen.orientation.unlock() } catch {}
    }
  }
  function help() {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
    const wechat = /MicroMessenger/i.test(navigator.userAgent);
    const box = d.createElement('dialog');
    box.id = 'screenHelp';
    const already = standalone();
    const text = already ? '已从主屏幕或全屏窗口打开。横过手机可以获得更宽的画面。' :
      (wechat ? '点微信右上角「···」，选择在浏览器打开。' : '') +
      (ios ? '在 Safari 中点「分享」→「添加到主屏幕」。如果看到「作为网页 App 打开」，请开启它。' :
      '在手机浏览器菜单中选择「安装应用」或「添加到主屏幕」。') +
      '从新图标启动游戏，再把手机横过来。';
    box.innerHTML='<strong>'+(already?'已在独立窗口中':'当前浏览器无法直接全屏')+'</strong><p>'+text+'</p><button type="button">知道了</button>';
    const closeButton = box.querySelector('button');
    // A touch that opened the dialog on pointerup can still dispatch a click here.
    let pressed = false;
    closeButton.onpointerdown = () => { pressed = true };
    closeButton.onpointercancel = () => { pressed = false };
    closeButton.onclick = event => { if (!event.detail || pressed) box.close() };
    box.onclose=()=>box.remove();
    d.body.append(box);
    box.showModal();
  }
  window.gameScreen = async function (landscape=false) {
    try {
      if (active() && !landscape) {
        await (d.exitFullscreen || d.webkitExitFullscreen).call(d);
        return;
      }
      if (!active()) {
        const enter = root.requestFullscreen || root.webkitRequestFullscreen;
        if (!enter || standalone()) return help();
        if (root.requestFullscreen) await enter.call(root,{navigationUI:'hide'});
        else await enter.call(root);
      }
      if (landscape && screen.orientation?.lock) {
        try {await screen.orientation.lock('landscape'); locked=true} catch {}
      }
    } catch { help() }
  };
  for(const name of ['fullscreenchange','webkitfullscreenchange']) d.addEventListener(name,update);
  d.addEventListener('DOMContentLoaded',update);
})();
