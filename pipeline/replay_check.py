"""Compare six completed, synthetic-only analyses. No credentials or online access."""
import hashlib
import json
from pathlib import Path
from statistics import median
from fabric_sync import ROOT,check
from cloud_audit import fingerprint

def outcome(a):
    o=a['operations']
    return [a['hits'],a['sites'],a['experiments']['conditions'],
            o['periods'],o['ledger'],o['ranks'],o['matches']]

def summarize(records):
    check(len(records)==6 and len({a['at'] for a in records})==6,'独立した6回分の記録が必要です')
    check(all(x["at"]<y["at"] for x,y in zip(records,records[1:])),"時刻順に並べてください")
    stamp=fingerprint(json.loads((ROOT/'src/packed.json').read_text()))
    version=hashlib.sha256((ROOT/'pipeline/cloud_rules.py').read_bytes()).hexdigest()
    baseline=outcome(records[0])
    digest=hashlib.sha256(json.dumps(baseline,sort_keys=True).encode()).hexdigest()
    runs=[]
    for idx,a in enumerate(records):
        o=a['operations']
        check(a['stamp']==stamp and a['rule']==version,'入力かルールが異なります')
        check(o['source']=='model' and o['verifiedRows']==len(o['ledger'])==72016 and
              o['matches']==208 and len(o['periods'])==6000 and len(o['ranks'])==37,
              '対象モデルの全件検算が必要です')
        check(a['reused']==23*(idx%2) and outcome(a)==baseline,'順序または結果が異なります')
        runs.append(dict(at=a['at'],reuse=a['reused'],total=a['totalSeconds'],
                         operations=o['seconds'],forecast=a['seconds']))
    def stats(items):
        result={}
        for k in ('total','operations','forecast'):
            vals=[r[k] for r in items]
            check(all(v>0 for v in vals),'実測値がありません')
            result[k]=dict(min=min(vals),median=median(vals),max=max(vals))
        return result
    return dict(runs=runs,full=stats(runs[::2]),fast=stats(runs[1::2]),digest=digest)

if __name__=='__main__':
    import sys
    if len(sys.argv)!=7:raise SystemExit('replay_check.py full1.json reuse1.json full2.json reuse2.json full3.json reuse3.json')
    report=summarize([json.loads(Path(f).read_text()) for f in sys.argv[1:]])
    print(json.dumps(report,indent=2))
