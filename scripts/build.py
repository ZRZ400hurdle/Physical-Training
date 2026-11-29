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
STANDALONE = '篮球体能训练工作台_单文件版.html'
ARCHIVE = '篮球体能训练工作台.zip'
OFFLINE_DIR = 'offline-platform'

ICON_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="28" fill="#172033"/>
  <circle cx="64" cy="64" r="38" fill="none" stroke="#ff6b35" stroke-width="10"/>
  <path d="M26 64h76M64 26v76" stroke="#ff6b35" stroke-width="7" stroke-linecap="round"/>
  <circle cx="64" cy="64" r="10" fill="#ffffff"/>
</svg>
"""

OFFLINE_PWA_JS = """/* ============================================================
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
    digest.update(readme_bytes)
    version_hash = digest.hexdigest()[:12]

    offline_html = files['index.html'].decode('utf-8')
    head_inject = (
        '<link rel="manifest" href="manifest.webmanifest">\n'
        '<link rel="icon" href="icon.svg" type="image/svg+xml">\n'
        '<meta name="theme-color" content="#172033">\n'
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
        'name': '专项体能训练工作台（独立离线/线上版）',
        'short_name': '体能工作台',
        'description': '支持五维24型与专项位置驱动的深度个体化抗阻定制、普列平全动作组次换算、群聚组心率+RPE双调控与多向减速防伤的体能训练工作台（本机存储，断网可用）',
        'start_url': './index.html',
        'scope': './',
        'display': 'standalone',
        'background_color': '#f4f6fa',
        'theme_color': '#172033',
        'icons': [{'src': './icon.svg', 'sizes': 'any', 'type': 'image/svg+xml', 'purpose': 'any'}],
    }, ensure_ascii=False, indent=2) + '\n'

    offline_files = {
        **{f'{OFFLINE_DIR}/{name}': data for name, data in files.items() if name != 'index.html'},
        f'{OFFLINE_DIR}/index.html': offline_html.encode('utf-8'),
        f'{OFFLINE_DIR}/offline-pwa.js': OFFLINE_PWA_JS.encode('utf-8'),
        f'{OFFLINE_DIR}/manifest.webmanifest': manifest.encode('utf-8'),
        f'{OFFLINE_DIR}/icon.svg': ICON_SVG.encode('utf-8'),
        f'{OFFLINE_DIR}/sw.js': build_sw(version_hash),
        f'{OFFLINE_DIR}/{STANDALONE}': standalone,
        f'{OFFLINE_DIR}/使用说明.txt': readme_bytes,
        f'{OFFLINE_DIR}/.nojekyll': b'',
    }

    return {
        **{'site/' + name: data for name, data in files.items()},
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
