"""Read-only DAX execution for one bounded page of numeric, session-local groups."""
from pathlib import Path
import threading
import time
from fabric_sync import check

TEMPLATE=(Path(__file__).resolve().parents[1]/'fabric'/'StockLens-import.dax').read_text()
FIELDS=('k','seen','qty','delta','docs','amt','gross','priced','hit','remaining')
GATE=threading.Lock()
last_start=0.0

def prepare(rows):
    check(type(rows) is list and 0<len(rows)<=2000,'1回の照合は1〜2,000行です')
    groups={}
    for row in rows:
        check(type(row) is list and len(row)==6 and all(type(n) is int and abs(n)<=9007199254740991 for n in row),
              '整数6列のデータだけを受け付けます')
        k,sign,actual,posted,net,priced=row
        check(1<=k<=300000 and sign in (-1,0,1) and priced in (0,1),'照合キーや区分が不正です')
        seen,absolute=groups.get(k,(0,0))
        if sign:
            check(min(actual,posted)>=0 and not net and not priced,'伝票行が不正です')
            absolute+=abs(actual-posted)
        else:
            check(not seen and not posted and (priced or not net),'明細行が重複または不正です')
            seen=1
        check(absolute<=9007199254740991,'合計数量が大きすぎます')
        groups[k]=seen,absolute
    values='{'+','.join('{'+','.join(map(str,r))+'}' for r in rows)+'}'
    return sorted(groups),TEMPLATE.split('/*ROWS*/')[0]+values+TEMPLATE.split('/*END*/')[1]

def execute(rows,query):
    global last_start
    keys,dax=prepare(rows)
    with GATE:
        time.sleep(max(0,last_start+0.65-time.monotonic()))
        last_start=time.monotonic()
        raw=query(dax)
    result=[[row.get('['+k+']') for k in FIELDS] for row in raw]
    check([r[0] for r in result]==keys and all(type(x) is int for r in result for x in r),'Fabricの応答が欠けています')
    return result
