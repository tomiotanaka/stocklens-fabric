"""Recompute the frozen October comparison without using October in selection."""
import json
from collections import Counter
from hashlib import sha256
from pathlib import Path
from priority import reference, fingerprint

ROOT=Path(__file__).resolve().parents[1]


def rebuild(lab, drops):
    """Independent ledger arithmetic. Recompute all five months from the raw fixture."""
    import duckdb
    balances, legs, docs = Counter(), Counter(), []
    with duckdb.connect() as db:
        def files(key):
            return [str(lab/f'stocklens_{key}.parquet')]+[str(drops/str(m)/f'{key}.parquet') for m in (60,61)]
        rows=db.execute('SELECT period,branch,sku,qty FROM read_parquet(?) WHERE period>=57',
                        [files('detail')]).fetchall()
        if Counter(m for m,*_ in rows)!={m:50000 for m in range(57,62)}:
            raise ValueError('incomplete months')
        for m,b,s,q in rows:
            balances[m,b,s]+=q
        docs=db.execute('''SELECT pm,docID,kindID,srcID,dstID,prodID,doneQty-postedQty
            FROM read_parquet(?) WHERE pm>=57 AND doneQty<>postedQty ORDER BY docID''',
            [files('ledger')]).fetchall()
    for m,i,k,a,b,s,q in docs:
        legs[m,a,s]+=q if k in (1,2) else -q
        if k==3:
            legs[m,b,s]+=q
    batches=[]
    for m in range(57,62):
        current=[[i,k,a,b,s,legs[m,a,s],balances[m,a,s],legs[m,b,s],balances[m,b,s]]
                 for t,i,k,a,b,s,q in docs if t==m]
        prev=[[i,balances[m,a,s],balances[m,b,s]] for t,i,k,a,b,s,q in docs if t==m-1 and m>57]
        data=[m,current,prev]
        batches.append(data+[sha256(json.dumps(data,separators=(',',':')).encode()).hexdigest()])
    return batches


def compare(prior,events,month,limit=5):
    if month[0]!=prior[-1][0]+1 or not 1<=limit<=30:
        raise ValueError('invalid month or budget')
    result=[]
    for history in ([],events):
        selected=[r[0] for r in reference(prior,history)[:limit]]
        inspected=[r for r in month[1] if r[4] in selected]
        hits=[r[0] for r in inspected if r[5] and r[5]==r[6] and (r[1]!=3 or (r[7] and r[7]==r[8]))]
        result.append((selected,len(inspected),hits))
    return result


def control(lab):
    """Replay fixed lists against all pre-injection months, not a prospective forecast."""
    import duckdb
    sql=(ROOT/'pipeline/cycle_spark.py').read_text().split('rows = spark.sql("""')[1].split('""").collect()')[0]
    with duckdb.connect() as db:
        db.read_parquet(str(lab/'stocklens_detail.parquet')).filter("period<48").create_view('cycle_detail')
        db.read_parquet(str(lab/'stocklens_ledger.parquet')).filter("pm<48").create_view('cycle_docs')
        rows=db.execute(sql).fetchall()
    out=[Counter() for _ in range(48)]
    for m,i,k,a,b,s,expected,actual,other,seen,*_ in rows:
        if expected and expected==actual and (k!=3 or (other and other==seen)):
            out[m][s]+=1
    return [dict(sorted(counts.items())) for counts in out]


if __name__=='__main__':
    full=rebuild(ROOT/'artifacts/lab-kit',ROOT/'artifacts/cycle')
    months=json.loads((ROOT/'src/cycleRecord.json').read_text())
    record=json.loads((ROOT/'src/priorityRecord.json').read_text())
    events=record['events']
    assert full[:-1]==months and reference(months,events)==record['snapshot']['rows']
    assert fingerprint(months,events)==record['snapshot']['key']
    for budget in (1,3,5,10,30):
        print(budget,[(n,len(h)) for _,n,h in compare(months,events,full[-1],budget)])
    print('October',len(full[-1][1]),full[-1][3][:12],'November',len(reference(full,events)))
    latest=json.loads((ROOT/'src/octoberRecord.json').read_text())
    assert full[-1]==latest['month']
    assert reference(full,events)==latest['snapshot']['rows']
    assert fingerprint(full,events)==latest['snapshot']['key']
    results=control(ROOT/'artifacts/lab-kit')
    assert json.loads(json.dumps(results))==json.loads((ROOT/'src/monthControl.json').read_text())
    print('Control', [sum(row.get(s,0) for row in results for s in ids)
                      for ids,_,_ in compare(months,events,full[-1])])
