"""Independent evaluation on raw demo data. Only pre-target periods enter scores."""
from pathlib import Path
import duckdb

root = Path(__file__).resolve().parents[1]
db = duckdb.connect()
db.execute("set threads=4")
for name in ('postings','products'):
    db.read_parquet(str(root/'datasets'/f'{name}.parquet')).create_view(name)
db.execute("""create temp table balances as
 select branch, sku, period from postings
 group by all having sum(amount)<>0""")
scores=[]
for t in range(48,60):
    # At one office, annual count, distinct months and occurrence count coincide.
    # The query also retains the best-ranked 30 when the two rules disagree.
    scores.extend(db.execute(f"""
    with histories as (
      select branch,sku,count(*)+countif(period>={t-3}) as score,
             countif(period>={t-12}) as recent
      from balances where period<{t} group by all
    ), ranked as (
      select branch,sku,
        row_number() over (partition by branch order by score desc,recent desc,code) as predicted,
        row_number() over (partition by branch order by recent desc,code) as standard
      from histories join products using(sku)
    )
    select a.branch,countif(predicted<=30 and z.sku is not null),
           countif(standard<=30 and z.sku is not null)
    from ranked a left join balances z on a.sku=z.sku and a.branch=z.branch and z.period={t}
    where predicted<=30 or standard<=30 group by a.branch order by a.branch
    """).fetchall())
assert len(scores)==1200
per_site=[(sum(r[1] for r in scores if r[0]==i),sum(r[2] for r in scores if r[0]==i)) for i in range(100)]
totals=(sum(x for x,y in per_site),sum(y for x,y in per_site),sum(x>y for x,y in per_site),
        sum(x==y for x,y in per_site),sum(x<y for x,y in per_site))
print('predicted, prior year, wins, ties, losses',totals)
assert totals==(10412,9256,95,1,4) and per_site[0]==(122,106)
