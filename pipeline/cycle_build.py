"""Build the portable monthly Fabric notebook with no workspace bindings."""
import ast
import json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
src=(root/'pipeline/cycle_spark.py').read_text()
cells=[]
for code,desc in zip(src.split('# %% '),[
    '# StockLens ｜ 月次の差異と翌月の再確認\n架空データ専用。StockLens Lab と同じ Lakehouse を既定に設定します。月57は2026年6月です。',
    '## 拠点と件数を検査し、両端の数量と前月案件の再確認用数量を計算',
    '## 検証済みの月を順番に追記し、再読込。既存月の変更は停止'
],strict=True):
    if cells:
        code=code.split('\n',1)[1]
    ast.parse(code)
    cells.append(dict(cell_type='markdown',source=desc.splitlines(True),metadata={}))
    cells.append(dict(cell_type='code',source=code.splitlines(True),metadata={},execution_count=None,outputs=[]))
doc=dict(cells=cells,nbformat=4,nbformat_minor=4,metadata={'kernelspec':{'display_name':'Synapse PySpark','language':'python','name':'synapse_pyspark'}})
(root/'fabric/StockLens-Cycle.ipynb').write_text(json.dumps(doc,ensure_ascii=False,indent=1)+'\n')
