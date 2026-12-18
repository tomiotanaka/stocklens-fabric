"""Make an offline September test drop from the approved August synthetic lab kit."""
from pathlib import Path
import argparse
from hashlib import sha256
import duckdb

def make(src,dest):
    detail=src/'stocklens_detail.parquet'
    ledger=src/'stocklens_ledger.parquet'
    for path,expected in [(detail,'415a9bc7cdae42797ec10b41347b6343c651334c48d9dee40a0d489037ab7c8d'),
                          (ledger,'7cfc3853062639122913c5878466c3ff4c6902dfe31e677146699202723bfce4')]:
        if sha256(path.read_bytes()).hexdigest()!=expected:
            raise ValueError('Use the original synthetic --lab kit only.')
    dest.mkdir(parents=True,exist_ok=False)
    with duckdb.connect() as db:
        db.execute("""COPY (SELECT * REPLACE (
          (line_id+50000)::INTEGER AS line_id,60::INTEGER AS period,
          CASE WHEN sku=1 AND branch in (0,1) THEN 0 ELSE qty END AS qty,
          CASE WHEN sku=1 AND branch in (0,1) THEN 0 ELSE amount END AS amount)
          FROM read_parquet(?) WHERE period=59 ORDER BY line_id) TO ? (FORMAT PARQUET, COMPRESSION SNAPPY)""",
          [str(detail),str(dest/'detail.parquet')])
        db.execute("""COPY (SELECT * REPLACE (
          (docID+1205)::INTEGER AS docID,60::INTEGER AS pm,
          CASE WHEN docID=72012 THEN doneQty ELSE postedQty END AS postedQty)
          FROM read_parquet(?) WHERE pm=59 ORDER BY docID) TO ? (FORMAT PARQUET, COMPRESSION SNAPPY)""",
          [str(ledger),str(dest/'ledger.parquet')])
        for name,key,n in [('detail','period',50000),('ledger','pm',1205)]:
            row=db.execute(f'select count(*), min({key}),max({key}) from read_parquet(?)',[str(dest/(name+'.parquet'))]).fetchone()
            if row!=(n,60,60):raise ValueError('unexpected rows')
    (dest/'READY').write_text('synthetic month 60\n')
    print('September fixture verified: 50000 lines, 1205 documents. Upload READY last.')

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--source',type=Path,default=Path('artifacts/lab-kit'))
    cli.add_argument('--out',type=Path,default=Path('artifacts/cycle/60'))
    args=cli.parse_args()
    make(args.source,args.out)
