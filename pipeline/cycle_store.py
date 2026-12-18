"""Read the synthetic append-only feed and conditionally save numeric review events."""
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock
import time

import duckdb
import requests

from delta_read import SETTINGS, files, reader, root

# Independent replay, with unbooked movements grouped by branch, item and month.
PIN = [
    '9f14a1f329db9c11ebecfc5b6114bded82afb365eb2e5ce47119dd68847f71f8',
    '30266973b23c7af1c9a9de9bc42ab511712e055ec3163e9a814a6ab8bff3a985',
    '6040391001df537806bb0f58e7f9d4d71e2c1c464aaeffa741829bdd5e6ca188',
]
mutex = Lock()

class CycleError(Exception):
    def __init__(self,message,code=422):
        super().__init__(message)
        self.code=code

def check(ok):
    if not ok:
        raise CycleError('月次の版、件数または履歴が一致しません。再取得してください。')

def valid_batch(version, row, last):
    period, body, digest = row
    check(period==version+57 and sha256(body.encode()).hexdigest()==digest)
    if version<len(PIN):
        check(digest==PIN[version])
    m, docs, previous = json.loads(body)
    check(period==m and 1<=len(docs)<=2000 and len(previous)==len(last))
    def ints(values,size):
        return len(values)==size and all(type(x) is int and abs(x)<2**31 for x in values)
    for r in docs:
        check(ints(r,9))
        i,kind,b,d,sku=r[:5]
        check(i>0 and kind in range(4) and b in range(100) and sku in range(30000))
        check((d in range(100) and d!=b) if kind==3 else (d==-1 and r[7:]==[0,0]))
    check(len({r[0] for r in docs})==len(docs))
    for j,r in enumerate(previous):
        check(ints(r,3) and r[0]==last[j][0])
    return [period,docs,previous,digest]

def months(get):
    # This writer emits exactly one part per Delta commit. No rewrites or checkpoints required.
    def log(v):
        return get('_delta_log/%020d.json'%v,True)
    result=[]
    seen=set()
    with TemporaryDirectory() as folder, duckdb.connect(config={'threads':2,'memory_limit':'256MB'}) as db:
        for v in range(61):
            raw=log(v)
            if raw is None:
                check(result and log(v+1) is None)
                return result
            check(v<60)
            if v==0:
                header=b'\n'.join(line for line in raw.splitlines() if 'add' not in json.loads(line))
            else:
                check(all(set(json.loads(line)) in ({'add'},{'commitInfo'},{'txn'}) for line in raw.splitlines()))
            parts=files(raw if not v else header+b'\n'+raw)
            check(len(parts)==1)
            name,size=next(iter(parts.items()))
            check(name not in seen)
            seen.add(name)
            obj=get(name)
            check(len(obj)==size)
            path=Path(folder)/name
            path.write_bytes(obj)
            rows=db.execute('select period,payload,digest from read_parquet(?) limit 2',[str(path)]).fetchall()
            check(len(rows)==1)
            result.append(valid_batch(v,rows[0],result[-1][1] if result else []))
    raise CycleError('追記できる期間を超えました。')

def replay(batches,events):
    known={(m,row[0]) for m,rows,_,_ in batches for row in rows}
    repeated={(m-1,r[0]) for m,_,prev,_ in batches for r in prev if r[1] or r[2]}
    state={}
    check(isinstance(events,list) and len(events)<=5000)
    for event in events:
        check(isinstance(event,list) and len(event) in (5,6) and all(type(x) is int for x in event))
        m,i,team,cause,action=event[:5]
        key=m,i
        check(key in known and team in (1,2,3) and cause in range(5) and action in range(5))
        old=state.get(key)
        if len(event)==6:
            check(key in repeated and old==event[:5] and action>0 and event[5]==1)
        elif not old:
            check(cause==action==0)
        elif not old[3]:
            check(old[2]==team and cause>0 and action==0)
        else:
            check(not old[4] and event[:4]==old[:4] and action>0)
        state[key]=event
    return state

def board_request(url, token, body=None, tag=None):
    headers={'Authorization':'Bearer '+token,'x-ms-version':'2021-06-08'}
    if body is not None:
        headers.update({'Content-Type':'application/json','x-ms-blob-type':'BlockBlob'})
        headers.update({'If-Match':tag} if tag else {'If-None-Match':'*'})
    r=requests.request('GET' if body is None else 'PUT',url,headers=headers,data=body,
                       allow_redirects=False,timeout=(6,12))
    if body is None and r.status_code==404 and r.headers.get('x-ms-error-code')=='BlobNotFound':
        return [],None
    if r.status_code in (409,412):
        raise CycleError('ほかの画面が先に更新しました。最新の判定を確認してください。',409)
    if body is not None:
        check(r.status_code==201)
        return
    check(r.status_code==200 and r.headers.get('ETag') and len(r.content)<=512000)
    return r.json(),r.headers['ETag']

def exchange(token,body):
    check(isinstance(body,dict) and set(body) in (set(),{'event','revision'}))
    base=root(json.loads(SETTINGS.read_text()))
    prefix=base.removesuffix('sl_lab_v1_')+'sl_cycle_v1/'
    url=base.split('/Tables/')[0].replace('.dfs.','.blob.')+'/Files/stocklens_cycle/tasks/board.json'
    with mutex:
        started=time.monotonic()
        batches=months(reader(token,prefix))
        events,tag=board_request(url,token)
        replay(batches,events)
        def revision():
            return sha256(((tag or 'empty')+batches[-1][-1]).encode()).hexdigest()
        if 'event' in body:
            if body['revision']!=revision():
                raise CycleError('ほかの画面または月次データが先に更新されました。再取得してください。',409)
            proposed=events+[body['event']]
            replay(batches,proposed)
            board_request(url,token,json.dumps(proposed,separators=(',',':')).encode(),tag)
            events,tag=board_request(url,token)
            check(events[:len(proposed)]==proposed)
            replay(batches,events)
        return dict(batches=batches,events=events,revision=revision(),
                    priority=verified_priority(token,url,batches,events),
                    elapsedMs=round(1000*(time.monotonic()-started)))

def verified_priority(token,url,batches,events):
    """Only a snapshot bound to these exact validated inputs may be called a Fabric result."""
    from priority import fingerprint, reference
    key=fingerprint(batches,events)
    target=url.removesuffix('board.json')+'rank-v1-'+key+'.json'
    try:
        obj,tag=board_request(target,token)
        if tag is None:
            return {'status':'pending'}
        expected={'version':1,'key':key,'asOf':batches[-1][0],'rows':reference(batches,events)}
        compact=lambda x: json.dumps(x,separators=(',',':'),sort_keys=True)
        check(compact(obj)==compact(expected))
        return {'status':'verified',**expected}
    except (CycleError,requests.RequestException,ValueError):
        return {'status':'unavailable'}
