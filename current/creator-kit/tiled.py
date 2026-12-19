"""Import an explicit Tiled object layer, never evaluate files, templates or scripts."""
def convert(world, doc):
    if doc.get('type')!='map':
        raise ValueError('请选择 Tiled JSON 地图 .tmj')
    objects={}
    layers=[layer for layer in doc['layers'] if layer.get('name')=='MEGUMI']
    if len(layers)!=1 or layers[0]['type']!='objectgroup':
        raise ValueError('需要一个名为 MEGUMI 的对象层')
    for row in layers[0]['objects']:
        ident=row['id']
        if type(ident)!=int or ident<=0 or ident in objects or 'template' in row:
            raise ValueError('无效、重复 ID 或外部模板 '+str(ident))
        objects[ident]=row
    def props(row,types):
        result={}
        for item in row.get('properties',[]):
            key=item['name']
            if key in result or key not in types or item['type']!=types[key]:
                raise ValueError(f"Tiled #{row['id']} · 属性类型不符或重复 {key}")
            val=item['value']
            if type(val)!=(str if types[key]=='string' else int):
                raise ValueError(f"Tiled #{row['id']} · {key} 值无效")
            result[key]=val
        return result
    locations={}
    routes=[]
    for k,row in objects.items():
        kind=row.get('class') or row.get('type')
        if kind=='Place':
            data=props(row,{'placeId':'int'})
            if not row.get('name','').strip() or 'placeId' not in data:
                raise ValueError(f'Tiled #{k} 需要名称和 placeId')
            locations[k]=data['placeId']
        elif kind!='Route':
            raise ValueError(f'Tiled #{k} 请把类别设为 Place 或 Route')
    if len(set(locations.values()))!=len(locations):
        raise ValueError('重复的 placeId')
    for k,row in objects.items():
        if k in locations:
            continue
        data=props(row,{'source':'object','target':'object','cost':'int','duration':'int','travelers':'string','firstStep':'int','lastStep':'int'})
        if not all(data.get(s) in locations for s in ['source','target']) or 'cost' not in data:
            raise ValueError(f'Tiled #{k} 需要 source、target 地点对象引用和 cost')
        route=dict(id=k,source=locations[data['source']],target=locations[data['target']],
                   cost=data['cost'],duration=data.get('duration',1))
        if not 1<=data.get('firstStep',1)<=data.get('lastStep',world['rounds'])<=world['rounds']:
            raise ValueError(f'Tiled #{k} · firstStep/lastStep 应为总步数内的出发区间')
        for key in ('firstStep','lastStep'):
            if key in data:route[key]=data[key]
        if 'travelers' in data:
            route['travelers']=[int(x) for x in data['travelers'].split(',')]
        routes.append(route)
    previous={p['id']:p for p in world['places']}
    world['places']=[{**previous.get(v,{}),'id':v,'name':objects[k]['name']} for k,v in locations.items()]
    world['routes']=routes
