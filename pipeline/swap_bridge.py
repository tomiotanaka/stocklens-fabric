"""Only bounded integer values can be substituted into the fixed read-only query."""
from pathlib import Path
from fabric_sync import check

TEMPLATE=(Path(__file__).resolve().parents[1]/'fabric'/'StockLens-swaps.dax').read_text()
FIELDS=('k','balanced','docHit','points')

def prepare(rows):
    check(type(rows) is list and 0<len(rows)<=500,'類似商品は1回500組までです')
    for i,row in enumerate(rows,1):
        check(type(row) is list and len(row)==17 and
              all(type(x) is int and abs(x)<=9007199254740991 for x in row),'整数17列が必要です')
        k,low,high,a,b,sold,title,*flags=row
        check(k==i and low<0<high and a>0 and b>0 and sold>=0 and
              title in (0,1,2) and all(x in (0,1) for x in flags),'類似商品入力の値が範囲外です')
    literal='{'+','.join('{'+','.join(map(str,r))+'}' for r in rows)+'}'
    return TEMPLATE.split('/*ROWS*/')[0]+literal+TEMPLATE.split('/*END*/')[1]

def execute(rows,query):
    raw=query(prepare(rows))
    result=[[row.get('['+k+']') for k in FIELDS] for row in raw]
    check(len(rows)==len(result) and all(r[0]==i and all(type(x) is int for x in r)
          for i,r in enumerate(result,1)),'Power BI の出力が不完全です')
    return result
