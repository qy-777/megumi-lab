"""Offline entry point. Inputs are data, never import paths."""
import sys
sys.dont_write_bytecode=True
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")
import argparse
import asyncio
import json
import os
from pathlib import Path
from importlib.metadata import version

os.environ['MEGUMI_SANDBOX_MODE']='1'
from jsonschema import Draft202012Validator
from author import (RUNTIME, MANIFEST, split, pack, unpack, checked, safe, dump,
                    diagnose, authoring_spec, source_for, compile_world, policies_for,
                    streams_for, history_fingerprint)
ROOT=Path(__file__).resolve().parent


def load(path, writing=False):
    if not path.is_dir():
        if path.stat().st_size>15*1024**2:raise ValueError('输入超过 15 MB')
        if path.suffix.lower()=='.zip':
            return unpack(path.read_bytes())
        try:doc=json.loads(path.read_bytes())
        except json.JSONDecodeError as err:raise ValueError(f'{path.name} · JSON 第 {err.lineno} 行第 {err.colno} 列 · {err.msg}') from err
        if isinstance(doc,dict) and doc.get("type")=="project" and doc.get("runtime") in {"2.0.0rc22","2.0.0rc23","2.0.0"} and RUNTIME!=doc["runtime"]:
            doc["runtime"]=RUNTIME
            print("旧工程按 "+RUNTIME+" 重新校验，保留原件。",file=sys.stderr)
        if writing and doc.get("presentation"):
            print("命令行输出只包含世界数据。外层台词与舞台请另存原工程。",file=sys.stderr)
        schema(doc,{})
        return split(doc['world'])
    files={}
    for file in path.rglob('*'):
        if file.is_symlink() or not file.resolve().is_relative_to(path.resolve()):
            raise ValueError('模块目录不接受链接 '+str(file))
        if file.is_dir():
            continue
        name=file.relative_to(path).as_posix()
        if not safe(name) or file.stat().st_size>authoring_spec()['limits']['bytes']:
            raise ValueError('只保留 manifest.json 与 parts/ 下声明的 JSON，输出放在目录外：'+name)
        files[name]=file.read_text('utf8')
    return files


def reason(e):
    value=e.instance
    code=e.validator
    limit=e.validator_value
    if code in ('maxItems','minItems','maxLength','minLength','maxProperties','minProperties'):
        return f"{code} · {'上限' if code.startswith('max') else '下限'} {limit}，实际 {len(value)}"
    if code=='type':
        return f"type · 需要 {limit}，实际 {type(value).__name__}"
    if code=='additionalProperties' and isinstance(value,dict):
        unknown=sorted(set(value)-set(e.schema.get('properties',{})))
        return '不允许额外字段 '+str(unknown[:4])[:110] if unknown else e.message[-160:]
    if code in ('oneOf','anyOf') and e.context:
        nested=max(e.context,key=lambda item:len(item.absolute_path))
        return f"{code} 无匹配；分支提示 {'.'.join(map(str,nested.absolute_path))} · {reason(nested)}"
    if code=='uniqueItems':return '列表有重复项'
    message=e.message
    if message.startswith(repr(value)) and len(repr(value))>48:
        message='该值'+message[len(repr(value)):]
    return str(code)+' · '+message[:180]


def schema(doc,origins):
    definition=json.loads((ROOT/'project.schema.json').read_bytes())
    for error in Draft202012Validator(definition).iter_errors(doc):
        path='.'.join(map(str,error.absolute_path))
        if error.validator=='not' and path.startswith('world.actions.') and isinstance(error.instance,dict) and error.instance.get('checks') and error.instance.get('condition'):
            raise ValueError(f'project.json → {path}.checks + {path}.condition · 只保留一组条件')
        where=source_for(origins,path.removeprefix('world.')) if origins else dict(file='project.json',field=path)
        raise ValueError(f"{where['file']} → {where['field']} · {reason(error)[:250]}")


async def trial(d,seed):
    w,names,menu,signals=compile_world(d)
    bots=policies_for(d,names,menu,signals)
    s=w.session(17,seats=bots,streams=streams_for(d,seed))
    active={name:0 for name in names}
    async for event in s.stream(auto=True):
        if event['event']=='seat_decided' and any(k!='idle' for k in event['actions']):
            active[names[event['actor']]]+=1
    record=w.export(s)
    digest=history_fingerprint(w.replay(record.to_json()))
    if digest!=record.to_dict()['fingerprint'] or s.line.t!=d['rounds']:
        raise ValueError('终局或重放核验失败')
    return dict(seed=seed,steps=s.line.t,activeSteps=active,fingerprint=digest)


