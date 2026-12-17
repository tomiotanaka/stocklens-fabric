from pathlib import Path
import json,gzip,base64,duckdb
import numpy as np
root=Path(__file__).resolve().parents[1]
con=duckdb.connect()
con.execute('set threads=4')
for name in ['postings','inventory','products','offices','balances','summary','ranking']:
    source=root/'datasets'/(name+'.parquet' if name in ['postings','inventory','products','offices'] else 'derived/'+name+'/*.parquet')
    con.execute(f"create view {name} as select * from read_parquet('{source}')")
def sql(q):return con.execute(q)
def scalar(q):return sql(q).fetchone()[0]
sql('create table checked as select period,branch,sku,sum(amount) as net,sum(qty) as units from postings group by all having sum(amount)<>0')
sql('create view summaries as select branch,period,sum(net) as net,count(*) as affected,items from inventory join checked using (branch,period) group by all')
sql('''create view top30 as select sku,count(*) as occurrences,count(distinct branch) as sites,count(distinct period) as months,sum(net) as net
from checked join products using(sku) where period>=48 group by sku,code order by occurrences desc,sites desc,months desc,code limit 30''')
for a,b,cols in [('checked','balances','period,branch,sku,net,units'),('summaries','summary','branch,period,net,affected,items'),('top30','ranking','sku,occurrences,sites,months,net')]:
    def diff(left,right):return scalar(f'select count(*) from (select {cols} from {left} except all select {cols} from {right}) t')
    assert not diff(a,b) and not diff(b,a)
    print(a,scalar('select count(*) from '+a),'match')
assert scalar('select count(*) from checked where branch=0 and period>=48 and ((sku=0 and units=-12) or (sku=10 and units=12))')==24
assert scalar('select count(*) from checked where branch in (0,1) and period>=48 and sku=1 and units=if(branch=0,-11,11)')==24
assert sql('select branch,count(*),count(*) filter(period>=54) from checked where branch in (2,3) and sku=2 and period>=48 group by branch order by branch').fetchall()==[(2,6,0),(3,12,6)]
data=sql('select sku,units from balances order by period,branch,sku').fetchnumpy()
assert np.max(np.abs(data['units']))<=127
sku=data['sku'].astype('<u2')
qty=data['units'].astype('i1')
summary=sql('select items,affected,net from summary order by period,branch').fetchall()
prods=sql('select code,product_name,price,pack from products order by sku').fetchall()
def pack(arr):
    return base64.b64encode(gzip.compress(arr.tobytes(),compresslevel=3,mtime=0)).decode()
metadata=dict(prods=prods,summary=summary,offices=[r[0] for r in sql('select office_name from offices order by branch').fetchall()],sku=pack(sku),qty=pack(qty))
(root/'src/packed.json').write_text(json.dumps(metadata,ensure_ascii=False,separators=(',',':')))
snapshot=dict(count=scalar('select count(*) from checked'),rank=sql('select sku,occurrences,sites,months,net from top30 order by occurrences desc,sites desc,months desc,sku').fetchall(),monthly=sql('select sum(items),sum(affected),sum(net) from summaries group by period order by period').fetchall())
(root/'pipeline/expected.json').write_text(json.dumps(snapshot))
print('latest',snapshot['monthly'][-1],snapshot['rank'][:2],sql('select branch,affected,items,net from summary where period=59 order by affected/items desc limit 3').fetchall())
