#!/usr/bin/env python3
"""Rebuild/check the static deployment, standalone HTML, deterministic ZIP, and clean standalone offline-online PWA platform."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ('index.html', 'styles.css', 'data.js', 'typing.js', 'training.js', 'cloud-sync.js', 'app.js')
ICON_ASSETS = ('icon.svg', 'icon-192.png', 'icon-512.png', 'favicon.ico')
STANDALONE = '篮球体能训练工作台_单文件版.html'
ARCHIVE = '篮球体能训练工作台.zip'
OFFLINE_DIR = 'offline-platform'

OFFLINE_PWA_JS = """/* ============================================================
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
"""


def build_sw(version_hash: str) -> bytes:
    assets = [
        './',
        './index.html',
        './styles.css',
        './data.js',
        './typing.js',
        './training.js',
        './cloud-sync.js',
        './app.js',
        './offline-pwa.js',
        './manifest.webmanifest',
        './icon.svg',
        './icon-192.png',
        './icon-512.png',
        './favicon.ico',
        './' + STANDALONE,
        './使用说明.txt',
    ]
    code = f"""const CACHE = 'pt-offline-{version_hash}';
const ASSETS = {json.dumps(assets, ensure_ascii=False)};
self.addEventListener('install', (e) => {{
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
}});
self.addEventListener('activate', (e) => {{
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('pt-offline-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
}});
self.addEventListener('fetch', (e) => {{
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request, {{ cache: 'no-cache' }}).then((res) => {{
      if (res && res.ok) {{
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }}
      return res;
    }}).catch(() => caches.match(e.request, {{ ignoreSearch: true }}).then((cached) => cached || caches.match('./index.html')))
  );
}});
"""
    return code.encode('utf-8')


def outputs():
    files = {name: (ROOT / name).read_bytes().replace(b'\r\n', b'\n') for name in SOURCE}
    icons = {name: (ROOT / 'assets' / name).read_bytes() for name in ICON_ASSETS}
    icons['icon.svg'] = icons['icon.svg'].replace(b'\r\n', b'\n')
    readme_bytes = (ROOT / '使用说明.txt').read_bytes().replace(b'\r\n', b'\n')
    html = files['index.html'].decode('utf-8')
    replacements = {
        '<link rel="stylesheet" href="styles.css">':
            '<style>\n' + files['styles.css'].decode('utf-8') + '\n</style>',
        '<script src="data.js"></script>':
            '<script>\n' + files['data.js'].decode('utf-8') + '\n</script>',
        '<script src="typing.js"></script>':
            '<script>\n' + files['typing.js'].decode('utf-8') + '\n</script>',
        '<script src="training.js"></script>':
            '<script>\n' + files['training.js'].decode('utf-8') + '\n</script>',
        '<script src="cloud-sync.js"></script>':
            '<script>\n' + files['cloud-sync.js'].decode('utf-8') + '\n</script>',
        '<script src="app.js"></script>':
            '<script>\n' + files['app.js'].decode('utf-8') + '\n</script>',
    }
    for marker, content in replacements.items():
        if html.count(marker) != 1:
            raise ValueError('Expected exactly one source marker: ' + marker)
        # Literal replacement preserves JavaScript $$ selectors verbatim.
        html = html.replace(marker, content)
    standalone = html.encode('utf-8')

    # Clean deterministic archive (pure HTML/CSS/JS/TXT only — zero scripts/executables)
    members = {**files, '使用说明.txt': readme_bytes, STANDALONE: standalone}
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
        for name, data in members.items():
            entry = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = 0o644 << 16
            archive.writestr(entry, data)

    # Build deterministic standalone offline-capable web platform (PWA)
    digest = hashlib.sha256()
    for name in SOURCE:
        digest.update(name.encode('utf-8'))
        digest.update(files[name])
    for name in ICON_ASSETS:
        digest.update(name.encode('utf-8'))
        digest.update(icons[name])
    digest.update(readme_bytes)
    digest.update(OFFLINE_PWA_JS.encode('utf-8'))
    version_hash = digest.hexdigest()[:12]

    offline_html = files['index.html'].decode('utf-8')
    head_inject = (
        '<link rel="manifest" href="manifest.webmanifest">\n'
        '<link rel="icon" href="favicon.ico" sizes="any">\n'
        '<link rel="icon" href="icon.svg" type="image/svg+xml">\n'
        '<link rel="apple-touch-icon" href="icon-192.png">\n'
        '<meta name="theme-color" content="#182338">\n'
        '<link rel="stylesheet" href="styles.css">'
    )
    if offline_html.count('<link rel="stylesheet" href="styles.css">') != 1:
        raise ValueError('Expected stylesheet marker in index.html')
    offline_html = offline_html.replace('<link rel="stylesheet" href="styles.css">', head_inject, 1)
    offline_html = offline_html.replace(
        '<script src="app.js"></script>',
        '<script src="app.js"></script>\n<script src="offline-pwa.js"></script>',
        1,
    )
    manifest = json.dumps({
        'id': './?pwa=barbell-v2',
        'name': '专项体能训练工作台',
        'short_name': '体能工作台',
        'description': '支持五维24型与专项位置驱动的深度个体化抗阻定制、普列平全动作组次换算、群聚组心率+RPE双调控与多向减速防伤的体能训练工作台（本机存储，断网可用）',
        'start_url': './index.html?pwa=barbell-v2',
        'scope': './',
        'display': 'standalone',
        'background_color': '#182338',
        'theme_color': '#182338',
        'icons': [
            {'src': './icon-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any'},
            {'src': './icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any'},
            {'src': './icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
            {'src': './favicon.ico', 'sizes': '16x16 32x32 48x48 64x64 256x256', 'type': 'image/x-icon'},
            {'src': './icon.svg', 'sizes': 'any', 'type': 'image/svg+xml', 'purpose': 'any'},
        ],
    }, ensure_ascii=False, indent=2) + '\n'

    offline_files = {
        **{f'{OFFLINE_DIR}/{name}': data for name, data in files.items() if name != 'index.html'},
        **{f'{OFFLINE_DIR}/{name}': data for name, data in icons.items()},
        f'{OFFLINE_DIR}/index.html': offline_html.encode('utf-8'),
        f'{OFFLINE_DIR}/offline-pwa.js': OFFLINE_PWA_JS.encode('utf-8'),
        f'{OFFLINE_DIR}/manifest.webmanifest': manifest.encode('utf-8'),
        f'{OFFLINE_DIR}/sw.js': build_sw(version_hash),
        f'{OFFLINE_DIR}/{STANDALONE}': standalone,
        f'{OFFLINE_DIR}/使用说明.txt': readme_bytes,
        f'{OFFLINE_DIR}/.nojekyll': b'',
    }

    return {
        **{'site/' + name: data for name, data in files.items()},
        **{'site/' + name: data for name, data in icons.items()},
        STANDALONE: standalone,
        ARCHIVE: buffer.getvalue(),
        **offline_files,
    }


def same_artifact(name: str, existing: Path, expected: bytes) -> bool:
    if not existing.is_file():
        return False
    actual = existing.read_bytes()
    if actual == expected:
        return True
    if name.endswith('.zip'):
        try:
            with zipfile.ZipFile(io.BytesIO(actual)) as za, zipfile.ZipFile(io.BytesIO(expected)) as zb:
                ia = [(i.filename, i.date_time, i.external_attr, za.read(i.filename)) for i in za.infolist()]
                ib = [(i.filename, i.date_time, i.external_attr, zb.read(i.filename)) for i in zb.infolist()]
                return ia == ib
        except zipfile.BadZipFile:
            return False
    return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify without writing files')
    args = parser.parse_args()
    stale = []
    for name, data in outputs().items():
        path = ROOT / name
        if args.check:
            if not same_artifact(name, path, data):
                stale.append(name)
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    if stale:
        raise SystemExit('Generated files are out of date: ' + ', '.join(stale))
    print('All generated files match sources.' if args.check else 'Built site/, standalone HTML, ZIP and offline-platform/.')


if __name__ == '__main__':
    main()
