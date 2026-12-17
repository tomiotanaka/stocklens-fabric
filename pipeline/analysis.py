"""Shared Spark transformations for the local run and Fabric Lakehouse."""
def analyse(spark, source):
    from pyspark.sql import functions as F
    tables={n:spark.read.parquet(f'{source}/{n}.parquet') for n in ['postings','products','offices','inventory']}
    rows=tables['postings']
    keys=rows.agg(F.count('*'),F.countDistinct('line_id'),F.countDistinct('period'),F.countDistinct('branch'),F.countDistinct('sku')).first()
    assert tuple(keys)==(3000000,3000000,60,100,30000), keys
    inventory=tables['inventory']
    assert inventory.select('branch','period').distinct().count()==inventory.count()==6000
    assert tables['products'].select('sku').distinct().count()==30000
    assert tables['offices'].select('branch').distinct().count()==100
    bad=rows.join(tables['products'],'sku','left').filter('price is null OR qty IS NULL OR amount IS NULL OR amount <> qty * price')
    assert not bad.take(1)
    balances=rows.groupBy('period','branch','sku').agg(F.sum('amount').alias('net'),F.sum('qty').alias('units')).filter('net <> 0').cache()
    summary=balances.groupBy('period','branch').agg(F.sum('net').alias('net'), F.count('*').alias('affected')).join(inventory,['branch','period'])
    assert summary.count()==6000 and not summary.filter('items < affected OR items IS NULL').take(1)
    recent=balances.where('period between 48 and 59')
    frequency=recent.groupBy('sku').agg(F.count('*').alias('occurrences'),F.countDistinct('branch').alias('sites'),F.countDistinct('period').alias('months'),F.sum('net').alias('net'))
    ranking=frequency.join(tables['products'],'sku').orderBy(F.desc('occurrences'),F.desc('sites'),F.desc('months'),'code').limit(30)
    return dict(balances=balances,summary=summary,ranking=ranking,offices=tables['offices'],products=tables['products'])
