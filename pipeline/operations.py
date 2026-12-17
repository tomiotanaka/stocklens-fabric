"""Read-only Fabric operations on synthetic data. DAX expressions never accept browser input."""
import json, time, hashlib
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from fabric_sync import ROOT, check, SUMMARY
from cloud_audit import array

DOC_FIELDS=('docID','pm','kindID','srcID','dstID','prodID','doneQty','postedQty')

def verify_ledger(query,expected):
    columns=','.join(f'"v{i}",\'伝票\'[{c}]' for i,c in enumerate(DOC_FIELDS))
    rows=query(f"EVALUATE SELECTCOLUMNS('伝票',{columns}) ORDER BY [v0]")
    keys=[f'[v{i}]' for i in range(len(DOC_FIELDS))]
    check(len(rows)==len(expected) and all(
        [row.get(k) for k in keys]==ref for row,ref in zip(rows,expected)
    ),'モデル内の伝票が配布データと一致しません。伝票を再取り込みしてください')
    return len(rows)

def ledger_query(batch):
    lo,hi=batch[0][1],batch[-1][1]
    fields=','.join(f'"{c}",\'伝票\'[{c}]+0' for c in DOC_FIELDS)
    ledger=f"SELECTCOLUMNS(FILTER('伝票','伝票'[pm]>={lo} && '伝票'[pm]<={hi}),{fields})"
    return f"""EVALUATE
VAR Docs={ledger}
VAR Flows=UNION(
 SELECTCOLUMNS(Docs,"did",[docID],"destLeg",0,"joinKey",([pm]*100+[srcID])*30000+[prodID],
 "movement",([doneQty]-[postedQty])*IF([kindID] IN {{0,3}},-1,1)),
 SELECTCOLUMNS(FILTER(Docs,[kindID]=3),"did",[docID],"destLeg",1,"joinKey",([pm]*100+[dstID])*30000+[prodID],
 "movement",[doneQty]-[postedQty]))
VAR LegAmounts=GROUPBY(Flows,[joinKey],"expectedQty",SUMX(CURRENTGROUP(),[movement]))
VAR RawBalances=SUMMARIZECOLUMNS('明細'[period],'明細'[branch],'明細'[sku],
 FILTER(ALL('明細'[period]),'明細'[period]>={lo} && '明細'[period]<={hi}),"observedQty",SUM('明細'[qty]))
VAR Balances=SELECTCOLUMNS(RawBalances,"joinKey",('明細'[period]*100+'明細'[branch])*30000+'明細'[sku],"obs",[observedQty])
VAR Joined=NATURALLEFTOUTERJOIN(Flows,NATURALLEFTOUTERJOIN(LegAmounts,Balances))
VAR Pairs=GROUPBY(Joined,[did],
 "a",SUMX(CURRENTGROUP(),IF([destLeg]=0,[expectedQty],0)),
 "z",SUMX(CURRENTGROUP(),IF([destLeg]=1,[expectedQty],0)),
 "u",SUMX(CURRENTGROUP(),IF([destLeg]=0,[obs]+0,0)),
 "v",SUMX(CURRENTGROUP(),IF([destLeg]=1,[obs]+0,0)),
 "activeDoc",MAXX(CURRENTGROUP(),IF([movement]<>0,1,0)),
 "bothLegs",MINX(CURRENTGROUP(),IF([expectedQty]<>0 && [expectedQty]=[obs],1,0)))
RETURN SELECTCOLUMNS(Pairs,"id",[did],"e",[a],"o",[u],"f",[z],"p",[v],
 "state",IF([activeDoc]=0,0,1+[bothLegs]))
ORDER BY [id]"""

def national_query(m):
    # Preserve all ties at position 30 before counting distinct sites and months.
    return f"""EVALUATE
VAR F=FILTER(SUMMARIZECOLUMNS('明細'[period],'明細'[branch],'明細'[sku],'明細'[code],
 FILTER(ALL('明細'[period]),'明細'[period]>={m-11} && '明細'[period]<={m}),"nz",SUM('明細'[amount])),[nz]<>0)
VAR Counts=GROUPBY(F,'明細'[sku],'明細'[code],"freq",SUMX(CURRENTGROUP(),IF([nz]<>0,1,0)),"signedAmt",SUMX(CURRENTGROUP(),[nz]))
VAR Seeds=TOPN(30,Counts,[freq],DESC)
VAR Hits=NATURALINNERJOIN(F,Seeds)
VAR Finalists=ADDCOLUMNS(Seeds,
 "siteCount",VAR ProductID='明細'[sku] RETURN COUNTROWS(DISTINCT(SELECTCOLUMNS(FILTER(Hits,'明細'[sku]=ProductID),"officeID",'明細'[branch]))),
 "monthCount",VAR ProductID='明細'[sku] RETURN COUNTROWS(DISTINCT(SELECTCOLUMNS(FILTER(Hits,'明細'[sku]=ProductID),"monthID",'明細'[period]))))
VAR Winners=TOPN(30,Finalists,[freq],DESC,[siteCount],DESC,[monthCount],DESC,'明細'[code],ASC)
RETURN SELECTCOLUMNS(Winners,"i",'明細'[sku],"c",'明細'[code],"n",[freq],"b",[siteCount],"m",[monthCount],"s",[signedAmt])
ORDER BY [n] DESC,[b] DESC,[m] DESC,[c]"""