def main():
    if version('megumi-engine')!=RUNTIME:
        raise ValueError('需要 megumi-engine=='+RUNTIME)
    parser=argparse.ArgumentParser()
    parser.add_argument('command',choices=['schemas','impact','explore','plan','detach','attach','index','replace','evidence','expect','check','run','debug','join','split','zip','map'])
    parser.add_argument('project',type=Path)
    parser.add_argument('output',type=Path,nargs='?')
    parser.add_argument('--seed',type=int,default=0)
    parser.add_argument('--seat',type=int)
    parser.add_argument('--turn',type=int,default=1)
    parser.add_argument('--tiled',type=Path)
    parser.add_argument('--module')
    parser.add_argument('--file',type=Path)
    parser.add_argument('--from-step',type=int,default=1)
    parser.add_argument('--option',type=int,default=1)
    parser.add_argument('--ref')
    parser.add_argument('--count',type=int,default=1)
    args=parser.parse_args()
    if not 0<=args.seed<2**32:
        raise ValueError('seed must be a uint32')
    if args.output and (args.output.exists() or args.output.resolve().is_relative_to(args.project.resolve())):
        raise ValueError('输出必须是输入工程以外的新路径')
    if args.command=='schemas':
        print(json.dumps({'json.schemas':[dict(fileMatch=[glob],url=(ROOT/(name+'.schema.json')).as_uri()) for name,glob in [('manifest','/manifest.json'),('module','/parts/**/*.json'),('project','/*.world.json')]]},ensure_ascii=False,indent=2))
        return
    files=load(args.project,writing=args.output is not None)
    if args.command=='replace':
        if not args.file or args.module not in files or args.module==MANIFEST:
            raise ValueError('需要 --module 清单内路径 和 --file 新模块文件')
        files[args.module]=args.file.read_text('utf8')
    if args.command=='impact':
        from author import assemble_project
        from inspect_world import impact
        if not args.ref:raise ValueError('需要 --ref people:1')
        print(json.dumps(impact(*assemble_project(files),args.ref),ensure_ascii=False))
        return
    d,origins=checked(files)
    for i,p in enumerate(d['people']):
        for j,c in enumerate(p.get('cues',[])):
            for field,items in [('place','places'),('event','actions'),('relation','relations')]:
                if not isinstance(c,dict) or field not in c or (field!='relation' and c[field]==-1):continue
                if not any(x['id']==c[field] for x in d.get(items,[])):
                    src=source_for(origins,f'people.{i}.cues.{j}.{field}')
                    raise ValueError(f"{src['file']} → {src['field']} · 未找到 {items} 编号 {c[field]}")
    doc=dict(type='project',runtime=RUNTIME,world=d)
    schema(doc,origins)
    if args.command in ('explore','plan'):
        import inspect_world as tools
        if args.command=='explore':
            result=asyncio.run(tools.explore(d,origins,args.seed,args.count,args.seat,json.loads(args.file.read_bytes()) if args.file else None))
        else:
            if not args.file:raise ValueError('需要 --file 目标清单')
            seat=d['seat'] if args.seat is None else args.seat
            result=asyncio.run(tools.rehearse(d,seat,json.loads(args.file.read_bytes()),args.seed,args.from_step))
            if args.output:
                if not 1<=args.option<=len(result['options']):raise ValueError('检查 --option，从 1 起')
                chosen=result['options'][args.option-1]
                if not chosen.get('path'):raise ValueError('没有可导出的行动，请检查该选项是否受阻或开场已到达')
                args.output.write_text(dump(dict(runtime=RUNTIME,seed=args.seed,seat='r'+str(seat),path=chosen['path'],title=d['title'])),encoding='utf8')
        print(json.dumps(result,ensure_ascii=False,separators=(',',':')))
        return
    if args.command in ('detach','attach'):
        import zipfile
        from copy import deepcopy
        from media import attach,detach
        if not args.output or not args.file or args.output.resolve()==args.file.resolve():
            raise ValueError('需要新工程 ZIP 输出与单独的 --file 图片 ZIP')
        layout=dict(files=files,initial=deepcopy(d))
        if args.command=='detach':
            if args.file.exists() or args.file.resolve().is_relative_to(args.project.resolve()):
                raise ValueError('请将图片包另存到工程外新路径')
            assets=detach(d)
        else:attach(d,args.file)
        schema(doc,origins)
        archive=pack(split(d,layout))
        if args.command=='detach':
            with zipfile.ZipFile(args.file,'x') as z:
                for name,data in assets.items():z.writestr(name,data)
        args.output.write_bytes(archive)
        print('OK',args.command)
        return
    if args.command in ('index','evidence','expect'):
        from lens import index, evidence, verify
        if args.command=='index':result=index(d,origins)
        elif args.command=='expect':
            if not args.file:raise ValueError('需要 --file 预期文件')
            result=asyncio.run(verify(d,origins,json.loads(args.file.read_bytes()),trial))
        else:result=asyncio.run(evidence(d,origins,args.seed,d['seat'] if args.seat is None else args.seat,args.turn))
        print(json.dumps(result,ensure_ascii=False,separators=(',',':')))
        return
    if args.command=='debug':
        seat=d['seat'] if args.seat is None else args.seat
        print(dump(asyncio.run(diagnose(d,args.seed,'r'+str(seat),args.turn,origins))))
    elif args.command=='run':
        print(dump(asyncio.run(trial(d,args.seed))))
    elif args.command!='check':
        if not args.output:
            raise ValueError('缺少输出路径')
        if args.command in ('zip','replace'):
            args.output.write_bytes(pack(files))
        elif args.command=='split':
            for name,text in files.items():
                if not safe(name):
                    raise ValueError(name)
                dest=args.output/name
                dest.parent.mkdir(parents=True,exist_ok=True)
                dest.write_bytes(text.encode())
        else:
            if args.command=='map':
                from tiled import convert
                if not args.tiled:
                    raise ValueError('请提供 --tiled map.tmj')
                convert(d,json.loads(args.tiled.read_bytes()))
                schema(doc,{})
                checked(split(d))
            args.output.write_bytes(dump(doc).encode())
    if args.command not in ('debug','run'):
        print('OK',RUNTIME,d['title'],len(d['people']),'seats',len(d['actions']),'actions')


if __name__=='__main__':
    try:
        main()
    except Exception as error:
        print('ERROR:',str(error)[:700],file=sys.stderr)
        raise SystemExit(1)
