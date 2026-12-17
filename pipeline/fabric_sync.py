"""Read only the configured StockLens fixture via Power BI Execute Queries."""
from pathlib import Path
import base64, gzip, hashlib, json, time, os
from datetime import datetime, timezone
import requests,threading
import numpy as np
from measurement import timed, local_measurement

ROOT = Path(__file__).resolve().parents[1]
STORE = ROOT/'artifacts'/'dashboard'
SNAP = STORE/'snapshot.json'
SCOPE = ['https://analysis.windows.net/powerbi/api/Dataset.Read.All']

class SyncError(Exception):
    pass

def check(ok, reason="検証で不一致が見つかりました"):
    if not ok:
        raise SyncError(reason)

def query_client(config, token):
    url = f"https://api.powerbi.com/v1.0/myorg/groups/{config['workspace']}/datasets/{config['model']}/executeQueries"
    sessions = threading.local()
    def query(dax):
        if not hasattr(sessions,"http"):sessions.http=requests.Session()
        http=sessions.http
        for retry in range(3):
            r = http.post(url, headers={'Authorization':'Bearer '+token},
                          json={'queries':[{'query':dax}]},timeout=(12,120),allow_redirects=False)
            if r.status_code not in (429,502,503,504) or retry==2:
                break
            time.sleep(min(60,int(r.headers.get('Retry-After','5'))))
        if r.status_code!=200:
            raise SyncError(f'Power BI の読み取りに失敗しました（HTTP {r.status_code}）')
        payload = r.json()
        results = payload.get('results',[])
        check(len(results)==1 and not results[0].get('error') and not payload.get('error'),
              'Power BI でクエリを実行できませんでした')
        tables = results[0].get('tables',[])
        check(len(tables)==1 and not tables[0].get('error'),'Power BI の応答が途中で切れました')
        return tables[0]['rows']
    return query

SUMMARY="""EVALUATE
SELECTCOLUMNS(SUMMARIZECOLUMNS('明細'[period],'明細'[branch],
 "n",[元明細数],"ic",[在庫延べ品目],"ac",[差異品目数],"nt",[純差異額],"ag",[絶対差異額]),
 "k",'明細'[period]*100+'明細'[branch],"l",[n],"i",[ic],"a",[ac],"s",[nt],"g",[ag])
ORDER BY [k]"""
CATALOG="""EVALUATE SELECTCOLUMNS(SUMMARIZE('明細','明細'[sku],'明細'[code],'明細'[product_name],'明細'[price],'明細'[pack]),
 "id",'明細'[sku],"c",'明細'[code],"n",'明細'[product_name],"p",'明細'[price],"u",'明細'[pack]) ORDER BY [id]"""
OFFICES="""EVALUATE SELECTCOLUMNS(SUMMARIZE('明細','明細'[branch],'明細'[office_name]),
 "id",'明細'[branch],"n",'明細'[office_name]) ORDER BY [id]"""
def detail(start):
    return f"""EVALUATE
VAR T=SUMMARIZECOLUMNS('明細'[period],'明細'[branch],'明細'[sku],
 TREATAS({{{start}}},'明細'[period]),"units",SUM('明細'[qty]),"net",SUM('明細'[amount]))
RETURN SELECTCOLUMNS(FILTER(T,[net]<>0),
 "k",('明細'[period]*100+'明細'[branch])*30000+'明細'[sku],"q",[units])
ORDER BY [k]"""

def pack(a):
    return base64.b64encode(gzip.compress(a.tobytes(),compresslevel=3,mtime=0)).decode()

def encode(rows, expected, prices, start):
    check(len(rows)==sum(r['[a]'] for r in expected),'商品明細が不足しています')
    check(all(type(r['[q]']) is int and type(r['[k]']) is int for r in rows))
    keys=np.fromiter((r['[k]'] for r in rows),dtype=np.int64)
    units=np.fromiter((r['[q]'] for r in rows),dtype=np.int64)
    check(np.all(keys[1:]>keys[:-1]) and np.all((units!=0)&(units>=-127)&(units<=127)))
    groups,ids=divmod(keys,30000)
    groups-=start*100
    check(np.all((groups>=0)&(groups<len(expected))))
    net=prices[ids]*units
    for col,weights in [('[a]',None),('[s]',net),('[g]',np.abs(net))]:
        check(np.array_equal(np.bincount(groups,weights,minlength=len(expected)),[r[col] for r in expected]),
              '商品明細と営業所別集計が一致しません')
    return ids.astype('<u2'),units.astype('i1')

