"""Reconstruct both exclusive lists directly from raw postings for the four sites."""
from pathlib import Path
import duckdb
root=Path(__file__).resolve().parents[1]
db=duckdb.connect()
for t in ['postings','products']:
    db.read_parquet(str(root/'datasets'/f'{t}.parquet')).create_view(t)
result=db.execute("""
with f as (
 select branch,sku,period,sum(amount) as net
 from postings where branch in (36,5,62,59)
 group by all having sum(amount)<>0
), counts as (
 select branch,sku,t,count(*) as h,countif(period>=t-12) as y
 from f cross join range(48,60) months(t) where period<t group by all
), ranks as (
 select *,row_number() over(partition by branch,t order by h desc,y desc,code)<=30 as full_list,
          row_number() over(partition by branch,t order by y desc,code)<=30 as annual
 from counts join products using(sku)
)
select r.branch,full_list,count(*),count(f.net),sum(h-y),sum(y),
       countif(r.sku<30 and f.net is not null),sum(coalesce(abs(net),0))
from ranks r left join f on r.t=f.period and r.sku=f.sku and r.branch=f.branch
where full_list<>annual group by all order by 1,2
""").fetchall()
def summary(flag):
    return [sum(row[k] for row in result if row[1]==flag) for k in range(2,8)]
assert summary(True)==[710,107,7177,1838,61,187030],result
assert summary(False)==[710,61,2094,3277,2,99690],result
diff={a[0]:a[3]-b[3] for a,b in zip(result[::2],result[1::2])}
assert diff=={36:-18,5:-16,62:-12,59:0}
print('PASS exclusive slots, hits, older history, year, special hits, absolute amount',summary(True),summary(False),diff)
buckets=db.execute("""
with f as (
 select sku,period from postings where branch=36 group by all having sum(amount)<>0
), x as (
 select sku,t,countif(period>=t-12) as score,countif(period>=t-3) as recent
 from f cross join range(48,60) m(t) where period<t group by all
), chosen as (
 select * from x join products using(sku)
 qualify row_number() over (partition by t order by score desc,code)<=30
), ranked as (
 select *,min(score) over (partition by t) as cutoff from chosen
)
select countif(recent=0),countif(recent>0 and score=cutoff),countif(recent>0 and score>cutoff)
from ranked r anti join f on f.sku=r.sku and f.period=r.t
""").fetchone()
assert buckets==(51,107,123),buckets
print('PASS Kushiro missed slots',buckets)
