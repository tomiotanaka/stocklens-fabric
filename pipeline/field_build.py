"""Generate an unbound, single-run Fabric notebook."""
from pathlib import Path
import json

base=Path(__file__).resolve().parent
def source():
    return '\n'.join((base/name).read_text() for name in ('flex_spark.py','field_csv.py','field_spark.py'))

if __name__=='__main__':
    intro='# StockLens ｜ CSV から翌月の点検順まで\n非公開の既定 Lakehouse で Files/stocklens_field/incoming の専用CSVを処理します。初期設定は1回のみ。試用期限とアクセス権を確認してください。'
    code=source()+'\nfield_batch(spark, notebookutils.fs, wait_seconds=0)\n'
    nb=json.loads((base.parent/'fabric/StockLens-Flex.ipynb').read_text())
    for cell,text in zip(nb['cells'],(intro,code),strict=True):
        cell['source']=text.splitlines(True)
    (base.parent/'fabric/StockLens-Field.ipynb').write_text(json.dumps(nb,ensure_ascii=False,indent=1)+'\n')
    test=(base/'field_bench.py').read_text()+'\nverify_scenarios(spark)\n'
    nb['cells'][1]['source']=(code+'\n'+test).splitlines(True)
    nb['cells'][0]['source']=['# StockLens ｜ 専用CSVと6条件の一括検証\n上の処理に続けて架空の実験を検算します。定期運用には StockLens-Field を使用してください。']
    (base.parent/'fabric/StockLens-FieldCheck.ipynb').write_text(json.dumps(nb,ensure_ascii=False,indent=1)+'\n')
