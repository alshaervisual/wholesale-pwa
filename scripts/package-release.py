#!/usr/bin/env python3
"""Publish Mikyal's same-origin static release files for branch-based GitHub Pages."""
import argparse
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
STATIC = ('js', 'css', 'fonts')
RELEASE_PATH = re.compile(r"(?P<quote>['\"])(?:releases/[0-9a-f]{16}/)?(?P<asset>(?:js|css|fonts)/)")
GENERATED = re.compile(r"^const (V|OFFLINE_SHELL|ASSETS) = .*;$", re.MULTILINE)
INSTALL_ASSETS = ('manifest.webmanifest?v=mikyal-mark-1', 'favicon.ico?v=mikyal-mark-1', *(
    'icons/' + name + '?v=mikyal-mark-1' for name in (
        'favicon-32.png', 'icon.svg', 'icon-192.png', 'icon-512.png',
        'icon-maskable-512.png', 'apple-touch-icon.png')))


def package(root, check):
    index_path, worker_path = root / 'index.html', root / 'sw.js'
    index = index_path.read_text(encoding='utf-8')
    worker = worker_path.read_text(encoding='utf-8')
    template = RELEASE_PATH.sub(r'\g<quote>\g<asset>', index)
    files = {p.relative_to(root).as_posix(): p.read_bytes()
             for directory in STATIC for p in sorted((root / directory).rglob('*'))
             if p.is_file() and not p.name.startswith('.')}
    missing = set(re.findall(r"['\"]((?:js|css|fonts)/[^'\"]+)['\"]", template)) - files.keys()
    if missing:
        raise SystemExit('missing app shell assets: ' + ', '.join(sorted(missing)))
    brand = {p: (root / p.split('?')[0]).read_bytes() for p in INSTALL_ASSETS}
    base = {'index.html': template.encode(), 'sw.js': GENERATED.sub('', worker).encode(),
            'scripts/package-release.py': Path(__file__).read_bytes()}
    size = hashlib.sha256()
    for name, blob in sorted((base | files | brand).items()):
        size.update(name.encode() + b'\0' + hashlib.sha256(blob).digest())
    release = size.hexdigest()[:16]
    prefix = f'releases/{release}/'
    shell = RELEASE_PATH.sub(lambda m: m['quote'] + prefix + m['asset'], template).encode()
    offline = prefix + 'offline.html'
    runtime = (p for p in files if Path(p).suffix in {'.js', '.mjs', '.css', '.woff2', '.ttf'})
    req = [offline, *INSTALL_ASSETS, *(prefix + p for p in runtime)]
    values = {'V': repr('mikyal-release-' + release), 'OFFLINE_SHELL': repr(offline),
              'ASSETS': json.dumps(req, ensure_ascii=False, separators=(',', ':'))}
    found = [m[1] for m in GENERATED.finditer(worker)]
    if sorted(found) != sorted(values):
        raise SystemExit('sw.js must contain one V, OFFLINE_SHELL and ASSETS declaration')
    outputs = {prefix + name: blob for name, blob in files.items()}
    outputs.update({'index.html': shell, offline: shell, 'sw.js': GENERATED.sub(
        lambda m: f'const {m[1]} = {values[m[1]]};', worker).encode()})
    stale = []
    for name, data in sorted(outputs.items()):
        path = root / name
        if path.exists() and path.read_bytes() == data:
            continue
        if check:
            stale.append(name)
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    if stale:
        raise SystemExit('Run python3 scripts/package-release.py; stale release files: ' + ', '.join(stale))
    print(f'{release}: {len(req)} offline URLs, {len(outputs)} generated files')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--check', action='store_true', help='Fail when the current release was not generated or differs')
    package(ROOT, cli.parse_args().check)
