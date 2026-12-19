"""Small author-facing views. Simulations and policy evidence come from WorldKit."""
import json
from jsonschema import Draft202012Validator
from author import diagnose, source_for, GROUPS

def index(d,origins):
    return {key:[[obj['id'],obj.get('name',str(obj.get('source',''))+'→'+str(obj.get('target',''))),
                  source_for(origins,f'{key}.{i}')['file']]
                 for i,obj in enumerate(d[key])] for key in GROUPS if key in d}

async def evidence(d,origins,seed,seat,turn):
    report=await diagnose(d,seed,'r'+str(seat),turn,origins)
    concise={k:report[k] for k in ['role','name','turn','location','active','before','submitted','delivered','after','receipts','transfers','payments','relationEvents']}
    concise['labels']=report['labels']
    if report['decision'].get('planning') is not None:
        concise['planning']=report['decision']['planning']
    concise['seed']=seed
    concise['mode']='auto'
    concise['rules']=[[dict(index=row['rule'],status=row['status'],
                            **{k:row[k] for k in ['failed','winner'] if k in row})
                       for row in step['rules']] for step in report['decision'].get('passes',[])]
    return concise

async def verify(d,origins,tests,trial):
    """Use JSON Schema const on selected top-level evidence fields, not scripts."""
    Draft202012Validator({'type':'array','minItems':1,'maxItems':64,'items':{
        'type':'object','required':['seat','turn','seed','expect'],'additionalProperties':False,
        'properties':{'seat':{'type':'integer','minimum':0},'turn':{'type':'integer','minimum':1},
        'seed':{'type':'integer','minimum':0,'maximum':4294967295},
        'expect':{'type':'object','minProperties':1,'propertyNames':{'enum':[
            'before','after','submitted','delivered','receipts','transfers','payments','relationEvents','rules','active']}}}}}).validate(tests)
    runs={}
    for i,row in enumerate(tests):
        seed=row['seed']
        if seed not in runs:runs[seed]=(await trial(d,seed))['fingerprint']
        result=await evidence(d,origins,seed,row['seat'],row['turn'])
        for key,wanted in row['expect'].items():
            if not Draft202012Validator({'const':wanted}).is_valid(result[key]):
                src=result['location']
                raise ValueError(f"预期[{i}] {src['file']} {src['field']} r{row['seat']} 第{row['turn']}步 {key} 实际 {json.dumps(result[key],ensure_ascii=False)[:260]}，预期 {json.dumps(wanted,ensure_ascii=False)[:200]}")
    return dict(verified=len(tests),fingerprints=runs)
