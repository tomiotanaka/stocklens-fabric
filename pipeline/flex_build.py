"""Generate a notebook with no account or workspace bindings."""
from pathlib import Path
import json
base=Path(__file__).resolve().parent
code=(base/'flex_spark.py').read_text()+'\nrun_monthly(spark, notebookutils.fs)\n'
intro='# StockLens ｜ 取り込んだ月の照合と点検順\n専用 Lakehouse にある Files/stocklens_flex/incoming の数値ファイルを処理します。入力ごとに新しい Delta 表を作り、既存の結果は上書きしません。接続版で全行を検算してください。'
cells=[dict(cell_type='markdown',metadata={},source=intro.splitlines(True)),
       dict(cell_type='code',metadata={},source=code.splitlines(True),outputs=[],execution_count=None)]
nb=dict(nbformat=4,nbformat_minor=4,cells=cells,metadata={'kernelspec':{'display_name':'Synapse PySpark','language':'python','name':'synapse_pyspark'}})
(base.parent/'fabric/StockLens-Flex.ipynb').write_text(json.dumps(nb,ensure_ascii=False,indent=1)+'\n')
