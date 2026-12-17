"""Reconcile the synthetic document sample against raw balance data, independently."""
import json
from pathlib import Path
import duckdb
root=Path(__file__).resolve().parents[1]
db=duckdb.connect()
db.read_parquet(str(root/'datasets'/'postings.parquet')).create_view('postings')
doc=json.loads((root/'src'/'documents.json').read_text())
assert len(doc)==72016
db.execute("""create table docs as select n as id, d[1] as m,d[2] as kind,d[3] as site,
 d[4] as dest,d[5] as i,d[6] as actual,d[7] as book
 from unnest(?::INTEGER[][]) with ordinality t(d,n)""",[doc])
rows=db.execute("""
with balances as (
 select period m,branch as site,sku i,sum(qty) as balance from postings group by all
), flows as (
 select id,m,site,i,if(kind in (0,3),book-actual,actual-book) delta from docs
 union all select id,m,dest,i,actual-book from docs where kind=3
), normalized as (
 select *,sum(delta) over(partition by m,site,i) as expected from flows
), matched as (
 select id,bool_and(expected<>0 and coalesce(balance,0)=expected and delta<>0) as agrees
 from normalized left join balances using(m,site,i) group by id
)
select m,kind,count(*),countif(agrees),countif(actual<>book) from docs join matched using(id) group by m,kind order by m,kind
""").fetchall()
print('all', [sum(r[i] for r in rows) for i in (2,3,4)],'latest',rows[-4:])
assert sum(r[3] for r in rows[-4:])==8
