"""Stage raw demonstration records plus lookup columns. Never aggregate or filter for upload."""
from pathlib import Path
import duckdb, hashlib
root=Path(__file__).resolve().parents[1]
out=root/'artifacts'/'fabric-input'
out.mkdir(parents=True,exist_ok=True)
staged=out/'stocklens_detail.parquet'
c=duckdb.connect()
c.execute('set threads=4')
for name in ('inventory','offices','products','postings'):
    c.read_parquet(str(root/'datasets'/f'{name}.parquet')).create_view(name)
c.execute("""copy (
select p.line_id, p.period, p.branch, p.sku, p.qty, p.amount,
 i.items, o.office_name, g.code, g.product_name, g.price, g.pack
from postings p left join inventory i using(period,branch)
left join offices o using(branch) left join products g using(sku)
order by p.line_id
) to ? (format parquet, compression snappy, row_group_size 122880)""",[str(staged)])
c.read_parquet(str(staged)).create_view('staged')
assert c.execute("""select count(*),count(distinct line_id),min(line_id),max(line_id),
count(distinct period),count(distinct branch),count(distinct sku),count(items),count(office_name),count(code),count(product_name),count(pack),countif(price*qty=amount)
from staged""").fetchone()==(3000000,3000000,1,3000000,60,100,30000,*([3000000]*6))
assert c.execute("""select count(*) from postings a full outer join staged b using(line_id)
where (a.period,a.branch,a.sku,a.qty,a.amount) is distinct from (b.period,b.branch,b.sku,b.qty,b.amount)""").fetchone()==(0,)
print(staged.name,staged.stat().st_size,hashlib.sha256(staged.read_bytes()).hexdigest())
print(c.execute("""select count(*),sum(qty),sum(amount),sum(abs(amount)),sum(sku),sum(line_id),sum((line_id%1009)*amount),sum((line_id%7919)*sku) from staged""").fetchone())
