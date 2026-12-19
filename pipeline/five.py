"""Read-only Power BI replay. No browser data or caller-provided DAX."""
from pathlib import Path
import json
from fabric_sync import check
from operations import ledger_input, verify_ledger

ROOT=Path(__file__).resolve().parents[1]


def expression():
    # Pre-injection quantity matches are fixed, public synthetic counts by month and SKU.
    control=json.loads((ROOT/'src/monthControl.json').read_text())
    counts=[(m,int(k),int(n)) for m,x in enumerate(control) for k,n in x.items()]
    check(len(control)==48 and sum(n for m,k,n in counts)==144 and
          all(0<=k<30000 and 0<n<=2000 for m,k,n in counts),'固定データを確認してください。')
    sample=','.join('{%d,%d,%d}' % x for x in counts)
    return (ROOT/'fabric/StockLens-five.dax').read_text().replace('/*HITS*/',sample)


def execute(query):
    verify_ledger(query,ledger_input())
    rows=query(expression())
    result=[]
    for row in rows:
        vals=[row.get('['+key+']') for key in 'q m a b c d e hits inspected held'.split()]
        check(all(type(x) is int for x in vals),'点検枠の計算が未完了です。')
        result.append(vals)
    check([r[:2] for r in result]==[[q,m] for q in range(6) for m in range(3,48)],
          '月ごとの配分に重複または欠落があります。')
    return result



if __name__ == '__main__':
    print(expression())