def month_digest(rows):
    # Independent DuckDB check uses the same canonical ASCII key,quantity records.
    return hashlib.sha256(''.join(f"{r['[k]']},{r['[q]']}\n" for r in rows).encode('ascii')).hexdigest()

def coverage(stats):
    periods,rest=divmod(len(stats),100)
    check(periods>=60 and not rest and [r['[k]'] for r in stats]==list(range(len(stats)))
          and all(r['[l]']==500 and 0<=r['[a]']<=min(r['[i]'],r['[l]']) and r['[i]']>0 for r in stats),
          '各月100拠点の明細を確認できません')
    return periods

def sync(query, progress, dest=SNAP):
    begin=time.perf_counter()
    progress('営業所・商品の確認中')
    sites=query(OFFICES)
    check([r['[id]'] for r in sites]==list(range(100)),'営業所マスターが異なります')
    catalog=query(CATALOG)
    check([r['[id]'] for r in catalog]==list(range(30000)),'商品マスターが異なります')
    prods=[[r['[c]'],r['[n]'],r['[p]'],r['[u]']] for r in catalog]
    check(all(isinstance(c,str) and isinstance(n,str) and type(p) is int and 0<p<10000000 and
              type(u) is int and u>0 for c,n,p,u in prods))
    prices=np.array([p[2] for p in prods],dtype=np.int64)
    progress('全営業所の明細を集計中')
    stats,first=timed(query,SUMMARY)
    periods=coverage(stats)
    if dest.exists():
        old=json.loads(dest.read_text())
        check(len(stats)>=len(old['summary']),'以前に取得した期間が欠けています')
        check(old['offices']==[r['[n]'] for r in sites] and
              [p[0] for p in old['prods']]==[p[0] for p in prods],
              '対策記録と紐づく営業所または商品コードが変更されています')
    progress('Fabricの集計を再計測中')
    again,second=timed(query,SUMMARY)
    check(again==stats,'計測中に集計結果が変わりました')
    ids=[];qty=[];batches=[];monthly=[]
    for start in range(periods):
        progress(f'商品別の照合中　{start} / {periods}か月')
        rows,elapsed=timed(query,detail(start))
        batches.append([len(rows),elapsed])
        check(len(rows)<=50000,'1か月分の想定明細数を超えました')
        x,y=encode(rows,stats[start*100:(start+1)*100],prices,start)
        monthly.append(month_digest(rows))
        ids.append(x);qty.append(y)
    progress('最終確認中')
    final,third=timed(query,SUMMARY)
    check(final==stats and query(CATALOG)==catalog and query(OFFICES)==sites,
          '取得中にデータが変更されました。もう一度お試しください')
    read_ms=round((time.perf_counter()-begin)*1000,2)
    progress('手元の元明細と比較中')
    measurement=dict(fabricMs=[first,second,third],batches=batches,readMs=read_ms,batchMonths=1,monthlySha256=monthly,
                     **local_measurement(stats))
    data=dict(offices=[r['[n]'] for r in sites],prods=prods,summary=[[r['[i]'],r['[a]'],r['[s]']] for r in stats],
              sku=pack(np.concatenate(ids)),qty=pack(np.concatenate(qty)),
              fabric={'measurement':measurement,'at':datetime.now(timezone.utc).isoformat(timespec='seconds'),'lines':sum(r['[l]'] for r in stats),
                      'groups':len(stats),'balances':sum(r['[a]'] for r in stats)})
    if dest.exists() and old.get('fabric',{}).get('audit') and all(
            old[k]==data[k] for k in ('summary','prods','offices','sku','qty')):
        data['fabric']['audit']=old['fabric']['audit']
    tmp=dest.with_suffix('.tmp')
    tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
    os.replace(tmp,dest)
    return data['fabric']
