"""Stage a pinned browser SDK beside the authoring surface and the public sample."""
from hashlib import sha256
from io import BytesIO
from json import loads, dumps
from pathlib import Path
import shutil
import time
import urllib.request
from zipfile import ZipFile

VERSION = '2.0.0rc14'
URL = 'https://github.com/qy-777/megumi/releases/download/engine-v2.0.0rc14/browser-sdk.zip'
DIGEST = '219bc922f373e1ef94a289713c44cc9a03ef41936006a81c7c5e08ef0a2a7831'


def download(url=URL):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=45) as response:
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


def stage_worlds(demos, files, cache):
    import re
    for item in loads((demos / 'index.json').read_bytes()):
        key = item['id']
        if not re.fullmatch('[a-z0-9]{1,32}', key):
            raise ValueError('invalid demo name')
        dest = demos / (key + '.json')
        if 'revision' in item:
            revision = item['revision']
            if not re.fullmatch('[a-f0-9]{40}', revision) or dest.exists():
                raise ValueError('shared projects must have a unique source')
            cached = cache / (item['sha256'] + '.json')
            if not re.fullmatch('[a-f0-9]{64}', item['sha256']):
                raise ValueError('invalid content hash')
            url = f'https://raw.githubusercontent.com/qy-777/megumi-worlds/{revision}/worlds/{key}.json'
            raw = cached.read_bytes() if cached.is_file() else download(url)
        else:
            raw = dest.read_bytes()
        if sha256(raw).hexdigest() != item['sha256'] or loads(raw)['runtime'] != VERSION:
            raise ValueError('unexpected demo ' + key)
        if 'revision' in item:
            cache.mkdir(exist_ok=True, parents=True)
            if not cached.is_file():
                cached.write_bytes(raw)
            dest.write_bytes(raw)
        frames = demos / (key + '.frames.json')
        if frames.exists():
            pack = loads(frames.read_bytes())
            if pack['source'] != item['sha256'] or pack['adapter'] != files['world.py']:
                raise ValueError(key + ' fast path out of date')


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
    # Issue the small module requests together instead of waiting for each
    # level of the import graph. Workers start only for actual engine jobs.
    page = app / 'index.html'
    modules = ['studio.js?v=journey'] + [f.name for f in sorted(app.glob('*.js'))
                                         if f.name not in ('worker.js', 'studio.js')]
    links = ''.join(f'<link rel="modulepreload" href="./{js}">' for js in modules)
    page.write_bytes(page.read_bytes().replace(b'</head>', links.encode() + b'</head>'))
    files = {f.name: sha256(f.read_bytes()).hexdigest() for f in sorted(app.iterdir()) if f.is_file()}
    stage_worlds(app / 'demos', files, root / '.megumi_runs' / 'worlds')
    (app / 'build.json').write_text(dumps(dict(version=VERSION, files=files, manifest=manifest)), encoding='utf8')
    shutil.copytree(dist / 'py', target / 'py', dirs_exist_ok=True)
    print('Verified workshop web preview', VERSION, DIGEST)
