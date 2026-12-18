import json
from pathlib import Path

import pytest
from lab.preview import unpack

ROOT = Path(__file__).resolve().parents[1] / 'preview'


def test_preview_checksum(tmp_path):
    with pytest.raises(ValueError, match='checksum'):
        unpack(b'partial transfer', tmp_path)
    assert not list(tmp_path.iterdir())


def test_preview_receipts():
    cases = json.loads((ROOT / 'rules.json').read_bytes())['cases']
    baseline, less = cases[0]['rows']
    hidden, shown = cases[1]['rows']
    assert baseline['steps'] == shown['steps']
    assert [row['score'] for row in (baseline, less, hidden)] == [3, 2, 3]
    assert shown['delivered_2_to_4'] and not hidden['delivered_2_to_4']
    assert '给冷柜' not in less['steps'][-1]['choices'].values()
    assert hidden['steps'][-1]['action'] == baseline['steps'][-1]['action'] == '给冷柜'
    failed, last = json.loads((ROOT / 'smoke.json').read_bytes())['runs']
    assert failed['calls'][-1]['stage'] == 'legality'
    assert last['prior_returned'] and last['replay']
    assert [row['total_tokens'] for row in last['calls']] == [384, 465]
    assert all(row['action_valid'] for row in last['calls'])
