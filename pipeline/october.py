"""Make the lab-only October holdout. Do not condition the sample on ranked products."""
from hashlib import sha256
from pathlib import Path
import argparse
import duckdb


def make(source, dest):
    specs = [
        ('detail', '415a9bc7cdae42797ec10b41347b6343c651334c48d9dee40a0d489037ab7c8d',
         'period', 'line_id', 50000),
        ('ledger', '7cfc3853062639122913c5878466c3ff4c6902dfe31e677146699202723bfce4',
         'pm', 'docID', 1201)]
    for name, digest, *_ in specs:
        if sha256((source/f'stocklens_{name}.parquet').read_bytes()).hexdigest() != digest:
            raise ValueError('Use only the original synthetic lab kit.')
    dest.mkdir(parents=True, exist_ok=False)
    with duckdb.connect() as db:
        for name, _, period, key, n in specs:
            out = str(dest/f'{name}.parquet')
            # May precedes the entire June–September window. Preserve all quantities.
            db.execute(f"""COPY (SELECT * REPLACE (
                ({key}+1000000)::INTEGER AS {key}, 61::INTEGER AS {period})
                FROM read_parquet(?) WHERE {period}=56 ORDER BY {key})
                TO ? (FORMAT PARQUET, COMPRESSION SNAPPY)""",
                [str(source/f'stocklens_{name}.parquet'), out])
            if db.execute(f"""SELECT count(*), count(distinct {key}), min({period}),
                    max({period}) FROM read_parquet(?)""", [out]).fetchone() != (n,n,61,61):
                raise ValueError('incomplete batch')
    (dest/'READY').write_text('synthetic month 61\n')


if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('--source',type=Path,default=Path('artifacts/lab-kit'))
    cli.add_argument('--out',type=Path,default=Path('artifacts/cycle/61'))
    args = cli.parse_args()
    make(args.source,args.out)
