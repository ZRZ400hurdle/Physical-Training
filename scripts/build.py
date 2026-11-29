#!/usr/bin/env python3
"""Rebuild/check the static deployment, standalone HTML, deterministic ZIP, and standalone offline-online PWA platform."""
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
DESKTOP_VBS = '一键生成桌面杠铃快捷方式.vbs'
OFFLINE_DIR = 'offline-platform'

DESKTOP_SHORTCUT_VBS = """Option Explicit
Dim fso, sh, dir, htmlPath, icoPath, desk, lnkPath, sc, edge1, edge2, chrome1, browserExe, fileUrl
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
htmlPath = dir & "\\篮球体能训练工作台_单文件版.html"
If Not fso.FileExists(htmlPath) Then htmlPath = dir & "\\index.html"
icoPath = dir & "\\favicon.ico"
desk = sh.SpecialFolders("Desktop")
lnkPath = desk & "\\专项体能训练工作台.lnk"
edge1 = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
edge2 = "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"
chrome1 = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
browserExe = ""
If fso.FileExists(edge1) Then
  browserExe = edge1
ElseIf fso.FileExists(edge2) Then
  browserExe = edge2
ElseIf fso.FileExists(chrome1) Then
  browserExe = chrome1
End If
fileUrl = "file:///" & Replace(htmlPath, "\\", "/")
Set sc = sh.CreateShortcut(lnkPath)
If browserExe <> "" Then
  sc.TargetPath = browserExe
  sc.Arguments = "--app=" & Chr(34) & fileUrl & Chr(34)
Else
  sc.TargetPath = htmlPath
End If
sc.WorkingDirectory = dir
If fso.FileExists(icoPath) Then sc.IconLocation = icoPath & ",0"
sc.Description = "专项体能训练工作台（离线独立桌面版 · 卡通杠铃图标）"
sc.Save
MsgBox "已在桌面生成带【卡通杠铃图标】的独立窗口应用：「专项体能训练工作台」！", 64, "专项体能训练工作台"
"""

OFFLINE_PWA_JS = """/* ============================================================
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
        './favicon.ico',
        './icon.svg',
        './icon-192.png',
        './icon-512.png',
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
    }}).catch(() => caches.match(e.request).then((cached) => cached || caches.match('./index.html')))
  );
}});
"""
    return code.encode('utf-8')


def outputs():
    files = {name: (ROOT / name).read_bytes().replace(b'\r\n', b'\n') for name in SOURCE}
    icons = {
        name: (ROOT / 'assets' / name).read_bytes().replace(b'\r\n', b'\n') if name.endswith('.svg') else (ROOT / 'assets' / name).read_bytes()
        for name in ICON_ASSETS
    }
    readme_bytes = (ROOT / '使用说明.txt').read_bytes().replace(b'\r\n', b'\n')
    vbs_bytes = DESKTOP_SHORTCUT_VBS.replace('\r\n', '\n').replace('\n', '\r\n').encode('utf-16')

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

    members = {
        **files,
        **icons,
        '使用说明.txt': readme_bytes,
        STANDALONE: standalone,
        DESKTOP_VBS: vbs_bytes,
    }
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
        for name, data in members.items():
            entry = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = 0o644 << 16
            archive.writestr(entry, data)
    archive_bytes = buffer.getvalue()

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
        'name': '专项体能训练工作台',
        'short_name': '体能工作台',
        'description': '支持五维24型与专项位置驱动的深度个体化抗阻定制、普列平全动作组次换算、群聚组心率+RPE双调控与多向减速防伤的体能训练工作台（本机存储，断网可用）',
        'start_url': './index.html',
        'scope': './',
        'display': 'standalone',
        'background_color': '#182338',
        'theme_color': '#182338',
        'icons': [
            {'src': './favicon.ico', 'sizes': '16x16 32x32 48x48 64x64 256x256', 'type': 'image/x-icon'},
            {'src': './icon-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any'},
            {'src': './icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any'},
            {'src': './icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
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
        f'{OFFLINE_DIR}/{ARCHIVE}': archive_bytes,
        f'{OFFLINE_DIR}/{DESKTOP_VBS}': vbs_bytes,
        f'{OFFLINE_DIR}/使用说明.txt': readme_bytes,
        f'{OFFLINE_DIR}/.nojekyll': b'',
    }

    return {
        **{'site/' + name: data for name, data in files.items()},
        **{'site/' + name: data for name, data in icons.items()},
        STANDALONE: standalone,
        ARCHIVE: archive_bytes,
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