def ledger_input():
    source=(ROOT/'src/documents.json').read_bytes()
    rows=json.loads(source)
    check(len(rows)==72016 and hashlib.sha256(source).hexdigest()=='7cc7c1954f4807f033954e16d1df344b0ccb8b11e32059a24941db007d1e5f3c','伝票は配布用の架空データに限ります')
    return [[i+1,*row[:7]] for i,row in enumerate(rows)]

def snapshot_arrays(data):
    counts=np.array([row[1] for row in data['summary']])
    cu=np.cumsum(np.r_[0,counts])
    skus=array(data,'sku','<u2').astype(np.int64)
    qty=array(data,'qty','i1').astype(np.int64)
    groups=np.repeat(np.arange(len(counts)),counts)
    prices=np.array([p[2] for p in data['prods']],dtype=np.int64)
    return cu,skus,qty,groups,prices

def expected_top(m,data,arrays):
    cu,skus,qty,groups,prices=arrays
    span=slice(cu[(m-11)*100],cu[(m+1)*100])
    ids=skus[span]
    count=np.bincount(ids,minlength=len(prices))
    pool=np.flatnonzero(count>=np.partition(count,-30)[-30])
    use=np.isin(ids,pool)
    ids=ids[use]
    g=groups[span][use]
    def distinct(n,a):
        return np.bincount(np.unique(ids*n+a)//n,minlength=len(prices))
    sites=distinct(100,g%100)
    months=distinct(12,g//100%12)
    net=np.bincount(ids,weights=qty[span][use],minlength=len(prices)).astype(np.int64)*prices
    ranked=sorted(pool,key=lambda i:(-count[i],-sites[i],-months[i],data['prods'][i][0]))[:30]
    return [[int(i),data['prods'][i][0],int(count[i]),int(sites[i]),int(months[i]),int(net[i])] for i in ranked]

def expected_docs(rows,arrays):
    cu,sku,qty,groups,_=arrays
    keys=groups*30000+sku
    pending=defaultdict(int)
    legs=[]
    for doc,m,kind,b,to,i,actual,posted in rows:
        k=(m*100+b)*30000+i
        z=(m*100+to)*30000+i if kind==3 else -1
        q=(actual-posted)*(-1 if kind in (0,3) else 1)
        pending[k]+=q
        if z>=0:pending[z]-=q
        legs.append((doc,k,z,q))
    def get(key):
        if key<0:return 0
        j=keys.searchsorted(key)
        return int(qty[j]) if j<len(keys) and keys[j]==key else 0
    out=[]
    for doc,k,z,q in legs:
        a,u,v,w=pending[k],get(k),pending[z],get(z)
        ok=a!=0 and a==u and (z<0 or (v!=0 and v==w))
        out.append([doc,a,u,v,w,0 if not q else 2 if ok else 1])
    return out

def summary_query(query,data,arrays):
    rows=query(SUMMARY)
    cu,sku,qty,groups,prices=arrays
    gross=np.bincount(groups,weights=np.abs(qty)*prices[sku]).astype(np.int64)
    check(len(rows)==len(data['summary']),'月次集計が不足しています')
    for j,(it,affected,net) in enumerate(data['summary']):
        check([rows[j]['['+c+']'] for c in 'kliasg']==[j,500,it,affected,net,gross[j]],'集計が変わりました。先にFabricから更新してください')
    return [[r['[i]'],r['[a]'],r['[s]'],r['[g]']] for r in rows]

def document_values(result):
    return [[r['['+c+']'] for c in ('id','e','o','f','p','state')] for r in result]

def national_values(result):
    return [[r['['+c+']'] for c in 'icnbms'] for r in result]

def execute(query,progress,data):
    start=time.monotonic()
    arrays=snapshot_arrays(data)
    docs=ledger_input()
    progress('Fabric で全期間の月別集計を確認中')
    periods=summary_query(query,data,arrays)
    progress("Fabric で伝票72,016件・8列を確認中")
    verified=verify_ledger(query,docs)
    ex=expected_docs(docs,arrays)
    actual=[]
    for end in range(60,0,-3):
        progress(f'Fabric で伝票の照合中　{60-end+3} / 60か月')
        sub=[r for r in docs if end-3<=r[1]<end]
        result=document_values(query(ledger_query(sub)))
        check(result==ex[sub[0][0]-1:sub[-1][0]],'伝票と棚卸数量の検算で不一致があります')
        actual.extend(result)
    actual.sort()
    check(actual==ex,'伝票一覧に欠落があります')
    matched=sum(r[-1]==2 for r in actual)
    ledger_seconds=round(time.monotonic()-start,2)
    t=len(periods)//100
    def rank(m):
        result=national_values(query(national_query(m)))
        check(result==expected_top(m,data,arrays),'全社順位または金額が一致しません')
        return m,[[i,n,b,k,s] for i,c,n,b,k,s in result]
    progress('Fabric で全社TOP30を照合中')
    ranks={}
    with ThreadPoolExecutor(max_workers=2) as pool:
        for m,top in pool.map(rank,range(t-1,22,-1)):
            ranks[m]=top
            progress(f'Fabric で全社TOP30を照合中　{t-m} / {t-23}か月')
    check(periods==summary_query(query,data,arrays),'分析中に集計が変わりました')
    return dict(source='model',verifiedRows=verified,periods=periods,ledger=[r[1:] for r in actual],matches=matched,ranks=ranks,
                ledgerSeconds=ledger_seconds,seconds=round(time.monotonic()-start,2))
