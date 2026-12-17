import os,sys,json
from pathlib import Path
from analysis import analyse
from pyspark.sql import SparkSession
root=Path(__file__).resolve().parents[1]
out=root/'datasets'/'derived'
os.environ['SPARK_LOCAL_IP']='127.0.0.1'
os.environ['PYSPARK_PYTHON']=sys.executable
spark=(SparkSession.builder.master('local[4]').appName('StockLens-check').config('spark.sql.shuffle.partitions','12')
       .config('spark.ui.enabled','false').config('spark.ui.showConsoleProgress','false')
       .config('spark.driver.memory','3g').config('spark.driver.bindAddress','127.0.0.1').getOrCreate())
try:
    results=analyse(spark,str(root/'datasets'))
    for name in ('summary','balances','ranking'):
        results[name].write.mode('overwrite').parquet(str(out/name))
        print(name,results[name].count())
finally:spark.stop()
