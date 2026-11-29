/* ============================================================
 * offline-pwa.js — 独立离线/线上双模平台增强（卡通杠铃桌面应用安装 + 离线下载）
 * 本平台完全独立于私有云端库，所有运动员档案、五维分型与计划均保存在本机浏览器。
 * ============================================================ */
(function(){
  'use strict';
  var topActions = document.querySelector('.top-actions');
  var statusEl = null;
  var deferredPrompt = null;
  var installBtn = null;
  var isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;

  var miniBarbellSvg = '<svg viewBox="0 0 128 128" width="16" height="16" style="vertical-align:-3px;margin-right:5px;border-radius:4px;flex:0 0 16px" aria-hidden="true">' +
    '<rect x="4" y="4" width="120" height="120" rx="28" fill="#182338"/>' +
    '<g transform="translate(64 64) rotate(-36) scale(0.92) translate(-64 -64)">' +
    '<path d="M28 64Q64 59.5 100 64" fill="none" stroke="#e2e8f0" stroke-width="9" stroke-linecap="round"/>' +
    '<rect x="7" y="46" width="10" height="37" rx="4.5" fill="#f59e0b" stroke="#0f172a" stroke-width="3"/>' +
    '<rect x="111" y="46" width="10" height="37" rx="4.5" fill="#f59e0b" stroke="#0f172a" stroke-width="3"/>' +
    '<rect x="16" y="39" width="11" height="51" rx="5" fill="#2563eb" stroke="#0f172a" stroke-width="3"/>' +
    '<rect x="101" y="39" width="11" height="51" rx="5" fill="#2563eb" stroke="#0f172a" stroke-width="3"/>' +
    '<rect x="26" y="30" width="14" height="68" rx="6.5" fill="#ff5722" stroke="#0f172a" stroke-width="3.5"/>' +
    '<rect x="88" y="30" width="14" height="68" rx="6.5" fill="#ff5722" stroke="#0f172a" stroke-width="3.5"/>' +
    '</g></svg>';

  function updateOnlineBadge(swReady){
    if(!statusEl) return;
    if(location.protocol === 'file:'){
      statusEl.textContent = '● 本机离线桌面模式';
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

  function showDesktopGuide(){
    var old = document.getElementById('barbellDeskMask');
    if(old) { old.classList.add('on'); return; }
    var mask = document.createElement('div');
    mask.id = 'barbellDeskMask';
    mask.className = 'mask on';
    mask.innerHTML =
      '<div class="modal" style="width:min(540px,94vw)">' +
        '<div class="modal-head"><h3>下载 / 安装桌面卡通杠铃图标版</h3><button class="x" id="closeBarbellDesk">×</button></div>' +
        '<div class="modal-body" style="text-align:center;padding:22px 24px">' +
          '<img src="icon-192.png" alt="卡通杠铃图标" width="92" height="92" style="border-radius:22px;box-shadow:0 10px 26px rgba(15,23,42,.22);margin-bottom:12px">' +
          '<div style="font-weight:650;font-size:16px;margin-bottom:6px">专项体能训练工作台 · 卡通杠铃桌面版</div>' +
          '<p class="hint" style="margin-bottom:16px;line-height:1.75">支持两种方式在电脑桌面生成带<b>奥运卡通杠铃图标</b>的独立窗口应用：</p>' +
          '<div style="text-align:left;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:13px 15px;margin-bottom:12px;line-height:1.75">' +
            '<b>方式一（推荐 · 浏览器一键安装到桌面）</b><br>' +
            '<span class="small muted">点击 Edge / Chrome 地址栏右侧的 <b>「应用可用 / 安装图标 ⊕」</b>（或浏览器右上角菜单 <b>⋯ → 应用 → 将此站点作为应用安装</b>），勾选「创建桌面快捷方式」，桌面即出现卡通杠铃图标应用。</span>' +
          '</div>' +
          '<div style="text-align:left;background:var(--primary-soft);border:1px solid #ffdfd0;border-radius:12px;padding:13px 15px;margin-bottom:16px;line-height:1.75">' +
            '<b>方式二（纯离线压缩包 · 任意无网电脑生成桌面杠铃图标）</b><br>' +
            '<span class="small muted">下载下方桌面离线完整包（ZIP）并解压，双击里面的 <b>「一键生成桌面杠铃快捷方式.vbs」</b>，即可在 Windows 桌面直接生成卡通杠铃图标独立窗口！</span>' +
            '<div style="margin-top:10px"><a class="btn primary sm" href="篮球体能训练工作台.zip" download="专项体能训练工作台_桌面杠铃图标版.zip" style="text-decoration:none;display:inline-flex;align-items:center">' + miniBarbellSvg + '下载桌面杠铃图标离线包（ZIP）</a></div>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(mask);
    document.getElementById('closeBarbellDesk').onclick = function(){ mask.classList.remove('on'); };
    mask.addEventListener('click', function(e){ if(e.target === mask) mask.classList.remove('on'); });
  }

  if(topActions){
    statusEl = document.createElement('span');
    statusEl.id = 'pwaStatusPill';
    statusEl.className = 'tag green';
    statusEl.style.fontWeight = '600';
    topActions.insertBefore(statusEl, topActions.firstChild);

    var dl = document.createElement('a');
    dl.className = 'btn sm';
    dl.href = '篮球体能训练工作台_单文件版.html';
    dl.setAttribute('download', '篮球体能训练工作台_单文件版.html');
    dl.style.textDecoration = 'none';
    dl.textContent = '下载单文件离线版';
    topActions.insertBefore(dl, topActions.firstChild.nextSibling);

    if(!isStandalone){
      installBtn = document.createElement('button');
      installBtn.type = 'button';
      installBtn.id = 'pwaInstallBtn';
      installBtn.className = 'btn sm primary';
      installBtn.style.display = 'inline-flex';
      installBtn.style.alignItems = 'center';
      installBtn.innerHTML = miniBarbellSvg + '<span>安装到桌面（杠铃图标）</span>';
      installBtn.addEventListener('click', function(){
        if(deferredPrompt){
          deferredPrompt.prompt();
          deferredPrompt.userChoice.then(function(choice){
            deferredPrompt = null;
            if(choice && choice.outcome === 'accepted' && installBtn) installBtn.hidden = true;
          });
        } else {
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
  });
  window.addEventListener('appinstalled', function(){
    deferredPrompt = null;
    if(installBtn) installBtn.hidden = true;
  });
  window.addEventListener('online', function(){ updateOnlineBadge(!!(navigator.serviceWorker && navigator.serviceWorker.controller)); });
  window.addEventListener('offline', function(){ updateOnlineBadge(true); });

  if('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')){
    window.addEventListener('load', function(){
      navigator.serviceWorker.register('./sw.js').then(function(reg){
        if(reg && reg.update) reg.update();
        updateOnlineBadge(true);
      }).catch(function(){});
    });
  }
})();
