"""Stage a pinned browser SDK beside the authoring surface and the public sample."""
from hashlib import sha256
from io import BytesIO
from json import loads, dumps
from pathlib import Path
import shutil
import time
import urllib.request
from zipfile import ZipFile

VERSION = '2.0.0rc13'
URL = 'https://github.com/qy-777/megumi-lab/releases/download/lab-web-preview-rc13/browser-sdk.zip'
DIGEST = '90853da14e607ef2efedc5ef4299a0d358376b50dfc1d813dbc6e030dbc9f0fe'


def download():
    for attempt in range(4):
        try:
            with urllib.request.urlopen(URL, timeout=45) as response:
                return response.read(1024 * 1024)
        except OSError:
            if attempt == 3:
                raise
            time.sleep(2**attempt)


def unpack(data, target):
    if sha256(data).hexdigest() != DIGEST:
        raise ValueError('workshop preview checksum mismatch')
    manifest = Path(__file__).with_name('workshop.lock.json').read_bytes()
    meta = loads(manifest)
    if meta['version'] != VERSION:
        raise ValueError('unexpected workshop SDK')
    hashes = {p: h for p, h in meta['sha256'].items() if not p.endswith('.whl')}
    engine = target / 'engine'
    engine.mkdir(parents=True, exist_ok=True)
    with ZipFile(BytesIO(data)) as z:
        if sorted(hashes) != sorted(z.namelist()):
            raise ValueError('unexpected browser SDK file')
        for name, expected in hashes.items():
            body = z.read(name)
            if not name or Path(name).name != name or sha256(body).hexdigest() != expected:
                raise ValueError('invalid preview asset')
            (engine / name).write_bytes(body)
    (engine / 'manifest.json').write_bytes(manifest)
    return sha256(manifest).hexdigest()


def publish(root: Path, archive=None):
    dist = root / 'dist'
    target = dist / 'preview'
    if target.exists():
        if target.is_symlink() or target.resolve().parent != dist.resolve():
            raise ValueError('invalid staging directory')
        shutil.rmtree(target)
    manifest = unpack(download() if archive is None else archive, target)
    shutil.copytree(root / 'preview', target, dirs_exist_ok=True,
                    ignore=shutil.ignore_patterns('__pycache__', '*.pyc'))
    app = target / 'create'
    files = {f.name: sha256(f.read_bytes()).hexdigest() for f in sorted(app.iterdir()) if f.is_file()}
    demos = app / 'demos'
    for item in loads((demos / 'index.json').read_bytes()):
        if not item['id'].isalnum():
            raise ValueError('invalid demo name')
        raw = (demos / (item['id'] + '.json')).read_bytes()
        if sha256(raw).hexdigest() != item['sha256'] or loads(raw)['runtime'] != VERSION:
            raise ValueError('unexpected demo ' + item['id'])
    pack = loads((demos / 'night.frames.json').read_bytes())
    if pack['source'] != sha256((demos / 'night.json').read_bytes()).hexdigest() or pack['adapter'] != files['world.py']:
        raise ValueError('night market fast path out of date')
    (app / 'build.json').write_text(dumps(dict(version=VERSION, files=files, manifest=manifest)), encoding='utf8')
    shutil.copytree(dist / 'py', target / 'py', dirs_exist_ok=True)
    print('Verified workshop web preview', VERSION, DIGEST)
