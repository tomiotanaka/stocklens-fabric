"""Third, SQL implementation. Compare the 3M synthetic postings to the packaged dashboard."""
from operations import ROOT,expected_top,expected_docs,snapshot_arrays,ledger_input
from fabric_sync import check
import json,duckdb,hashlib
def verify():
    db=duckdb.connect()
    db.execute('SET threads=4')
    db.read_parquet(str(ROOT/'datasets/postings.parquet')).create_view('postings')
    db.read_parquet(str(ROOT/'datasets/products.parquet')).create_view('products')
    db.read_parquet(str(ROOT/'artifacts/fabric-input/stocklens_ledger.parquet')).create_view('docs')
    db.execute("""CREATE TEMP TABLE balance AS SELECT period m,branch b,sku i,
      sum(qty) q,sum(amount) net FROM postings GROUP BY ALL HAVING sum(qty)<>0""")
    data=json.loads((ROOT/'src/packed.json').read_text())
    measurement=json.loads((ROOT/'src/benchmark.json').read_text())['measurement']
    check(measurement['batchMonths']==1 and len(measurement['batches'])==len(measurement['monthlySha256'])==60)
    # Rebuild the exact ordered keys from independent SQL, including the period.
    for m in range(60):
        rows=db.execute("SELECT (m*100+b)*30000+i AS k,q FROM balance WHERE m=? ORDER BY k",[m]).fetchall()
        digest=hashlib.sha256(''.join(f"{key},{qty}\n" for key,qty in rows).encode('ascii')).hexdigest()
        check(len(rows)==measurement['batches'][m][0] and digest==measurement['monthlySha256'][m],
              f'月別のSKU・数量が不一致です (period={m})')
    print('PASS 60 monthly SHA-256 checks against raw postings')
    arrays=snapshot_arrays(data)
    rows=db.execute("""WITH sides AS (
        SELECT docID,pm m,srcID b,prodID i,0 leg,if(kindID IN(0,3),postedQty-doneQty,doneQty-postedQty) delta FROM docs
        UNION ALL SELECT docID,pm,dstID,prodID,1,doneQty-postedQty FROM docs WHERE kindID=3
      ), joined AS (
        SELECT docID,leg,delta,sum(delta) over(partition by m,b,i) expected,coalesce(q,0) seen
        FROM sides LEFT JOIN balance USING(m,b,i)
      )
      SELECT docID,sum(if(leg=0,expected,0)),sum(if(leg=0,seen,0)),
        sum(if(leg=1,expected,0)),sum(if(leg=1,seen,0)),
        CASE WHEN bool_and(delta=0) THEN 0 WHEN bool_and(expected=seen AND expected<>0) THEN 2 ELSE 1 END
      FROM joined GROUP BY docID ORDER BY docID""").fetchall()
    check(rows==list(map(tuple,expected_docs(ledger_input(),arrays))),'SQL ledger mismatch')
    totals=db.execute('SELECT m,b,count(*),sum(net),sum(abs(net)) FROM balance GROUP BY ALL ORDER BY m,b').fetchall()
    check(len(totals)==6000)
    for m,b,n,v,g in totals:
        check(data['summary'][m*100+b][1:]==[n,v])
        a,i,q,_,p=arrays
        sl=slice(a[100*m+b],a[100*m+b+1])
        check(g==sum(abs(q[sl])*p[i[sl]]))
    out={}
    for m in range(23,60):
        top=db.execute("""SELECT i,code,count(*) n,count(distinct b) sites,count(distinct m) AS nmo,sum(net)
          FROM balance JOIN products ON i=sku WHERE m BETWEEN ? AND ?
          GROUP BY ALL ORDER BY n DESC,sites DESC,nmo DESC,code LIMIT 30""",[m-11,m]).fetchall()
        check(top==list(map(tuple,expected_top(m,data,arrays))),'SQL national mismatch')
        out[str(m)]=[[i,n,b,j,v] for i,c,n,b,j,v in top]
    print('PASS SQL vs snapshot: 72016 documents, 6000 branch-months, 37 x 30 ranked products')
    ops=json.loads((ROOT/'src/fabricRecord.json').read_text()).get('operations')
    if ops:
        check(ops['ledger']==[list(r[1:]) for r in rows])
        check(ops['ranks']==out)
        check(ops['periods']==[[data['summary'][100*m+b][0],n,v,g] for m,b,n,v,g in totals])
        print('PASS recorded DAX vs SQL')
    else:
        print('No recorded DAX operations, live comparison pending.')
if __name__=='__main__':verify()
