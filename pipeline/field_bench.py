"""Independent generator and SQL check for the paired 100,000-case comparisons."""
import json

FIELD_SQL = """
WITH base AS (
 SELECT pct, moved, n, pages, src = -n AS origin_ok,
        CASE WHEN omitted=1 AND dst=0 THEN NULL ELSE dst END AS observed, omitted
 FROM field_cases CROSS JOIN (SELECT 0 AS omitted UNION ALL SELECT 1 AS omitted) AS settings
), tagged AS (
 SELECT *, CASE WHEN method=1 THEN origin_ok
                WHEN method=2 THEN origin_ok AND COALESCE(observed=n,false)
                ELSE origin_ok AND (observed IS NULL OR observed=n) END AS pick
 FROM base CROSS JOIN (SELECT 1 AS method UNION ALL SELECT 2 AS method UNION ALL SELECT 3 AS method) AS rules
)
SELECT pct,omitted,method,COUNT(*) AS cases,
 SUM(moved) AS actual,
 SUM(CASE WHEN observed IS NULL THEN 1 ELSE 0 END) AS missing,
 SUM(CASE WHEN pick THEN 1 ELSE 0 END) AS picked,
 SUM(CASE WHEN pick THEN pages ELSE 0 END) AS inspected,
 SUM(CASE WHEN NOT pick THEN moved ELSE 0 END) AS miss,
 SUM(CASE WHEN pick THEN 1-moved ELSE 0 END) AS false_alarm
FROM tagged GROUP BY pct,omitted,method ORDER BY pct,omitted,method
"""

def field_cases():
    for initial in range(701,801):
        state=initial
        def draw():
            nonlocal state
            state=(1664525*state+1013904223) % 2**32
            return state/2**32
        def qty():
            return int(12*draw())+1
        def noise():
            return 0 if draw()>=.1 else (-1 if draw()<.5 else 1)
        for _ in range(1000):
            prob=draw()
            n=qty()
            pages=2 if n>1 and draw()<.15 else 1
            f,t=qty(),qty()
            a,b=noise(),noise()
            missing=draw()<.05
            for pct in (1,5,20):
                moved=prob<pct/100
                yield (pct,int(moved),n,pages,a-(n if moved else f),None if missing else b+(n if moved else t))

def verify_scenarios(spark):
    rows=list(field_cases())
    spark.createDataFrame(rows,'pct int,moved int,n int,pages int,src int,dst int').createOrReplaceTempView('field_cases')
    records=[list(r) for r in spark.sql(FIELD_SQL).collect()]
    assert len(records)==18 and all(r[3]==100000 for r in records)
    print('FIELD METRICS',json.dumps(records,separators=(',',':')))
