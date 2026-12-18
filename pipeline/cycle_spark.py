"""StockLens monthly lab. Run on a private Fabric notebook with a default Lakehouse."""
import hashlib
import json
from pyspark.sql import functions as F

TABLE = 'sl_cycle_v1'
# Optional paired synthetic drops use the same schemas as the two lab files.
detail = spark.read.parquet('Files/stocklens_detail.parquet')
docs = spark.read.parquet('Files/stocklens_ledger.parquet')
incoming = 'Files/stocklens_cycle/incoming'
if notebookutils.fs.exists(incoming):
    for folder in sorted(notebookutils.fs.ls(incoming),key=lambda f:f.name):
        if not folder.isDir or not folder.name.isdigit():
            continue
        key = int(folder.name)
        assert 60 <= key < 117 and str(key) == folder.name
        base = incoming + '/' + str(key)
        if not notebookutils.fs.exists(base + '/READY'):
            continue
        d = spark.read.parquet(base + '/detail.parquet')
        l = spark.read.parquet(base + '/ledger.parquet')
        assert d.where(f'period is null or period <> {key}').count()==0
        assert l.where(f'pm is null or pm <> {key}').count()==0
        detail = detail.unionByName(d)
        docs = docs.unionByName(l)

# %% Build one atomic record per month after validating the synthetic contract.
detail = detail.where('period>=57')
docs = docs.where('pm>=57')
assert not detail.filter('branch IS NULL OR branch NOT BETWEEN 0 AND 99 OR qty IS NULL OR sku IS NULL OR sku NOT BETWEEN 0 AND 29999 OR amount IS NULL OR price IS NULL OR amount<>qty*price').take(1)
assert not docs.filter('docID IS NULL OR docID<=0 OR srcID IS NULL OR srcID NOT BETWEEN 0 AND 99 OR prodID IS NULL OR prodID NOT BETWEEN 0 AND 29999 OR kindID IS NULL OR kindID NOT BETWEEN 0 AND 3 OR dstID IS NULL OR (kindID=3 AND (dstID=srcID OR dstID NOT BETWEEN 0 AND 99)) OR (kindID<>3 AND dstID<>-1) OR doneQty IS NULL OR postedQty IS NULL').take(1)
coverage = detail.groupBy('period','branch').count()
assert not coverage.where('count<>500').take(1)
counts = {r.period:r['count'] for r in coverage.groupBy('period').count().collect()}
months = sorted(counts)
assert months==list(range(57,57+len(months))) and all(n==100 for n in counts.values())
assert detail.select('period','line_id').distinct().count()==50000*len(months)
assert docs.count()==docs.select('docID').distinct().count()
assert set(months)=={r.pm for r in docs.select('pm').distinct().collect()}
detail.createOrReplaceTempView('cycle_detail')
docs.createOrReplaceTempView('cycle_docs')
# All unbooked legs are summed before deciding if a candidate agrees.
rows = spark.sql("""
WITH b AS (SELECT period,branch,sku,sum(qty) AS actual FROM cycle_detail GROUP BY period,branch,sku),
d AS (SELECT * FROM cycle_docs WHERE doneQty<>postedQty),
legs AS (
 SELECT pm,srcID branch,prodID sku,if(kindID IN (0,3),-1,1)*(doneQty-postedQty) movement FROM d
 UNION ALL
 SELECT pm,dstID,prodID,doneQty-postedQty FROM d WHERE kindID=3),
e AS (SELECT pm,branch,sku,sum(movement) expected FROM legs GROUP BY pm,branch,sku),
sides AS (
 SELECT e.pm,e.branch,e.sku,e.expected,coalesce(b.actual,0) seen,coalesce(n.actual,0) next_seen
 FROM e LEFT JOIN b ON b.period=e.pm AND b.branch=e.branch AND b.sku=e.sku
 LEFT JOIN b n ON n.period=e.pm+1 AND n.branch=e.branch AND n.sku=e.sku)
SELECT d.pm,d.docID,d.kindID,d.srcID,d.dstID,d.prodID,a.expected,a.seen,
 coalesce(z.expected,0),coalesce(z.seen,0),a.next_seen,coalesce(z.next_seen,0)
FROM d JOIN sides a ON a.pm=d.pm AND a.branch=d.srcID AND a.sku=d.prodID
LEFT JOIN sides z ON d.kindID=3 AND z.pm=d.pm AND z.branch=d.dstID AND z.sku=d.prodID
ORDER BY d.pm,d.docID
""").collect()
batches = {}
for m in months:
    items = [list(r[1:10]) for r in rows if r[0]==m]
    follow = [[r[1],r[10],r[11]] for r in rows if r[0]==m-1]
    assert 0<len(items)<=2000
    body = json.dumps([m,items,follow],separators=(',',':'))
    batches[m] = (m,body,hashlib.sha256(body.encode()).hexdigest())
    print('BATCH',m,len(items),len(follow),batches[m][2][:16])

# %% A single writer. Identical reruns do nothing. Refuse changed history.
def existing():
    if not spark.catalog.tableExists(TABLE):
        return []
    return [tuple(r) for r in spark.table(TABLE).select('period','payload','digest').orderBy('period').collect()]

old = existing()
wanted = list(batches.values())
assert old == wanted[:len(old)], 'Published history differs'
for batch in wanted[len(old):]:
    frame = spark.createDataFrame([batch], 'period int, payload string, digest string')
    frame.coalesce(1).write.format('delta').mode('append' if old else 'errorifexists').saveAsTable(TABLE)
    old.append(batch)
assert existing()==wanted
print('CYCLE VERIFIED',len(wanted),'months',len(rows),'unposted records')
