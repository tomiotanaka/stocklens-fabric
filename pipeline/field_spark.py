"""Appended to flex_spark.py and field_csv.py for the portable notebook."""
import time

def field_batch(spark,fs,folder='Files/stocklens_field/incoming',wait_seconds=0):
    if wait_seconds not in (0,60,120,180):
        raise ValueError('Choose a bounded wait')
    fs.mkdirs(folder)
    deadline=time.monotonic()+wait_seconds
    seen=set()
    errors=0
    while True:
        jobs=sorted(x.name for x in fs.ls(folder) if x.name.endswith('.csv') and x.name not in seen)
        for name in jobs:
            seen.add(name)
            try:
                if not re.fullmatch('[0-9a-f]{64}[.]csv',name):
                    raise ValueError('Unexpected filename')
                key=name[:-4]
                raw=decode_csv(fs.head(folder+'/'+name,LIMIT+1),key)
                inv,docs=unpack(raw,key)
                table='sl_flex_'+key
                spark.createDataFrame(inv,'period long,site long,item long,qty long').createOrReplaceTempView('flex_inv')
                spark.createDataFrame(docs,'period long,doc long,item long,src long,dst long,gap long,flag long').createOrReplaceTempView('flex_docs')
                expected=spark.sql(QUERY).select(*FIELDS.split(',')).orderBy('doc').collect()
                if len(expected)!=len(docs) or any(row[1]!=i for i,row in enumerate(expected,1)):
                    raise ValueError('Invalid join')
                cached=spark.catalog.tableExists(table)
                if not cached:
                    spark.createDataFrame(expected,spark.sql(QUERY).schema).coalesce(1).write.format('delta').mode('errorifexists').saveAsTable(table)
                actual=spark.table(table).select(*FIELDS.split(',')).orderBy('doc').limit(len(docs)+1).collect()
                if actual!=expected:
                    raise ValueError('Delta mismatch')
                print('FIELD VERIFIED',key[:12],len(inv),len(docs),'same' if cached else 'new')
            except Exception as exc:
                errors+=1
                print('FIELD REJECTED',type(exc).__name__)
        if errors:
            raise ValueError('Rejected CSV or result. Inspect the dedicated input folder.')
        if time.monotonic()>=deadline:
            break
        time.sleep(min(10,max(0,deadline-time.monotonic())))
    print('FIELD DONE',len(seen))
