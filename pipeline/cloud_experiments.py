"""Run controlled comparisons on temporary monthly scores inside the Power BI engine."""
from datetime import datetime,timezone
import time,json
from fabric_sync import ROOT,check
import cloud_rules as cr

def pick(scores):
    return scores.index(max(scores))

def reference(scores,j):
    base=[sum(c) for c in zip(*scores[:12])]
    def adapt(t):
        points=[sum(c)+sum(c[-3:]) for c in zip(*scores[t-12:t])]
        return pick(points) if max(points)-points[0]>=4 else 0
    modes=[pick(base[:3]),pick(base),adapt(12),adapt(j)]
    return modes+[scores[j][k] if j<24 else 0 for k in modes]

def read_choices(query,sites):
    rows=query(cr.selection_query(sites))
    check(len(rows)==len(sites)*13,'方式選択の応答に欠落があります')
    for b,site in enumerate(sites):
        scores=site['scores']
        selected=[]
        for i in range(13):
            row=rows[13*b+i]
            result=[row['['+k+']'] for k in ['b','j','a','d','f','c','ah','dh','fh','ch']]
            check(result==[b,i+12]+reference(scores,i+12),'方式判定または的中検証が一致しません')
            selected.append(result[2:])
        site['choices']=selected

def totals_for(sites):
    hits=[0]*9
    for site in sites:
        for j,choice in enumerate(site['choices'][:12]):
            for k,n in enumerate(site['scores'][j+12]+choice[4:]):hits[k]+=n
    return hits

def compare_ranges(query,results):
    names=[f'k{i}' for i in range(9)]+['extra','rule','reviewed']
    scenarios=list(dict.fromkeys(r['key'] for r in results))
    rows=[[scenarios.index(r['key']),r['seed'],*r['hits']] for r in results]
    cloud=query(cr.intervals(rows))
    check(len(cloud)==len(scenarios)==5)
    output=[]
    for key,row in zip(scenarios,cloud):
        runs=[r for r in results if r['key']==key]
        check(len(runs)==3)
        metrics=[h+[h[6]-h[5],h[7]-h[6],h[8]-h[7]] for h in (r['hits'] for r in runs)]
        summary={}
        for name,col in zip(names,zip(*metrics)):
            values=[row['['+prefix+name+']'] for prefix in ('min','sum','max')]
            check(values==[min(col),sum(col),max(col)],'試行別成績の集計が一致しません')
            summary[name]=values
        output.append(dict(key=key,runs=runs,summary=summary))
    return output

def calculate(query,progress):
    records=json.loads((ROOT/'pipeline/replicates.json').read_text())
    check(len(records)==15)
    start=time.monotonic()
    results=[]
    for i,record in enumerate(records):
        progress(f'Fabric で比較条件を検証中　{i+1} / 15')
        sites=[dict(scores=s) for s in record['scores']]
        check(len(sites)==100)
        read_choices(query,sites)
        results.append(dict(key=record['key'],seed=record['seed'],hits=totals_for(sites)))
    out=dict(conditions=compare_ranges(query,results),at=datetime.now(timezone.utc).isoformat(timespec='seconds'),
             elapsed=round(time.monotonic()-start,2))
    return out
