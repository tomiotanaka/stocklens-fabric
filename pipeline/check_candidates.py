"""Independent checks of the latest synthetic month against raw Parquet."""
from pathlib import Path
import duckdb
root=Path(__file__).resolve().parents[1]
db=duckdb.connect()
for table in ('postings','products'):
    db.read_parquet(str(root/'datasets'/f'{table}.parquet')).create_view(table)
db.execute("""
create temporary table balances as
select period,branch,sku,sum(qty) as units from postings
where period between 48 and 59 group by all having sum(qty)<>0
""")
db.execute(r"""
create temporary view aug as
select branch,sku,units,pack,product_name,
 regexp_replace(product_name,'[0-9]+([.][0-9]+)?(kg|g|ml|L)','') as kind
from balances join products using(sku) where period=59
""")
def count(sql):
    return db.execute('select count(*) from ('+sql+') q').fetchone()[0]
counts=[
 count("""select * from aug a join aug b on a.branch=b.branch and a.sku<b.sku
 and a.product_name<>b.product_name and a.kind=b.kind and a.units=-b.units"""),
 count("""select * from aug a join aug b on a.branch<b.branch and a.sku=b.sku and a.units=-b.units"""),
 count('select * from aug where abs(units)%pack=0'),
 count("""select branch,sku,units from balances group by all having max(period)=59 and count(*)>=3""")]
print('matched groups',counts)
if counts!=[6922,10312,2,858]:
    raise ValueError('check the demo data and matching rules')
