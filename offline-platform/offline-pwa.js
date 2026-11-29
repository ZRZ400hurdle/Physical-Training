/* ============================================================
 * offline-pwa.js — 独立离线/线上双模平台增强（PWA离线缓存 + 一键下载单文件版）
 * 本平台完全独立于私有云端库，所有运动员档案、五维分型与计划均保存在本机浏览器。
 * ============================================================ */
(function(){
  'use strict';
  var topActions = document.querySelector('.top-actions');
  var statusEl = null;
  var deferredPrompt = null;
  var installBtn = null;

  function updateOnlineBadge(swReady){
    if(!statusEl) return;
    if(location.protocol === 'file:'){
      statusEl.textContent = '● 本机离线文件模式';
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

    installBtn = document.createElement('button');
    installBtn.type = 'button';
    installBtn.className = 'btn sm primary';
    installBtn.hidden = true;
    installBtn.textContent = '安装到桌面/主屏';
    installBtn.addEventListener('click', function(){
      if(!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.finally(function(){ deferredPrompt = null; installBtn.hidden = true; });
    });
    topActions.insertBefore(installBtn, dl);
    updateOnlineBadge(false);
  }

  window.addEventListener('beforeinstallprompt', function(e){
    e.preventDefault();
    deferredPrompt = e;
    if(installBtn) installBtn.hidden = false;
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
