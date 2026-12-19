"""Keep artwork out of model context, reattach only to matching stable IDs."""
import base64
import zipfile

POSES='base|present|ask|hold|yes|no|message'
def paths(d):
    for group in ['places','people']:
        for obj in d[group]:
            stem=group+'/'+str(obj['id'])+'/'
            yield stem+'image',obj,'image'
            if group=='people':
                for pose in POSES.split('|'):
                    yield stem+pose,obj,pose

def detach(d):
    files={}
    for stem,obj,key in paths(d):
        row=obj if key=='image' else obj.get('art',{})
        if key not in row:continue
        header,text=row.pop(key).split(',',1)
        ext=header.split('/')[1].split(';')[0]
        files[stem+'.'+ext]=base64.b64decode(text,validate=True)
        if key!='image' and not row:del obj['art']
    if not files:raise ValueError('工程没有可分离的图片')
    return files

def attach(d,file):
    known={stem:(obj,key) for stem,obj,key in paths(d)}
    seen=set()
    if file.stat().st_size>15*1024**2:raise ValueError('资源包过大')
    with zipfile.ZipFile(file) as z:
        if sum(x.file_size for x in z.infolist())>4*1024**2:raise ValueError('图片总量过大')
        for x in z.infolist():
            stem,_,ext=x.filename.rpartition('.')
            if stem not in known or stem in seen or ext not in ('png','jpeg','webp') or x.file_size>450000:
                raise ValueError('编号失效、重复、类型或大小异常 '+x.filename[:100])
            obj,key=known[stem]
            row=obj if key=='image' else obj.setdefault('art',{})
            if key in row:raise ValueError('目标已有图片 '+stem)
            data=z.read(x)
            if not data.startswith({'png':b'\x89PNG\r\n\x1a\n','jpeg':b'\xff\xd8','webp':b'RIFF'}[ext]):
                raise ValueError('图片头异常 '+stem)
            row[key]='data:image/'+ext+';base64,'+base64.b64encode(data).decode('ascii')
            seen.add(stem)
        if not seen:raise ValueError('空图片包')
