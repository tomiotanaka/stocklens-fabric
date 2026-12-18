# %% Inputs
import hashlib
import json
from statistics import median
from pyspark.sql import functions as F

def verify(label, rows, count, expected):
    raw = json.dumps(rows, separators=(',', ':')).encode()
    actual = hashlib.sha256(raw).hexdigest()
    if len(rows) != count or actual != expected:
        raise ValueError(f'{label} mismatch: {len(rows)} {actual}')
    print(f'PASS {label} {len(rows)} {actual[:16]}')

inputs = 'Files/'
detail = spark.read.parquet(inputs + 'stocklens_detail.parquet')
ledger = spark.read.parquet(inputs + 'stocklens_ledger.parquet')
cases = spark.read.json(inputs + 'cases.jsonl')
identity = detail.selectExpr('count(*)', 'count(distinct line_id)', 'count(distinct period)',
    'count(distinct branch)', 'count(distinct sku)', 'sum(qty)', 'sum(amount)',
    'sum((line_id % 1009) * cast(amount as bigint))', 'sum((line_id % 7919) * cast(sku as bigint))').first()
assert tuple(identity) == (3000000,3000000,60,100,30000,-29181,-34133170,-16450278260,173710404737968)
assert ledger.count() == ledger.select('docID').distinct().count() == 72016
assert cases.count() == cases.select('seed','trial').distinct().count() == 600
print('PASS INPUT 3000000 postings / 72016 documents / 600 independent paired scenarios')

# %% Monthly balances and 12-month national ranking
balance = (detail.groupBy('period','branch','sku').agg(F.sum('qty').alias('units'),
    F.sum('amount').alias('net'), F.max('items').alias('items'), F.max('code').alias('code'))
    .where('units <> 0').cache())
assert balance.count() == 2800460
monthly = balance.groupBy('period','branch').agg(F.max('items').alias('items'),
    F.count('*').alias('affected'), F.sum('net').alias('net'), F.sum(F.abs('net')).alias('gross'))
ranking = (balance.where('period between 48 and 59').groupBy('sku','code')
    .agg(F.count('*').alias('occurrences'), F.countDistinct('branch').alias('sites'),
         F.countDistinct('period').alias('months'), F.sum('net').alias('net'))
    .orderBy(F.desc('occurrences'),F.desc('sites'),F.desc('months'),'code').limit(30))
def check_monthly(frame):
    verify('MONTHLY', frame.orderBy('period','branch').collect(), 6000,
        '19fafad8e7b97c8c53aaa72ee156de5f95b437c765cc268a518cae448b2f59a3')
def check_top(frame):
    ordered = frame.orderBy(F.desc('occurrences'),F.desc('sites'),F.desc('months'),'code')
    verify('TOP30', ordered.select('sku','occurrences','sites','months','net').collect(), 30,
        '246f0d87d227da772b8014b5ac63d39e914f729937999223dc7a91ed3e87f03c')
check_monthly(monthly)
check_top(ranking)
ranking.show(5, False)

# %% Unposted movements and cyclic controls
# Sum movements before matching. Each transfer must agree at both branches.
active = ledger.where('doneQty <> postedQty')
assert active.count() == 10157
src = active.selectExpr('docID','pm','prodID as sku','srcID as branch',
    '(doneQty-postedQty)*if(kindID in (0,3),-1,1) as delta')
dst = active.where('kindID=3').selectExpr('docID','pm','prodID as sku',
    'dstID as branch','doneQty-postedQty as delta')
legs = src.unionByName(dst)
expected = legs.groupBy('pm','branch','sku').agg(F.sum('delta').alias('expected'))
# Generate all 60 offsets even if a month has no observed balance.
offsets = spark.range(60).selectExpr('cast(id as int) as shift')
tests = (legs.join(expected,['pm','branch','sku']).crossJoin(offsets)
    .withColumn('period', F.expr('pmod(pm+shift,60)')))
observed = balance.select('period','branch','sku','units')
checked = (tests.join(observed,['period','branch','sku'],'left')
    .groupBy('shift','docID').agg(F.min(F.expr('if(expected<>0 and units=expected,1,0)')).alias('matched')))
