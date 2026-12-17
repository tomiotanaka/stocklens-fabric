"""Calculate actual model results in Power BI, compare against the current snapshot."""
import base64,gzip,hashlib,json,time,os
from datetime import datetime,timezone
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from fabric_sync import STORE,SNAP,check,SyncError
import cloud_rules as cr
from pathlib import Path
def write_atomic(dest,record):
    tmp=dest.with_suffix('.tmp')
    tmp.write_text(json.dumps(record,separators=(',',':'),ensure_ascii=False))
    os.replace(tmp,dest)
def fingerprint(data):
    sha=hashlib.sha256()
    for field in ['summary','prods','offices','sku','qty']:
        sha.update(json.dumps(data[field],ensure_ascii=False,separators=(',',':')).encode())
    return sha.hexdigest()
def array(data,key,kind):
    return np.frombuffer(gzip.decompress(base64.b64decode(data[key])),dtype=kind)
def site_check(rows,n=100):
    check(len(rows)==n and [r['[b]'] for r in rows]==list(range(n)),'営業所別の分析結果が不足しています')
def extract(query,progress,data,reuse=False):
    t=len(data['summary'])//100
    check(t>=60)
    start=time.monotonic()
    progress('Fabric で過不足の相殺と連続発生を集計中')
    gross=query(cr.hidden(t-1))
    site_check(gross)
    repeat=query(cr.repeats(t))
    # Reuse 23 older monthly scores only with an identical input snapshot and rule version.
    old=data['fabric'].get('audit',{})
    stamp=fingerprint(data)
    rule=hashlib.sha256(Path(cr.__file__).read_bytes()).hexdigest()
    cached=reuse and old.get('stamp')==stamp and old.get('rule')==rule and old.get('t')==t
    history=[ [site['scores'][j] for site in old['sites']] for j in range(23)] if cached else []
    def score(j):
        rows=query(cr.rank_query(j))
        site_check(rows)
        return [[r[f'[m{k}]'] for k in range(5)] for r in rows]
    progress('Fabric で最新月を再計算中' if cached else 'Fabric で24か月分を検証中')
    with ThreadPoolExecutor(max_workers=2) as pool:
        for monthly in pool.map(score,range(t-24+len(history),t)):
            history.append(monthly)
            progress(f'Fabric で100営業所の予測を検証中　{len(history)} / 24か月')
    progress('Fabric で翌月の5方式のTOP30を計算中')
    ranked=query(cr.rank_query(t,full=True))
    check(len(ranked)==15000,'候補が不足しています')
    check(query(cr.hidden(t-1))==gross,'集計中にモデルが変化しました')
    return dict(at=datetime.now(timezone.utc).isoformat(timespec='seconds'),stamp=stamp,rule=rule,reused=23 if cached else 0,
       seconds=round(time.monotonic()-start,2),t=t,gross=gross,repeat=repeat,history=history,ranked=ranked)
