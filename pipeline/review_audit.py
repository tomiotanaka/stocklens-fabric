"""Run inside the StockLens folder with synthetic datasets/postings.parquet prepared."""
import json
from collections import defaultdict
import duckdb
import numpy as np
with open("src/fabricRecord.json") as f:
    expected = np.array(json.load(f)["operations"]["ledger"])
with open("src/documents.json") as f:
    docs = np.array(json.load(f))
assert len(docs)==len(expected)==72016
legs = defaultdict(int)
for m,k,b,d,i,x,y,_ in docs:
    legs[m,b,i] += (x-y)*(-1 if k in (0,3) else 1)
    if k==3:
        legs[m,d,i] += x-y
v,w = np.array([(legs[m,b,i],legs[m,d,i] if k==3 else 0) for m,k,b,d,i,*_ in docs]).T
assert np.array_equal(v,expected[:,0]) and np.array_equal(w,expected[:,2])
db=duckdb.connect()
db.execute('set threads=3')
r=db.execute("select (period::bigint*100+branch)*30000+sku as id, sum(qty)::bigint as s from 'datasets/postings.parquet' group by 1 having sum(qty)<>0 order by 1").fetchnumpy()
def qty(key):
    j=np.searchsorted(r['id'],key).clip(max=len(r['id'])-1)
    return np.where(key==r['id'][j],r['s'][j],0)
m,k,b,d,i,x,y,_=docs.T
assert (i<8).sum()==16
values=[]
for lag in range(60):
    month=(m+lag)%60
    a=qty((month*100+b)*30000+i)
    z=qty((month*100+d)*30000+i)
    ok=(x!=y)&(v!=0)&(v==a)&((k!=3)|((w!=0)&(w==z)))
    if not lag:
        assert np.array_equal(expected[:,4]==2,ok)
    values.append([int(ok.sum()),int(ok[i>=8].sum()),int(ok[i<8].sum())])
from pathlib import Path
counts=[r[0] for r in values]
out=dict(active=int((x!=y).sum()),actual=counts[0],controls=counts[1:],
         median=int(np.median(counts[1:])),atLeast=sum(t>=counts[0] for t in counts[1:]),
         scripted=values[0][-1],other=values[0][1])
Path('src/controlStats.json').write_text(json.dumps(out, separators=(',',':'))+'\n')
print(out)
