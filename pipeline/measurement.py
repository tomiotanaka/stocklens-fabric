"""Time equivalent grouped reads. Never record a request, identity or URL."""
from pathlib import Path
from time import perf_counter
import duckdb

SQL = """
with sku_totals as (
  select period,branch,sku,count(*) as n,sum(amount) as net
  from postings group by all
), totals as (
  select period,branch,sum(n) as lines,countif(net<>0) as affected,
         sum(net) as net,sum(abs(net)) as gross
  from sku_totals group by all
)
select period*100+branch as id,lines,items,affected,net,gross
from totals join inventory using(period,branch) order by id
"""

def timed(fn,*args):
    start=perf_counter()
    result=fn(*args)
    return result,round((perf_counter()-start)*1000,2)

def compare(folder,stats):
    paths=[folder/(name+'.parquet') for name in ('postings','inventory')]
    if not all(p.is_file() for p in paths):
        return dict(state='absent')
    expected=[tuple(r[f'[{k}]'] for k in 'kliasg') for r in stats]
    times=[]
    with duckdb.connect() as db:
        db.execute('set threads=4')
        for path in paths:
            db.read_parquet(str(path)).create_view(path.stem)
        for _ in range(3):
            rows,elapsed=timed(lambda:db.execute(SQL).fetchall())
            if rows!=expected:
                return dict(state='different')
            times.append(elapsed)
    return dict(state='matched',localMs=times,version=duckdb.__version__)

def local_measurement(stats):
    try:
        return compare(Path(__file__).resolve().parents[1]/'datasets',stats)
    except (duckdb.Error,OSError):
        return dict(state='unavailable')
