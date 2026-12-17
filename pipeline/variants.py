"""Local stress test. Keep the original 3M rows, generate four independent fixtures."""
from pathlib import Path
import json,os
import duckdb
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
REP=int(os.environ.get('STOCKLENS_REP','0'))
if REP not in (0,1,2):raise ValueError('replicate')
BASE=ROOT/'artifacts'/f'rep{REP}' if REP else ROOT
OUT=BASE/'artifacts'/'variants'
N=3_000_000
SEEDS=dict(original=260815,random=261201,season=261202,rotation=261203,action=261204)

SEEDS={k:s+REP*1000 for k,s in SEEDS.items()}

def source(key):
    return BASE/'datasets'/'postings.parquet' if key=='original' else OUT/(key+'.parquet')

def generate(db,key,seed,items,counts,prices):
    rng=np.random.default_rng(seed)
    sku=np.empty((6000,500),dtype=np.int32)
    qty=rng.choice([-3,-2,-1,1,2,3],size=sku.shape).astype('i4')
    for b in range(100):
        # One shuffled catalogue per branch. The first entries encode risk only in the generator.
        catalog=rng.permutation(30000)
        for t in range(60):
            j=t*100+b
            size=int(items[j])
            n=int(counts[j])
            pool=catalog[:size]
            hot=np.empty(0,dtype=int)
            if key=='season':
                # Four quarterly risk cohorts. No special product codes shared across offices.
                start=((t+1+b%3)//3%4)*40
                hot=catalog[start:start+40][rng.random(40)<.65]
                pool=catalog[160:size]
            elif key=='rotation':
                # Replace the oldest fifth of the local assortment every half year.
                start=(t//6)*(size//5)
                active=catalog[start:start+size]
                hot=active[:40][rng.random(40)<.55]
                pool=active[40:]
            elif key=='action':
                # Only the targeted products change after staggered intervention.
                treated=t>=42+b%13
                probs=np.full(40,.58)
                if treated:probs[:30]=.025
                hot=catalog[:40][rng.random(40)<probs]
                pool=catalog[40:size]
            pairs=(500-n)//2
            assert n+2*pairs==500
            sku[j,:len(hot)]=hot
            sku[j,len(hot):n+pairs]=rng.choice(pool,n+pairs-len(hot),replace=False)
            sku[j,n+pairs:]=sku[j,n:n+pairs]
            qty[j,n+pairs:]=-qty[j,n:n+pairs]
    lines=np.arange(N,dtype='i4')
    arrays=dict(line_id=lines+1,period=lines//50000,branch=lines//500%100,
                sku=sku.ravel(),qty=qty.ravel(),amount=prices[sku.ravel()]*qty.ravel())
    for name,data in arrays.items():db.register('v_'+name,data)
    sql='select '+','.join('v_'+k+'.column0 as '+k for k in arrays)
    sql+=' from '+' positional join '.join('v_'+k for k in arrays)
    db.sql(sql).write_parquet(str(source(key)),compression='zstd')
    for name in arrays:db.unregister('v_'+name)

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    db=duckdb.connect()
    db.execute('set threads=4')
    for k in ['products','inventory']:
        db.read_parquet(str(BASE/'datasets'/(k+'.parquet'))).create_view(k)
    prices=db.execute('select price from products order by sku').fetchnumpy()['price']
    items=db.execute('select items from inventory order by period,branch').fetchnumpy()['items']
    metadata=[]
    for key,seed in SEEDS.items():
        if key!='original':generate(db,key,seed,items,counts,prices)
        db.read_parquet(str(source(key))).create_view('postings',replace=True)
        size,ids,invalid=db.execute("""select count(*),count(distinct line_id),
            countif(price is null or amount<>qty*price or period not between 0 and 59
            or branch not between 0 and 99) from postings left join products using(sku)""").fetchone()
        assert (size,ids,invalid)==(N,N,0)
        db.execute("""create or replace temp table balances as
          select period,branch,sku,sum(qty) as q,sum(amount) as net,count(*) as n
          from postings group by all""")
        groups=db.execute("""select period*100+branch as id,sum(n)::int as lines,
          countif(net<>0)::int as hits,sum(abs(net))::bigint as gross
          from balances group by all order by id""").fetchnumpy()
        assert np.array_equal(groups['id'],np.arange(6000)) and np.all(groups['lines']==500)
        if key=='original':counts=groups['hits']
        assert np.array_equal(counts,groups['hits'])
        flat=db.execute('select sku::int as i,q::int as q from balances where net<>0 order by period,branch,sku').fetchnumpy()
        assert np.max(np.abs(flat['q']))<=127
        # Interchange with the very same JS ranker as the interactive dashboard.
        for name,arr,kind in [('ids',flat['i'],'<u2'),('qty',flat['q'],'i1'),('counts',counts,'<u2')]:
            arr.astype(kind).tofile(OUT/(key+'.'+name))
        metadata.append(dict(key=key,seed=seed,lines=size,balances=int(sum(counts.tolist())),gross=int(groups['gross'].sum())))
        print('PASS',metadata[-1],flush=True)
    assert sum(x['lines'] for x in metadata)==15_000_000
    (OUT/'meta.json').write_text(json.dumps(metadata))
if __name__=='__main__':main()