def validate_extract(data,raw):
    # Independently rebuild the lists from signed balances before accepting any output.
    t=raw['t']
    check(t==len(data['summary'])//100 and raw['stamp']==fingerprint(data),'更新時点の異なるデータです')
    products=data['prods']
    prices=np.array([p[2] for p in products],dtype=np.int64)
    order=np.argsort(np.argsort([p[0] for p in products]))
    sku=array(data,'sku','<u2')
    qty=array(data,'qty','i1')
    ends=np.cumsum([0]+[r[1] for r in data['summary']])
    check(ends[-1]==len(sku)==len(qty))
    def segment(j,b):
        return slice(ends[100*j+b],ends[100*j+b+1])
    def codes(j,b):
        return sku[segment(j,b)]
    repeat=[[] for _ in range(100)]
    for row in raw['repeat']:
        repeat[row['[b]']].append(row['[i]'])
    ranked=[[[] for _ in range(5)] for _ in range(100)]
    for r in raw['ranked']:
        ranked[r['[b]']][r['[m]']].append(r)
    check(len(raw['history'])==24 and all(len(x)==100 for x in raw['history']))
    def freq(months,b):
        return np.bincount(np.concatenate([codes(j,b) for j in months]),minlength=len(prices))
    site_check(raw['gross'])
    out=[]
    for b in range(100):
        def recent(j,n):return freq(range(j-n,j),b)
        sl=segment(t-1,b)
        amounts=qty[sl]*prices[sku[sl]]
        pos=int(amounts[amounts>0].sum())
        neg=int(-amounts[amounts<0].sum())
        g=pos+neg
        diff=pos-neg
        r=raw['gross'][b]
        check([r['['+k+']'] for k in ['s','g','n','pos','neg','covered','flag']]==
              [diff,g,len(amounts),pos,neg,g-abs(diff),int(g>0 and abs(diff)*100<=g)],'過不足集計が一致しません')
        check(np.flatnonzero(recent(t,3)==3).tolist()==repeat[b],'3か月連続の判定が一致しません')
        history=[]
        for j in range(t-24,t+1):
            h=recent(j,j)
            y=recent(j,12)
            near=recent(j,3)
            half=recent(j,6)
            seasonal=freq([m for m in range(j-10) if (j-m)%12 in (0,1,11)],b)
            values=(h,h+near,y,seasonal,half+2*near)
            if j<t:
                observed=np.zeros(len(prices),dtype=bool)
                observed[codes(j,b)]=True
            trial=[]
            for k,points in enumerate(values):
                score=points*500000+y*30001-order
                top=np.argpartition(-score,29)[:30]
                if j<t:
                    trial.append(int(observed[top].sum()))
                else:
                    expected=top[np.argsort(-score[top])]
                    records=ranked[b][k]
                    check([item['[i]'] for item in records]==expected.tolist(),'予測順位が一致しません')
                    for i,item in zip(expected,records):
                        check([item['['+key+']'] for key in ('v','h','y','r','e','x','c')]==
                              [points[i],h[i],y[i],near[i],seasonal[i],half[i],products[i][0]],'優先点に不一致があります')
            if j<t:
                check(trial==raw['history'][j-(t-24)][b],'予測の的中数が一致しません')
                history.append(raw['history'][j-(t-24)][b])
        out.append(dict(scores=history,repeat=repeat[b],gross=int(r['[g]']),net=r['[s]'],count=r['[n]'],
            positive=int(r['[pos]']),negative=int(r['[neg]']),hidden=r['[covered]'],flag=bool(r['[flag]']),
            lists=[[[x['['+k+']'] for k in ('i','v','h','y','r','e','x')] for x in rows] for rows in ranked[b]]))
    return out

def assemble(query,progress,raw,data):
    from cloud_experiments import read_choices,totals_for
    progress('予測・連続発生・相殺の結果を照合中')
    sites=validate_extract(data,raw)
    progress('Fabric で営業所別の方式選択と的中評価を実行中')
    read_choices(query,sites)
    return dict(at=raw['at'],stamp=raw['stamp'],rule=raw['rule'],reused=raw['reused'],seconds=raw['seconds'],t=raw['t'],hits=totals_for(sites),sites=sites)

def publish(data,audit,experiments,dest=SNAP):
    current=json.loads(dest.read_text())
    check(fingerprint(current)==fingerprint(data) and data['fabric']['at']==current['fabric']['at'],
          '取得データが変わりました。分析をやり直してください')
    audit={**audit,'experiments':experiments}
    current['fabric']['audit']=audit
    write_atomic(dest,current)
    return audit

def analyze(query,progress,full=False):
    from operations import execute
    start=time.monotonic()
    from cloud_experiments import calculate
    check(SNAP.exists(),'先にFabricから更新してください')
    data=json.loads(SNAP.read_text())
    ops=execute(query,progress,data)
    raw=extract(query,progress,data,reuse=not full)
    audit=assemble(query,progress,raw,data)
    experiments=calculate(query,progress)
    audit.update(operations=ops,totalSeconds=round(time.monotonic()-start,2))
    return publish(data,audit,experiments)
