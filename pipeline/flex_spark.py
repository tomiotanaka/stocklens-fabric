"""Portable SQL and numeric input contract for the monthly import notebook."""
import hashlib
import json
import re

FIELDS = 'period,doc,item,matched,followup,weight,position'

def unpack(raw, key):
    if not re.fullmatch('[0-9a-f]{64}',key) or not 0<len(raw)<=4000000 or hashlib.sha256(raw.encode()).hexdigest()!=key:
        raise ValueError('Input size or fingerprint mismatch')
    version,inventory,docs=json.loads(raw)
    if type(version)!=int or version!=1:
        raise ValueError('Unknown version')
    for rows,width in [(inventory,4),(docs,7)]:
        if not isinstance(rows,list) or not 1<=len(rows)<=100000:
            raise ValueError('Missing or oversized input')
        for row in rows:
            if not isinstance(row,list) or len(row)!=width or not all(type(x)==int and abs(x)<2**53 for x in row):
                raise ValueError('Invalid numeric row')
    months={m for m,*_ in inventory}
    if min(months)!=0 or max(months)>=60 or any(a<1 or k<1 for m,a,k,q in inventory):
        raise ValueError('Invalid month or identifier')
    if len({(m,a,k) for m,a,k,q in inventory})!=len(inventory):
        raise ValueError('Duplicate balance')
    totals={}
    for i,(m,d,k,a,b,q,state) in enumerate(docs,1):
        if not (m in months and d==i and k>0 and a>0 and b>=0 and a!=b and q and 0<=state<=4):
            raise ValueError('Invalid document')
        for site in (a,b):
            if site:
                idx=(m,site,k)
                totals[idx]=totals.get(idx,0)+abs(q)
                if totals[idx]>=2**53:
                    raise ValueError('Unsafe quantity')
    return inventory,docs

QUERY="""
WITH legs AS (
 SELECT period,doc,item,src AS site,gap AS qty FROM flex_docs
 UNION ALL SELECT period,doc,item,dst AS site,-gap AS qty FROM flex_docs WHERE dst>0
), sums AS (
 SELECT *, SUM(qty) OVER(PARTITION BY period,site,item) AS net FROM legs
), audit AS (
 SELECT t.period,t.doc,t.item,
 MIN(CASE WHEN b.qty IS NULL THEN -1 WHEN t.net<>0 AND b.qty=t.net THEN 1 ELSE 0 END) AS matched,
 CASE WHEN COUNT(n.qty)<COUNT(*) THEN -1 ELSE MAX(CASE WHEN n.qty<>0 THEN 1 ELSE 0 END) END AS after_month
 FROM sums t LEFT JOIN flex_inv b ON b.period=t.period AND b.site=t.site AND b.item=t.item
 LEFT JOIN flex_inv n ON n.period=t.period+1 AND n.site=t.site AND n.item=t.item
 GROUP BY t.period,t.doc,t.item
), weighed AS (
 SELECT a.period,a.doc,a.item,a.matched,CASE WHEN a.period=z.last_m THEN -2 ELSE a.after_month END AS followup,
 CASE WHEN d.flag=2 THEN 3 WHEN d.flag=1 THEN 2 WHEN d.flag=3 AND a.after_month=1 THEN 1 ELSE 0 END AS weight,
 a.period>z.last_m-3 AS recent
 FROM audit a JOIN flex_docs d ON d.doc=a.doc CROSS JOIN (SELECT MAX(period) AS last_m FROM flex_inv) z
), ranks AS (
 SELECT item, ROW_NUMBER() OVER(ORDER BY MAX(weight) DESC,COUNT(*) DESC,item) AS pos
 FROM weighed WHERE recent GROUP BY item
)
SELECT w.period,w.doc,w.item,w.matched,w.followup,w.weight,CASE WHEN w.recent THEN r.pos ELSE 0 END AS position
FROM weighed w LEFT JOIN ranks r ON r.item=w.item
"""

def run_monthly(spark,fs):
    folder='Files/stocklens_flex/incoming'
    jobs=sorted(x.name for x in fs.ls(folder) if re.fullmatch('[0-9a-f]{64}[.]json',x.name))
    if not jobs:
        raise ValueError('Place the numeric JSON export in '+folder)
    for name in jobs:
        key=name[:-5]
        inv,docs=unpack(fs.head(folder+'/'+name,4000001),key)
        spark.createDataFrame(inv,'period long,site long,item long,qty long').createOrReplaceTempView('flex_inv')
        spark.createDataFrame(docs,'period long,doc long,item long,src long,dst long,gap long,flag long').createOrReplaceTempView('flex_docs')
        table='sl_flex_'+key
        if not spark.catalog.tableExists(table):
            spark.sql(QUERY).coalesce(1).write.format('delta').mode('errorifexists').saveAsTable(table)
        result=spark.table(table).select(*FIELDS.split(','))
        if result.count()!=len(docs):
            raise ValueError('Unexpected count. Do not overwrite the existing output.')
        print('FLEX READY',key[:12],len(inv),len(docs))
