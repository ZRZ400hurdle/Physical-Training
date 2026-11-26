#!/usr/bin/env python3
"""Rebuild/check the static deployment, standalone HTML and deterministic ZIP."""
import argparse
import io
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ('index.html', 'styles.css', 'data.js', 'training.js', 'app.js')
PLANNER_HTML = 'planner.html'
PLANNER_MODULES = (
    'planner/planner-schema.js',
    'planner/planner-rag.js',
    'planner/planner-tools.js',
    'planner/planner-prompt.js',
    'planner/planner-orchestrator.js',
    'planner/planner-cloud.js',
    'planner/planner-ui.js',
)
STANDALONE = '篮球体能训练工作台_单文件版.html'
PLANNER_STANDALONE = 'AI规划Agent_单文件版.html'
ARCHIVE = '篮球体能训练工作台.zip'


def _inline(html, files):
    """Replace source tags with inline <style>/<script>. Literal replacement preserves $$ selectors."""
    replacements = {
        '<link rel="stylesheet" href="styles.css">':
            '<style>\n' + files['styles.css'].decode('utf-8') + '\n</style>',
        '<script src="data.js"></script>':
            '<script>\n' + files['data.js'].decode('utf-8') + '\n</script>',
        '<script src="training.js"></script>':
            '<script>\n' + files['training.js'].decode('utf-8') + '\n</script>',
        '<script src="app.js"></script>':
            '<script>\n' + files['app.js'].decode('utf-8') + '\n</script>',
        '<script src="planner/planner-schema.js"></script>':
            '<script>\n' + files['planner/planner-schema.js'].decode('utf-8') + '\n</script>',
        '<script src="planner/planner-rag.js"></script>':
            '<script>\n' + files['planner/planner-rag.js'].decode('utf-8') + '\n</script>',
        '<script src="planner/planner-tools.js"></script>':
            '<script>\n' + files['planner/planner-tools.js'].decode('utf-8') + '\n</script>',
        '<script src="planner/planner-prompt.js"></script>':
            '<script>\n' + files['planner/planner-prompt.js'].decode('utf-8') + '\n</script>',
        '<script src="planner/planner-orchestrator.js"></script>':
            '<script>\n' + files['planner/planner-orchestrator.js'].decode('utf-8') + '\n</script>',
        '<script src="planner/planner-cloud.js"></script>':
            '<script>\n' + files['planner/planner-cloud.js'].decode('utf-8') + '\n</script>',
        '<script src="planner/planner-ui.js"></script>':
            '<script>\n' + files['planner/planner-ui.js'].decode('utf-8') + '\n</script>',
    }
    for marker, content in replacements.items():
        if marker in html:
            if html.count(marker) != 1:
                raise ValueError('Expected exactly one source marker: ' + marker)
            html = html.replace(marker, content)
    return html


def outputs():
    names = list(SOURCE) + [PLANNER_HTML] + list(PLANNER_MODULES)
    files = {name: (ROOT / name).read_bytes() for name in names}
    standalone = _inline(files['index.html'].decode('utf-8'), files).encode('utf-8')
    planner_standalone = _inline(files[PLANNER_HTML].decode('utf-8'), files).encode('utf-8')
    members = {
        **files,
        '使用说明.txt': (ROOT / '使用说明.txt').read_bytes(),
        STANDALONE: standalone,
        PLANNER_STANDALONE: planner_standalone,
    }
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
        for name, data in members.items():
            entry = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = 0o644 << 16
            archive.writestr(entry, data)
    out = {**{'site/' + name: data for name, data in files.items()},
           STANDALONE: standalone, PLANNER_STANDALONE: planner_standalone,
           ARCHIVE: buffer.getvalue()}
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify without writing files')
    args = parser.parse_args()
    stale = []
    for name, data in outputs().items():
        path = ROOT / name
        if args.check:
            if not path.is_file() or path.read_bytes() != data:
                stale.append(name)
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    if stale:
        raise SystemExit('Generated files are out of date: ' + ', '.join(stale))
    print('All generated files match sources.' if args.check else 'Built site/, standalone HTML and ZIP.')


if __name__ == '__main__':
    main()
