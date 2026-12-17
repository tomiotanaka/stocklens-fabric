"""Independent SQL ranks from the raw 15M postings, Python walk-forward re-selection.
Only publish the replay if every site's scores, selections and next 30 SKUs agree.
"""
import json
import duckdb
from variants import BASE,ROOT,OUT,SEEDS,source,REP

METHODS=['long','weighted','base','season','trend']
def pick(rows):
    assert len(rows)==12
    scores=[sum(col)+sum(col[9:]) for col in zip(*rows)]
    return METHODS[scores.index(max(scores))] if max(scores)-scores[0]>=4 else 'long'

def ranks(db,t):
    # Encode a lexicographic order: score, trailing year, then product code ascending.
    # For the annual baseline every product appears in a single site, once per month.
    return db.execute(f"""
        with features as (
          select branch,sku,count(*) as h,countif(period>={t}-12) as y,
                 countif(period>={t}-3) as recent,countif(period>={t}-6) as halfyear,
                 countif({t}-period>=11 and ({t}-period)%12 in (11,0,1)) as seasonal
          from f where period<{t} group by all
        ), graded as (
          select branch,sku,h,y,recent,seasonal,halfyear,y*30001-code_order as tie
          from features join codes using(sku)
        )
        select branch,
          arg_max(sku,h*500000+tie,30),
          arg_max(sku,(h+recent)*500000+tie,30),
          arg_max(sku,tie,30),
          arg_max(sku,seasonal*500000+tie,30),
          arg_max(sku,(halfyear+2*recent)*500000+tie,30)
        from graded group by branch order by branch
    """).fetchall()

def main():
    db=duckdb.connect()
    db.execute('set threads=4')
    db.read_parquet(str(BASE/'datasets/products.parquet')).create_view('products')
    db.execute('create temp table codes as select sku,row_number() over(order by code) as code_order from products')
    cases=json.loads((OUT/'pending.json').read_text())
    assert [case['key'] for case in cases]==list(SEEDS)
    for case in cases:
        key=case['key']
        db.read_parquet(str(source(key))).create_view('raw',replace=True)
        assert db.execute('select count(*) from raw').fetchone()[0]==case['lines']==3000000
        db.execute("""create or replace temp table f as
             select branch,period,sku,abs(sum(amount)) as gross from raw
             group by all having sum(amount)<>0""")
        assert db.execute('select count(*),sum(gross) from f').fetchone()==(case['balances'],case['gross'])
        assert len(case['sites'])==100
        histories=[[] for _ in range(100)]
        for t in range(36,61):
            lists=ranks(db,t)
            assert len(lists)==100
            if t<60:
                actual=dict(db.execute(f'select branch,list(sku) from f where period={t} group by branch').fetchall())
            for b,*candidates in lists:
                site=case['sites'][b]
                if t==60:
                    assert site['next']==pick(histories[b][-12:])
                    assert candidates[METHODS.index(site['next'])]==site['list'],(key,b,'next')
                    continue
                if t>=48:
                    assert pick(histories[b][-12:])==site['months'][t-48],(key,t,b,'choice')
                if t==48:
                    old=[sum(col) for col in zip(*histories[b])][:3]
                    assert METHODS[old.index(max(old))]==site['fixed']
                observed=set(actual[b])
                scores=[len(observed.intersection(ids)) for ids in candidates]
                assert scores==site['scores'][t-36],(key,t,b,scores,site['scores'][t-36])
                histories[b].append(scores)
        print('PASS',key,'3M lines; 12,000 method-month scores, 1,200 walk-forward choices, 3,000 ranked SKUs',flush=True)
    tmp=OUT/'verified.tmp'
    tmp.write_text(json.dumps(cases,separators=(',',':'))+'\n')
    tmp.replace(OUT/'verified.json' if REP else ROOT/'src/variants.json')
if __name__=='__main__':main()
