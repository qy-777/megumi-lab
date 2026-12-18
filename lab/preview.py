"""Build the opt-in workshop preview without changing the stable engine pin."""
from hashlib import sha256
from io import BytesIO
from json import loads
from pathlib import Path
import shutil
import time
import urllib.request
from zipfile import ZipFile

URL = 'https://github.com/qy-777/megumi-lab/releases/download/lab-web-preview-rc9/workshop.zip'
DIGEST = 'c0b96a09b11b84e77b7cfb6e6e9097109fe24fa26b77aaa08f64383b8d731c43'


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
    with ZipFile(BytesIO(data)) as z:
        for path in z.namelist():
            dest = (target / path).resolve()
            if not dest.is_relative_to(target.resolve()) or path.split('/')[0] not in ('engine', 'create'):
                raise ValueError('invalid preview path')
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(z.read(path))


def publish(root: Path):
    dist = root / 'dist'
    target = dist / 'preview'
    data = download()
    unpack(data, target)
    shutil.copytree(root / 'preview', target, dirs_exist_ok=True)
    shutil.copytree(dist / 'py', target / 'py', dirs_exist_ok=True)
    demo = loads((target / 'create/demos/index.json').read_bytes())
    night = (target / 'create/demos/night.json').read_bytes()
    if not any(d['id'] == 'night' and d['sha256'] == sha256(night).hexdigest() for d in demo):
        raise ValueError('night market example mismatch')
    print('Verified workshop web preview', DIGEST)
