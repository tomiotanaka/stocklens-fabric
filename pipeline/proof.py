"""Fixed, synthetic Power BI replay. No caller data, DAX or model writes."""
from pathlib import Path
from fabric_sync import check

def cases():
    seed = 20261218
    def random():
        nonlocal seed
        seed = (seed * 1664525 + 1013904223) % (2**32)
        return seed / (2**32)
    def qty():
        return 1 + int(random()*12)
    def noise():
        return (-1 if random() < .5 else 1) if random() < .1 else 0
    for i in range(1,1001):
        truth = random() < .2
        n = qty()
        split = n > 1 and random() < .15
        left, right = (-n, n) if truth else (-qty(), qty())
        yield (i,int(truth),left+noise(),None if random() < .05 else right+noise(),
               1 if split else n,n-1 if split else 0)

def expression():
    table = ','.join('{'+','.join('BLANK()' if v is None else str(v) for v in r)+'}' for r in cases())
    template = Path(__file__).resolve().parents[1]/'fabric/StockLens-proof.dax'
    return template.read_text().replace('/*CASES*/',table)

def execute(query):
    rows = query(expression())
    check(len(rows)==1000,'検算対象が1,000組そろいません。')
    result = []
    for i,r in enumerate(rows,1):
        vals = [r.get('['+k+']') for k in ('idx','truth','srcOK','pairOK','soloOK','withMissing')]
        check(all(type(x) is int for x in vals) and vals[0]==i and set(vals[1:]) <= {0,1},
              '試験番号または判定が不正です。')
        result.append(vals)
    return result
