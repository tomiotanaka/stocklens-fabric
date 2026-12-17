"""Recompute checks from independent inputs against Fabric DAX output of 2026-12-16."""
from pathlib import Path
import duckdb

root = Path(__file__).resolve().parents[1]
db = duckdb.connect()
for name in ("postings", "inventory"):
    db.read_parquet(str(root / "datasets" / f"{name}.parquet")).create_view(name)

def match(label, actual, expected):
    if actual != expected:
        raise ValueError(f"{label}: local {actual}, Fabric {expected}")
    print("PASS", label, actual)

raw = db.execute("""
    select count(*),count(distinct line_id),sum(qty),sum(amount),sum(abs(amount)),
           sum(sku),sum(line_id),sum((line_id%1009)*amount),sum((line_id%7919)*sku)
    from postings
""").fetchone()
match("raw", raw, (3000000,3000000,-29181,-34133170,5550012870,43884693775,
                   4500001500000,-16450278260,173710404737968))

# Inventory comes from its own source. Round in integer hundredths of a percent.
db.execute("""
create temp table results as
with by_sku as (
    select period,branch,sku,count(*) as n,sum(amount) as net
    from postings group by period,branch,sku
), totals as (
    select period,branch,sum(n) as lines,countif(net<>0) as affected,
           sum(net) as net,sum(abs(net)) as gross
    from by_sku group by period,branch
)
select period,branch,lines,items,affected,net,gross,
       (affected*20000+items)//(2*items) as rate
from inventory join totals using(period,branch)
""")
rows = db.sql("select * from results order by period,branch").fetchall()
if [(r[0],r[1]) for r in rows] != [(p,b) for p in range(60) for b in range(100)]:
    raise ValueError("missing or repeated month/office")
match("groups, min, max", (len(rows),min(r[2] for r in rows),max(r[2] for r in rows)),(6000,500,500))
observed = {
    "Lines": (3000000,98311781000,98027068000),
    "Items": (34874400,1142758026082,1139770401647),
    "Affected": (2800460,91571169736,91518795562),
    "Net": (-34133170,-1037139202430,-1154100672070),
    "Gross": (5181651070,169475563576510,169290690603490),
    "Rate": (4837288,158127274031,158060773190)
}
for index, (label, check) in enumerate(observed.items(), 2):
    col = [r[index] for r in rows]
    weighted = [sum((1 + (i*k)%m)*v for i,v in enumerate(col,1))
                for k,m in [(7919,65521),(1009,65519)]]
    match(label, (sum(col),*weighted), check)

def rolling(records):
    a=b=0
    for row in records:
        for v in row:
            a=(a*1009+v)%1000000007
            b=(b*7919+v)%1000000009
    return a,b

monthly = db.sql("""select sum(items),sum(affected),sum(net),sum(gross)
                    from results group by period order by period""").fetchall()
match("60 months", rolling(monthly), (715077763,345850451))
match("latest month",monthly[-1],(581240,48606,-82230,89648670))
match("100 offices",rolling([r[3:7] for r in rows if r[0]==59]),(674241063,213605864))
match("Fukuoka",rows[-100],(59,0,500,3500,454,-1250,903030,1297))
