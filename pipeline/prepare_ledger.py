"""Optional synthetic-only import table and DAX verification examples. No network access."""
from pathlib import Path
import duckdb, json, hashlib
from operations import ledger_input,ledger_query,national_query,ROOT
out=ROOT/'artifacts'/'fabric-input'
out.mkdir(parents=True,exist_ok=True)
f=out/'stocklens_ledger.parquet'
rows=ledger_input()
db=duckdb.connect()
db.execute('''CREATE TABLE docs AS SELECT d[1] docID,d[2] pm,d[3] kindID,d[4] srcID,d[5] dstID,d[6] prodID,
 d[7] doneQty,d[8] postedQty FROM UNNEST(?::INTEGER[][]) t(d)''',[rows])
db.execute("COPY (SELECT * FROM docs ORDER BY docID) TO ? (FORMAT PARQUET, COMPRESSION SNAPPY)",[str(f)])
if db.execute('select * from read_parquet(?) order by docID',[str(f)]).fetchall()!=list(map(tuple,rows)):
    raise ValueError('Parquet readback failed')
for label,sql in [('ledger-import',ledger_query(rows)),('ledger-august',ledger_query([r for r in rows if r[1]==59])),('top-august',national_query(59))]:
    (out/(label+'.dax')).write_text(sql+'\n')
print('Verified ledger',len(rows),f.stat().st_size,hashlib.sha256(f.read_bytes()).hexdigest())
