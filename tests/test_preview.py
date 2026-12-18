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


def test_sample_all_choices_and_receipts():
    from hashlib import sha256
    data = (ROOT / 'create/demos/night.frames.json').read_bytes()
    assert sha256(data).hexdigest() in (ROOT / 'create/instant.js').read_text('utf8')
    pack = json.loads(data)
    assert pack['seeds'] == [0, 1]
    def visit(node, depth):
        end = type(node) is int
        frame = dict(zip(pack['keys'], (pack['values'][i] for i in pack['frames'][node if end else node[0]]), strict=True))
        assert frame['turn'] == depth
        assert end == (depth == 9)
        if end:
            return 1
        assert len(node[1]) == len(frame['choices']) > 0
        assert all(depth + jump <= 9 for jump in node[2:])
        return sum(visit(child, depth + 1) for child in node[1])
    assert sum(visit(root, 0) for root in pack['roots']) == pack['branches'] == 4868


def test_ring_swap_and_legal_actions():
    from itertools import permutations
    data = json.loads((ROOT / 'arena/roster.json').read_bytes())
    pairs = {(m['seats']['red'],m['seats']['blue']): m for m in data['matches']}
    assert set(pairs) == set(permutations(data['players'], 2))
    assert len(pairs) == len(data['matches']) == 12
    for (red, blue), match in pairs.items():
        assert match['result']['winner'] == pairs[blue,red]['result']['winner']
        assert len(match['rounds']) == 3
        for side in ('red','blue'):
            points = 0
            budget = 1
            for r in match['rounds']:
                seat = r['seats'][side]
                assert seat['action'] in seat['legal']
                assert seat['powerBefore'] == budget
                budget -= seat['powerSpent']
                assert budget >= 0
                points += r['points'][side]
                assert r['total'][side] == points
            assert match['result']['score'][side] == points
