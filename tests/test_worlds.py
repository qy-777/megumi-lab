"""The authoring SDK is separate from the stable Lab environment."""
from hashlib import sha256
import json
from pathlib import Path
import re

import pytest

from lab.preview import stage_worlds

ROOT = Path(__file__).resolve().parents[1] / 'preview' / 'create'


def test_shared_sources_and_bounded_openings():
    adapter = sha256((ROOT / 'world.py').read_bytes()).hexdigest()
    digests = (ROOT / 'instant.js').read_text('utf8')
    directory = ROOT / 'demos'
    shared = {row['id']: row for row in json.loads((directory / 'index.json').read_bytes())
              if 'revision' in row}
    assert {'court', 'signal'} <= shared.keys()
    for key, row in shared.items():
        assert not (directory / f'{key}.json').exists()
        assert re.fullmatch('[0-9a-f]{40}', row['revision'])
        for seed in range(8):
            raw = (directory / f'{key}.{seed}.frames.json').read_bytes()
            assert sha256(raw).hexdigest() in digests
            pack = json.loads(raw)
            assert pack['source'] == row['sha256'] and pack['adapter'] == adapter
            assert pack['prefix'] == 4 and pack['seeds'] == [seed]

            def check(node, step):
                record, children = node
                frame = dict(zip(pack['keys'], [pack['values'][i] for i in pack['frames'][record]], strict=True))
                assert frame['turn'] == step and 'decision' not in frame
                if step == pack['prefix']:
                    assert not children
                    return
                assert len(children) == len(frame['choices']) > 0
                for child in children:
                    check(child, step + 1)

            assert len(pack['seeds']) == len(pack['roots'])
            for root in pack['roots']:
                check(root, 0)


def test_tampered_source_never_staged(tmp_path):
    index = json.loads((ROOT / 'demos/index.json').read_bytes())
    row = next(x for x in index if 'revision' in x)
    (tmp_path / 'index.json').write_text(json.dumps([row]))
    (tmp_path / (row['sha256'] + '.json')).write_bytes(b'{}')
    with pytest.raises(ValueError, match='unexpected demo'):
        stage_worlds(tmp_path, {}, tmp_path)
    assert not (tmp_path / (row['id'] + '.json')).exists()
