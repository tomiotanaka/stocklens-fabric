"""Export the standalone Fabric trial notebook without any account bindings."""
import ast
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
notes = [
    '# StockLens ｜ 棚卸しの差異は本当に伝票で説明できる？\n架空データ専用。既定の Lakehouse の Files に stocklens_detail.parquet、stocklens_ledger.parquet、cases.jsonl を置き、上から実行します。検算値は別系統の集計から取得した SHA-256 です。実データには適用できません。',
    '## 1. 相殺した後に残る差異と、直近12か月の全国TOP30\n同月・同拠点・同商品で先に相殺します。発生回数、拠点数、月数の降順、商品コードの昇順で並べます。絶対額を損失額とは扱いません。',
    '## 2. 数量の一致は原因の確定ではない\n伝票は固定し、棚卸しの月を巡回させます。拠点間移動は両拠点の符号と数量を確認します。0か月が本来の組、1〜59か月が対照です。',
    '## 3. 別の600組で点検順を比較\n順位と模擬した翌月の差異から、5方式×継続率5通り×点検枠7通りを再採点します。unique_hits は同じ組の両拠点で同じ継続差異を見つけても1件。lost は従来順で見つかり、比較先で外れた拠点別の差異数。実地の改善率ではありません。',
    '## 4. 検算後の4表を保存し、Deltaから読み直す\n既存表の上書きや削除は行いません。同名表があるときは照合だけ行い、不一致なら停止します。'
]
parts = (root/'pipeline/fabric_lab.py').read_text().split('# %% ')[1:]
assert len(parts) == len(notes)
cells = []
for note, part in zip(notes,parts):
    code = part.split('\n',1)[1].strip()+'\n'
    ast.parse(code)
    cells.append(dict(cell_type='markdown', source=note.splitlines(True), metadata={}))
    cells.append(dict(cell_type='code',source=code.splitlines(True),metadata={},outputs=[],execution_count=None))
doc = dict(cells=cells,nbformat=4,nbformat_minor=4,metadata={'kernelspec':{
    'display_name':'Synapse PySpark','language':'python','name':'synapse_pyspark'}})
(root/'fabric/StockLens-Lab.ipynb').write_text(json.dumps(doc,ensure_ascii=False,indent=1)+'\n')