controls = checked.groupBy('shift').agg(F.sum('matched').alias('hits'),F.count('*').alias('tested')).cache()
def check_controls(frame):
    rows = frame.orderBy('shift').collect()
    assert all(r.tested==10157 and r['shift']==i for i,r in enumerate(rows))
    hits = [r.hits for r in rows]
    verify('OFFSETS',hits,60,'1edee63f2190cbbd5979d0e90d5423daae0d7a8e6e95b79a17c725710c762c69')
    print('Same month',hits[0], 'shifted min/median/max', min(hits[1:]),median(hits[1:]),max(hits[1:]))
check_controls(controls)

# %% Paired workload scoring
# Input has frozen rankings and simulated outcomes, with no precomputed totals.
cases.createOrReplaceTempView('sl_synthetic_cases')
scores = spark.sql("""
WITH per_site AS (
 SELECT seed,trial,site,methods,transform(documents,d->d[0]) linked,
        rate_idx*25 rate, kept, array_union(kept,ordinary[site]) truth
 FROM sl_synthetic_cases
 LATERAL VIEW posexplode(lists) lr AS site,methods
 LATERAL VIEW posexplode(continued) rr AS rate_idx,kept
), methods_flat AS (
 SELECT *, methods.base baseline, array_intersect(ranked,kept) possible
 FROM per_site LATERAL VIEW stack(5,'base',methods.base,'review',methods.review,
 'evidence',methods.evidence,'shuffled',methods.shuffled,'manual',methods.manual) m AS method,ranked
), shortlists AS (
 SELECT *, slice(ranked,1,k) shortlist,slice(baseline,1,k) orig,
        CASE WHEN size(possible)>0 THEN least(k,array_position(ranked,possible[0])) ELSE k END inspected
 FROM methods_flat LATERAL VIEW explode(array(1,3,5,10,15,20,30)) kv AS k
), outcomes AS (
 SELECT *,array_intersect(shortlist,kept) hits,array_intersect(shortlist,truth) correct,
 array_intersect(orig,truth) old_hits FROM shortlists
), pairs AS (
 SELECT seed,trial,rate,method,k,
 sum(size(array_except(correct,orig))) added,sum(size(correct)) total_hits,
 sum(size(array_intersect(linked,shortlist))) examinedDocs,
 sum(if(size(hits)>0,1,0)) first_hit,
 sum(size(array_intersect(linked,slice(shortlist,1,cast(inspected as int))))) firstDocs,
 sum(size(hits)) found,sum(size(array_except(old_hits,shortlist))) lost,
 sum(size(kept)-size(hits)) miss,
 sum(size(array_except(array_except(correct,orig),kept))) otherGained,
 sum(size(array_except(array_except(old_hits,shortlist),kept))) otherLost,
 sum(inspected) spent,sum(if(size(kept)>0,inspected,0)) spentEligible,
 size(array_distinct(flatten(collect_list(hits)))) unique_hits
 FROM outcomes GROUP BY seed,trial,rate,method,k
)
SELECT rate,method,k,sum(added) added,sum(total_hits) total_hits,sum(examinedDocs) examinedDocs,
 sum(first_hit) first_hit,sum(firstDocs) firstDocs,sum(found) found,sum(lost) lost,sum(miss) miss,
 sum(otherGained) otherGained,sum(otherLost) otherLost,sum(spent) spent,
 sum(spentEligible) spentEligible,sum(unique_hits) unique_hits
FROM pairs GROUP BY rate,method,k
""").cache()
def check_scores(frame):
    verify('SCORING',frame.orderBy('rate','method','k').collect(),175,
        'af631740927534d9b1c1cd17e94adb6686fcf66c0b31e03431ba9e2124f0b289')
check_scores(scores)
scores.where('rate=50 AND k=5').select('method','unique_hits','total_hits','lost').orderBy('method').show()

# %% Verified Delta outputs
# Create only new tables. For reruns, require existing outputs to match.
for label, frame, validate in [('monthly',monthly,check_monthly),('top30',ranking,check_top),
                               ('controls',controls,check_controls),('scores',scores,check_scores)]:
    target = 'sl_lab_v1_' + label
    if not spark.catalog.tableExists(target):
        frame.write.format('delta').mode('errorifexists').saveAsTable(target)
    validate(spark.read.table(target))
    print('PASS DELTA',target)
balance.unpersist()
controls.unpersist()
scores.unpersist()
print('STOCKLENS LAB VERIFIED')
