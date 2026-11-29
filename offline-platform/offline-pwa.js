/* ============================================================
 * offline-pwa.js — 纯净独立离线/线上平台增强（卡通杠铃桌面应用一键生成 + 纯HTML直接下载）
 * 无任何安装包或脚本文件，100% 浏览器原生安全机制，数据保存在本机，支持永久断网运行。
 * ============================================================ */
(function(){
  'use strict';
  var topActions = document.querySelector('.top-actions');
  var statusEl = null;
  var deferredPrompt = null;
  var installBtn = null;
  var isStandalone = Boolean(
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true ||
    (window.menubar && window.menubar.visible === false)
  );

  var miniBarbellSvg = '<svg viewBox="0 0 128 128" width="16" height="16" style="vertical-align:-3px;margin-right:5px;border-radius:4px;flex:0 0 16px" aria-hidden="true">' +
    '<rect x="4" y="4" width="120" height="120" rx="28" fill="#182338"/>' +
    '<g transform="translate(64 64) rotate(-36) scale(0.90) translate(-64 -64)">' +
    '<path d="M30 64Q64 59.5 98 64" fill="none" stroke="#e2e8f0" stroke-width="9" stroke-linecap="round"/>' +
    '<rect x="8" y="46" width="9.5" height="37" rx="4.8" fill="#f59e0b" stroke="#0f172a" stroke-width="3"/>' +
    '<rect x="110.5" y="46" width="9.5" height="37" rx="4.8" fill="#f59e0b" stroke="#0f172a" stroke-width="3"/>' +
    '<rect x="16.5" y="39" width="11" height="51" rx="5.5" fill="#2563eb" stroke="#0f172a" stroke-width="3"/>' +
    '<rect x="100.5" y="39" width="11" height="51" rx="5.5" fill="#2563eb" stroke="#0f172a" stroke-width="3"/>' +
    '<rect x="26.5" y="31" width="13.5" height="66" rx="6.5" fill="#ff5722" stroke="#0f172a" stroke-width="3.5"/>' +
    '<rect x="88" y="31" width="13.5" height="66" rx="6.5" fill="#ff5722" stroke="#0f172a" stroke-width="3.5"/>' +
    '</g></svg>';

  function updateOnlineBadge(swReady){
    if(!statusEl) return;
    if(isStandalone){
      statusEl.textContent = navigator.onLine ? '● 桌面独立应用运行中（已缓存·支持断网）' : '● 桌面独立应用（断网离线运行中）';
      statusEl.style.background = '#e7f6ec';
      statusEl.style.color = '#1e8a52';
      return;
    }
    if(location.protocol === 'file:'){
      statusEl.textContent = '● 本机离线网页模式';
      statusEl.style.background = '#e7f6ec';
      statusEl.style.color = '#1e8a52';
      return;
    }
    if(!navigator.onLine){
      statusEl.textContent = '● 已断网 · 离线正常运行中';
      statusEl.style.background = '#fff4e0';
      statusEl.style.color = '#b26a00';
    } else {
      statusEl.textContent = swReady ? '● 线上独立版（已缓存·支持断网）' : '● 线上独立版（数据存本机）';
      statusEl.style.background = '#e7f6ec';
      statusEl.style.color = '#1e8a52';
    }
  }

  function triggerNativeInstall(){
    if(!deferredPrompt) return false;
    var p = deferredPrompt;
    deferredPrompt = null;
    p.prompt();
    p.userChoice.then(function(choice){
      syncModalPromptState();
      if(choice && choice.outcome === 'accepted'){
        if(installBtn) installBtn.hidden = true;
        var m = document.getElementById('barbellDeskMask');
        if(m) m.classList.remove('on');
      }
    });
    return true;
  }

  function syncModalPromptState(){
    var directBox = document.getElementById('barbellDirectPromptBox');
    if(!directBox) return;
    directBox.style.display = deferredPrompt ? 'block' : 'none';
  }

  function showDesktopGuide(){
    var old = document.getElementById('barbellDeskMask');
    if(old){
      syncModalPromptState();
      old.classList.add('on');
      return;
    }
    var mask = document.createElement('div');
    mask.id = 'barbellDeskMask';
    mask.className = 'mask on';
    mask.innerHTML =
      '<div class="modal" style="width:min(560px,94vw)">' +
        '<div class="modal-head"><h3>制作桌面应用 · 在桌面应用中打开</h3><button class="x" id="closeBarbellDesk" type="button">×</button></div>' +
        '<div class="modal-body" style="padding:20px 24px">' +
          '<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid var(--line)">' +
            '<img src="icon-192.png" alt="奥运卡通杠铃桌面图标" width="76" height="76" style="border-radius:18px;box-shadow:0 8px 22px rgba(15,23,42,.2);flex:0 0 76px">' +
            '<div>' +
              '<div style="font-weight:700;font-size:16px;margin-bottom:4px">专项体能训练工作台 · 卡通杠铃桌面应用</div>' +
              '<span class="tag green" style="font-weight:600">纯净零安装包 · 杀毒软件 100% 放行 · 支持断网运行</span>' +
              '<div class="hint" style="margin-top:6px">直接在浏览器内生成桌面应用并打开，无需下载任何压缩包或脚本程序。</div>' +
            '</div>' +
          '</div>' +
          '<div id="barbellDirectPromptBox" style="display:' + (deferredPrompt ? 'block' : 'none') + ';background:var(--primary-soft);border:1px solid #ffdfd0;border-radius:12px;padding:14px 16px;margin-bottom:12px;text-align:center">' +
            '<div style="font-weight:700;color:var(--primary-dark);margin-bottom:8px">浏览器已就绪：点击下方按钮 1 秒生成桌面杠铃应用并打开</div>' +
            '<button type="button" class="btn primary" id="barbellNowInstallBtn" style="display:inline-flex;align-items:center">' + miniBarbellSvg + '<span>立即安装到桌面并在桌面应用中打开</span></button>' +
          '</div>' +
          '<div style="background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:13px 15px;margin-bottom:12px;line-height:1.75">' +
            '<div style="font-weight:700;margin-bottom:3px">① 首次制作【卡通杠铃桌面应用】并在软件窗口中打开</div>' +
            '<div class="small muted">' +
              '• <b>Edge 浏览器</b>：点击地址栏最右侧 <b>「应用可用 ⊕」</b> 图标，或右上角 <b>⋯ →「应用」→「将此站点作为应用安装」</b> → 勾选「创建桌面快捷方式」并点安装，即自动在<b>独立桌面应用窗口</b>中打开！<br>' +
              '• <b>Chrome 浏览器</b>：点击地址栏最右侧 <b>「安装专项体能训练工作台」</b> 图标，或右上角 <b>⋮ →「投放、保存并分享」→「安装页面为应用…」</b>，点安装后自动在桌面应用中打开！' +
            '</div>' +
          '</div>' +
          '<div style="background:#eef6ff;border:1px solid #cfe3ff;border-radius:12px;padding:13px 15px;line-height:1.75">' +
            '<div style="font-weight:700;color:#1d4ed8;margin-bottom:3px">② 已安装过桌面应用？直接在桌面应用中打开</div>' +
            '<div class="small" style="color:#1e3a8a">点击浏览器地址栏右侧的 <b>「在应用中打开」窗口图标</b>，或直接双击电脑桌面上的<b>奥运卡通杠铃图标</b>，即可进入无地址栏的独立软件窗口（断网亦可直接打开）。</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(mask);
    document.getElementById('closeBarbellDesk').onclick = function(){ mask.classList.remove('on'); };
    var nowBtn = document.getElementById('barbellNowInstallBtn');
    if(nowBtn) nowBtn.onclick = function(){ triggerNativeInstall(); };
    mask.addEventListener('click', function(e){ if(e.target === mask) mask.classList.remove('on'); });
  }

  if(topActions && location.protocol !== 'file:'){
    statusEl = document.createElement('span');
    statusEl.id = 'pwaStatusPill';
    statusEl.className = 'tag green';
    statusEl.style.fontWeight = '600';
    topActions.insertBefore(statusEl, topActions.firstChild);

    var dl = document.createElement('a');
    dl.id = 'pwaDirectHtmlBtn';
    dl.className = 'btn sm';
    dl.href = '篮球体能训练工作台_单文件版.html';
    dl.setAttribute('download', '专项体能训练工作台_离线版.html');
    dl.style.textDecoration = 'none';
    dl.textContent = '直接下载离线网页（.html）';
    topActions.insertBefore(dl, topActions.firstChild.nextSibling);

    if(!isStandalone){
      installBtn = document.createElement('button');
      installBtn.type = 'button';
      installBtn.id = 'pwaInstallBtn';
      installBtn.className = 'btn sm primary';
      installBtn.style.display = 'inline-flex';
      installBtn.style.alignItems = 'center';
      installBtn.innerHTML = miniBarbellSvg + '<span>一键生成桌面应用（杠铃图标）</span>';
      installBtn.addEventListener('click', function(){
        if(!triggerNativeInstall()){
          showDesktopGuide();
        }
      });
      topActions.insertBefore(installBtn, dl);
    }
    updateOnlineBadge(false);
  }

  window.addEventListener('beforeinstallprompt', function(e){
    e.preventDefault();
    deferredPrompt = e;
    if(installBtn) installBtn.hidden = false;
    syncModalPromptState();
  });

  window.addEventListener('appinstalled', function(){
    deferredPrompt = null;
    if(installBtn) installBtn.hidden = true;
    var m = document.getElementById('barbellDeskMask');
    if(m) m.classList.remove('on');
    if(typeof window.toast === 'function'){
      window.toast('卡通杠铃桌面应用已生成，可在桌面直接打开！', 'ok');
    }
  });

  window.addEventListener('online', function(){ updateOnlineBadge(!!(navigator.serviceWorker && navigator.serviceWorker.controller)); });
  window.addEventListener('offline', function(){ updateOnlineBadge(true); });

  if(!isStandalone && location.search && location.search.indexOf('install=1') !== -1){
    try{
      var cleanUrl = location.pathname + location.search.replace(/([?&])install=1(&|$)/, function(_, p1, p2){
        return p1 === '?' && p2 === '&' ? '?' : (p1 === '&' && p2 === '&' ? '&' : '');
      }).replace(/[?&]$/, '') + location.hash;
      history.replaceState(null, '', cleanUrl);
    }catch(e){}
    window.addEventListener('load', function(){
      setTimeout(showDesktopGuide, 180);
    });
  }

  if('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')){
    window.addEventListener('load', function(){
      navigator.serviceWorker.register('./sw.js').then(function(reg){
        if(reg && reg.update) reg.update();
        updateOnlineBadge(true);
      }).catch(function(){});
    });
  }
})();
