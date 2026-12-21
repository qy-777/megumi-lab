"""Current browser and offline package gates. Only serve built public files."""
import ast
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import json
from pathlib import Path
import subprocess
import sys
import threading
from tempfile import TemporaryDirectory
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DIST = ROOT / 'dist'
KIT = ROOT / 'build/Creator-Kit'
DEMO = DIST / 'night/preview/create/demos'
CHECKS = ROOT / 'build/checks'


def call(*args):
    subprocess.run(args, cwd=ROOT, check=True)


def cli(*args):
    return json.loads(subprocess.check_output([sys.executable, '-B', KIT/'kit.py', *args], cwd=ROOT))


def architecture():
    for folder in ['create','creator-kit']:
        for path in (ROOT/'current'/folder).glob('*.py'):
            source = path.read_text('utf8')
            assert 'sys.path' not in source and '.megumi_runs' not in source, path
            for node in ast.walk(ast.parse(source)):
                if isinstance(node, (ast.ImportFrom, ast.Import)):
                    names = [node.module] if isinstance(node, ast.ImportFrom) else [x.name for x in node.names]
                    for module in names:
                        if module and module.startswith('megumi'):
                            assert module in ('megumi','megumi.worldkit'), (path,module)
                            assert not any(x.name.startswith('_') for x in node.names)
    for name in ['studio.js','world.py','worker.js','auditor.js','worldkit_audit.py','author.py']:
        assert (DEMO.parent/name).read_bytes()==(KIT/'workshop/preview/create'/name).read_bytes()
    assert not list(DIST.rglob('*.jsonl'))
    assert (DIST/'legacy.html').exists()
    assert not list((DIST/'night').rglob('*.log'))
    for file in (DIST/'night/preview/create').iterdir():
        if file.is_file():
            content=file.read_bytes().lower()
            for token in (b'localhost',b'127.0.0.1',b'github_pat_',b'ghp_',b'c:/users',b'-----begin private',b'.megumi_runs',b'api_key'):
                assert token not in content,file
    assert (DIST/'index.html').read_bytes().count(b'data-cast=') >= 2


def vectors():
    for demo, seed, expected in [
        ('a',14,'fbe6b31bc4f94ffef2b8ebc7316959c1'),
        ('b',4,'69eb5e015fe2ff122087537f675fa9bb'),
        ('b',8,'85c313c847521ec7acbb58f81bb4975c'),
        ('b',2699855205,'d91badece0307d294720cb058992780c')]:
        raw=json.loads((DEMO/(demo+'.json')).read_bytes())
        project=CHECKS/(demo+'.world.json')
        project.write_text(json.dumps({k:raw[k] for k in ('type','world','runtime')}), encoding='utf8')
        result=cli('run',project,'--seed',str(seed))
        assert result['fingerprint']==expected, result
        print(demo,seed,expected)


def planning():
    with TemporaryDirectory() as temp:
        project=Path(temp)/"planning.world.json"
        route=DEMO/"route.json"
        sample=json.loads(route.read_bytes())
        d=sample["world"]
        assert d["people"][0]["strategy"]=="plan"
        def evidence(file,t):
            return cli('debug',file,'--seat','0','--turn',str(t),'--seed','0')
        rows=[evidence(route,t) for t in range(1,5)]
        assert [r['after']['location'] for r in rows]==[1,2,2,2]
        assert rows[-1]['after']['score']==9 and rows[-1]['after']['energy']==0
        assert rows[0]['decision']['planning']['path']
        d['people'][0]['energy']=3
        project.write_text(json.dumps(sample),encoding='utf8')
        assert evidence(project,1)['submitted'][0]['ref']==12
        for name in ['a','b']:
            source=json.loads((DEMO/(name+'.json')).read_bytes())
            world=source['world']
            person=world['people'][0]
            old=person.copy()
            person.update(strategy='plan',horizon=4,utility=[{'kind':'score','weight':1},{'kind':'energy','weight':1}],
                forecasts=[dict(kind='ask',action=next(x['id'] for x in world['actions'] if x['kind']=='ask' and
                    (not x['owners'] or 0 in x['owners'])),changes=[{'kind':'score','delta':4}])])
            project.write_text(json.dumps({k:source[k] for k in ['world','runtime','type']}),encoding='utf8')
            result=evidence(project,1)
            if name=='b':
                assert result['decision']['reason']=='rule'
                person['rules']=[]
                project.write_text(json.dumps({k:source[k] for k in ['world','runtime','type']}),encoding='utf8')
                result=evidence(project,1)
            assert result['decision']['planning'] and result['submitted'][0]['kind']=='ask',result['selected']
            assert cli('run',project)['steps']==world['rounds']
            print('Planning derivative',name,result['labels'])
            assert old['strategy']=='rules'


def modules(url, document, directory):
    reopened=directory/'reopened.zip'
    call('node',HERE/'modules.cjs',url,document,reopened)
    def contents(path):
        with zipfile.ZipFile(path) as archive:
            return {k:json.loads(archive.read(k)) for k in archive.namelist()}
    assert contents(document)==contents(reopened)
    assert cli('run',document)==cli('run',reopened)


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


def browsers():
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(DIST))) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        url=f'http://127.0.0.1:{server.server_port}/'
        try:
            with TemporaryDirectory() as tmp:
                directory=Path(tmp)
                if len(sys.argv)>1:
                    modules(url,Path(sys.argv[1]).resolve(),directory)
                    return
                story=directory/'studio.zip'
                call(sys.executable,'-B',KIT/'kit.py','zip',KIT/'examples/studio',story)
                modules(url,story,directory)
                call(sys.executable,'-I','-B',KIT/'audit/worldkit_audit.py',KIT/'audit/world.json',
                     KIT/'audit/checks.json','--out',directory/'evidence')
            for test in ['rename','audit','turns','unified','extra','planning','restart','harbor','opening','morning']:
                call('node',HERE/(test+'.cjs'),url)
        finally:
            server.shutdown()


if __name__=='__main__':
    if len(sys.argv)==1:
        architecture()
        call(sys.executable,"-I",HERE/"resume.py")
        call(sys.executable,"-I",HERE/"paths.py")
        call(sys.executable,"-I",HERE/"pairs.py")
        vectors()
        planning()
    browsers()
