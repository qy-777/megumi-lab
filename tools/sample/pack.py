from pathlib import Path
import json,hashlib
obj=json.loads(Path('cache.json').read_bytes())
symbols={}
def intern(i):
    return symbols.setdefault(json.dumps(i,ensure_ascii=False,separators=(',',':')),len(symbols))
keys=list(obj['frames'][0])
frames=[[intern(f[k]) for k in keys] for f in obj['frames']]
assert all(set(f)==set(keys) for f in obj['frames'])
obj.update(keys=keys,values=list(map(json.loads,symbols)),frames=frames)
# Compress each path into a trie. A leaf or branch has frame id, optional wait
# lengths and children in menu order. A missing choice cannot be followed.
paths=obj.pop('paths')
def branch(key):
    row=paths[key]
    if len(key.split('.'))==obj['rounds']+1:return row[0]
    children=[branch(key+'.'+str(obj['codes'][c['id']])) for c in obj['values'][frames[row[0]][keys.index('choices')]]]
    return [row[0],children,*row[1:]]
obj['roots']=[branch(str(i)) for i in obj['seeds']]
del obj['codes'],obj['rounds']
data=json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode()
Path('night.frames.json').write_bytes(data)
print(len(data),hashlib.sha256(data).hexdigest())
