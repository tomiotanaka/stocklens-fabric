"""Independent replay of branch selection from original postings, no browser output."""
from pathlib import Path
from collections import Counter
import duckdb
root=Path(__file__).resolve().parents[1]
db=duckdb.connect()
db.execute('set threads=4')
for t in ['postings','products']:
    db.read_parquet(str(root/'datasets'/f'{t}.parquet')).create_view(t)
db.execute("""create temp table f as
    select branch,sku,period,abs(sum(amount)) gross from postings
    group by all having sum(amount)<>0""")
history=[]
for month in range(36,60):
    history.append(db.execute(f"""
    with features as (
      select branch,sku,count(*) as h,countif(period>={month}-3) as recent,
             countif(period>={month}-12) as y
      from f where period<{month} group by branch,sku
    ), ranked as (
      select branch,sku,
        row_number() over (partition by branch order by h desc,y desc,code) as l,
        row_number() over (partition by branch order by h+recent desc,y desc,code) as w,
        row_number() over (partition by branch order by y desc,code) as p
      from features join products using(sku)
    )
    select r.branch,countif(l<=30),countif(w<=30),countif(p<=30),
           sum(if(l<=30,gross,0)),sum(if(w<=30,gross,0)),sum(if(p<=30,gross,0))
    from ranked r join f using(branch,sku)
    where period={month} group by r.branch order by r.branch
    """).fetchall())
assert all([r[0] for r in m]==list(range(100)) for m in history)
allocation=Counter()
tally=Counter()
wins=Counter()
for site in range(100):
    scores=[sum(m[site][mode] for m in history[:12]) for mode in [1,2,3]]
    choice=scores.index(max(scores))+1
    allocation[choice]+=1
    totals=[sum(m[site][j] for m in history[12:]) for j in range(7)]
    wins['win' if totals[choice]>totals[3] else 'tie' if totals[choice]==totals[3] else 'loss']+=1
    for label,k in [('auto',choice),('long',1),('weighted',2),('base',3)]:
        tally[label]+=totals[k]
        tally[label+'_yen']+=totals[k+3]
assert dict(tally)==dict(auto=10397,auto_yen=19713730,long=10451,long_yen=19806200,
                         weighted=10412,weighted_yen=19730550,base=9256,base_yen=17241840),tally
assert allocation=={1:69,2:27,3:4} and wins=={'win':93,'tie':5,'loss':2}
print('PASS',dict(tally),dict(allocation),dict(wins))
