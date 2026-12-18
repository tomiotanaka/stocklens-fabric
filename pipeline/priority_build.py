"""Create the self-contained Notebook without local bindings or outputs."""
from pathlib import Path
import json,ast
base=Path(__file__).resolve().parent
store=(base/'cycle_store.py').read_text()
validator=store[store.index('PIN ='):store.index('def months(')].replace('mutex = Lock()','')
validator+=store[store.index('def replay('):store.index('def board_request(')]
src=(base/'priority.py').read_text()+'\n'+validator+'\n'+(base/'priority_spark.py').read_text()
cells=[]
for i,(text,desc) in enumerate(zip(src.split('# %% '),[
    '# StockLens ｜ 翌月の点検順\nStockLens-Cycle と同じ既定 Lakehouse。架空案件専用。月次表と判定履歴の整合性を検査します。',
    '## 直近3か月をSpark SQLで商品別に集計し、最大3品を優先。別の並べ替え処理で全順位を検算',
    '## 入力に対応する結果を専用フォルダに新規保存し、読み戻す。既存の判定は変更しません。'
],strict=True)):
    if i:text=text.split('\n',1)[1]
    ast.parse(text)
    cells.append(dict(cell_type='markdown',source=desc.splitlines(True),metadata={}))
    cells.append(dict(cell_type='code',source=text.splitlines(True),metadata={},execution_count=None,outputs=[]))
doc=dict(cells=cells,nbformat=4,nbformat_minor=4,metadata={'kernelspec':{'display_name':'Synapse PySpark','language':'python','name':'synapse_pyspark'}})
(base.parent/'fabric/StockLens-Priority.ipynb').write_text(json.dumps(doc,ensure_ascii=False,indent=1)+'\n')
