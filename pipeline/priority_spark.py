"""Embedded after the priority and event validators in StockLens-Priority."""
# Read only the monthly Delta and the fictional event history.
folder='Files/stocklens_cycle/tasks'
source='sl_cycle_v1'
batches=[]
for item in spark.table(source).select('period','payload','digest').orderBy('period').collect():
    batches.append(valid_batch(len(batches),tuple(item),batches[-1][1] if batches else []))
check(1<=len(batches)<=60)
board=folder+'/board.json'
events=json.loads(notebookutils.fs.head(board,512001)) if notebookutils.fs.exists(board) else []
replay(batches,events)
key=fingerprint(batches,events)
print('INPUT',len(batches),'months',len(events),'events',key[:16])

# %% Compute the order in Spark SQL, then check every item against a separate Python sort.
spark.createDataFrame(list(evidence(batches,events)),
    'sku int, m int, doc int, cause int, remedy int, urgency int').createOrReplaceTempView('sl_priority_source')
ranked=spark.sql("""
WITH per_product AS (
 SELECT sku, COUNT(*) AS docs, MAX(urgency) AS urgency,
 SUM(IF(cause>0 AND remedy=0,1,0)) AS pending,
 SUM(IF(urgency=2,1,0)) AS repeated, SUM(IF(urgency=1,1,0)) AS waiting
 FROM sl_priority_source GROUP BY sku
), baseline AS (
 SELECT *, ROW_NUMBER() OVER(ORDER BY docs DESC,sku) AS natural_rank
 FROM per_product
), candidates AS (
 SELECT *, ROW_NUMBER() OVER(ORDER BY urgency DESC,pending DESC,repeated DESC,waiting DESC,natural_rank) AS position_in_queue
 FROM baseline
)
SELECT sku,docs,urgency,pending,repeated,waiting,natural_rank FROM candidates
ORDER BY IF(urgency>0 AND position_in_queue<=3,position_in_queue,3+natural_rank)
""").collect()
rows=[list(row) for row in ranked]
check(rows==reference(batches,events))
print('RANK',len(rows),'products',rows[:3])

# %% Idempotent, input-addressed publication. Never update the board or the source tables.
snapshot={'version':1,'key':key,'asOf':batches[-1][0],'rows':rows}
encoded=json.dumps(snapshot,separators=(',',':'))
dest=folder+'/rank-v1-'+key+'.json'
if not notebookutils.fs.exists(dest):
    notebookutils.fs.put(dest,encoded,False)
check(notebookutils.fs.head(dest,len(encoded)+1)==encoded)
print('PRIORITY VERIFIED',len(rows),'next',snapshot['asOf']+1,'sha',sha256(encoded.encode()).hexdigest()[:16])
