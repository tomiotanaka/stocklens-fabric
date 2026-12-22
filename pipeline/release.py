"""Build shareable artifacts by allowlist. Never package any live configuration."""
from pathlib import Path
import json,zipfile,re
root=Path(__file__).resolve().parents[1]
out=root/'release'
out.mkdir(exist_ok=True)
notices='\n\n'.join(name+'\n'+(root/'node_modules'/name/'LICENSE').read_text()
                    for name in ('react','react-dom','scheduler','lucide-react','fflate','papaparse'))
ids=root/'artifacts/dashboard/ids.json'
private=list(json.loads(ids.read_text()).values()) if ids.exists() else []
storage=root/'artifacts/dashboard/review-storage.json'
if storage.exists():
    private.append(json.loads(storage.read_text())['account'])
def check(name,raw):
    text=raw.decode()
    if any(s and s in text for s in private) or re.search(r'/[U]sers/|@gmail\.com|\.onmicrosoft\.com|\.blob\.core\.windows\.net/|-----BEGIN [A-Z ]*PRIVATE KEY-----|eyJ[A-Za-z0-9_-]{24,}\.eyJ',text):
        raise ValueError('Check content in '+name)
html=(root/'artifacts/demo/index.html').read_text()
assert 'localhost:8765' not in html and '伝票照合' in html
html=html.replace('</body>','<!--\n'+notices.replace('--','- -')+'\n-->\n</body>')
check('html',html.encode())
(out/'StockLens-demo.html').write_text(html)
files=['.gitignore','package.json','package-lock.json','vite.config.js','index.html',
       'fabric/StockLens-analytics.dax','fabric/StockLens-detail-check.dax','fabric/StockLens-detail.dax','docs/DETAIL.md',
       'docs/DASHBOARD.md','docs/DECISIONS.md','fabric/StockLens-transfer.dax']
files+=['src/'+s for s in 'fabric.jsx fabricResults.js fabricRecord.json adaptive.js experiment.js experiments.jsx variants.json benchmark.json performance.jsx scenario.js diagnosis.js explain.jsx assistant.jsx charts.jsx data.js dialogs.jsx documents.js documents.json forecast.js improvements.jsx insights.js ledger.jsx main.jsx packed.json predictions.jsx similar.jsx style.css sync.jsx tables.jsx'.split()]
files+=['pipeline/'+s for s in 'operations.py check_operations.py prepare_ledger.py ledger_import.py replay_check.py test_operations.py cloud_rules.py cloud_audit.py cloud_experiments.py test_cloud.py repeat.py replicates.json variants.py score_variants.mjs verify_variants.py measurement.py check_diagnosis.py analysis.py check_candidates.py check_detail.py check_documents.py check_prediction.py check_selection.py dashboard.py documents.py expected.json fabric_sync.py forecast_audit.mjs generate.py prepare_detail.py release.py requirements.txt run.py seed.json test_sync.py verify.py'.split()]
files+=['src/field.js','src/field.jsx','src/field.css','field.test.js','docs/FIELD.md',
        'pipeline/field_build.py','pipeline/field_csv.py','pipeline/field_spark.py','pipeline/field_send.py',
        'pipeline/test_field.py','fabric/StockLens-Field.ipynb','pipeline/field_bench.py','fabric/StockLens-FieldCheck.ipynb']
assert '/api/field-send' not in html and '調べる枚数と見逃し' in html
files+=['src/proof.js','src/proof.jsx','src/proof.css','proof.test.js','pipeline/proof.py','pipeline/test_proof.py','fabric/StockLens-proof.dax']
files+=['src/five.js','src/five.jsx','src/five.css','five.test.js','pipeline/five.py','pipeline/test_five.py','fabric/StockLens-five.dax']
files+=['src/intake.js','src/intake.jsx','src/intake.css','src/exampleWorkbook.js','intake.test.js']
files+=['src/workbook.js','src/workspace.jsx','src/workspace.css','workbook.test.js']
files+=['docs/IMPORT.md','src/importer.jsx','src/importer.css','src/importFiles.js','src/importModel.js','src/importSamples.js','import.test.js']
files+=['operations.test.js','cloud.test.js','variants.test.js','analysis.test.js','data.test.js','fabric.test.js','insights.test.js','selection.test.js']
files+=['src/reconcile.js','src/importFabric.jsx','pipeline/import_bridge.py','pipeline/model_kit.py','pipeline/test_import_bridge.py','fabric/StockLens-import.dax']
files+=['src/'+s for s in 'reviewPanel.jsx review.css reviews.js reviewDemo.js controlStats.json reviewStats.json'.split()]
files+=['pipeline/october.py','pipeline/compare_month.py','pipeline/test_month.py','src/octoberRecord.json',
        'src/monthControl.json','src/monthCompare.jsx','src/monthScore.js','month.test.js','docs/MONTHLY.md']
files+=['pipeline/priority.py','pipeline/priority_spark.py','pipeline/priority_build.py','fabric/StockLens-Priority.ipynb',
        'pipeline/test_priority.py','priority.test.js','src/priority.jsx','src/priorityRecord.json','src/priorityLogic.js','docs/PRIORITY.md']
assert '/api/flex' not in html and '伝票から翌月の点検順へ' in html
files+=['src/flexLogic.js','src/flex.jsx','src/flex.css','src/flexRecord.json','src/fabricRoute.jsx','flex.test.js',
        'pipeline/flex_read.py','pipeline/flex_spark.py','pipeline/flex_build.py','pipeline/test_flex.py','fabric/StockLens-Flex.ipynb','docs/FLEX.md']
files+=['src/rebuild.jsx','src/rebuildLogic.js','rebuild.test.js','docs/REBUILD.md']
files+=['src/study.jsx','src/studyLogic.js','pipeline/cycle_store.py','pipeline/cycle_next.py','pipeline/cycle_spark.py','pipeline/cycle_build.py','fabric/StockLens-Cycle.ipynb',
        'pipeline/test_cycle.py','src/cycle.jsx','src/cycle.css','src/cycleLogic.js','src/cycleRecord.json','src/measure.jsx','cycle.test.js','docs/CYCLE.md']
assert '/api/cycle' not in html and '月次フォロー' in html
files+=['pipeline/delta_read.py','pipeline/test_delta_read.py','src/delta.jsx','src/delta.css','src/deltaRecord.json']
assert not any(s in html for s in ('/api/proposals','/api/five','/api/delta','/connect-delta','onelake.dfs.fabric.microsoft.com'))
files+=['pipeline/build_lab.py','pipeline/fabric_lab.py','fabric/StockLens-Lab.ipynb','docs/FABRIC_LAB.md']
files+=['pipeline/review_store.py','pipeline/test_review_store.py','src/shareReview.jsx']
files+=['reviews.test.js','pipeline/review_audit.py','pipeline/review_score.mjs','pipeline/review_bridge.py','pipeline/test_review_bridge.py','docs/REVIEWS.md']
files+=['src/shareExample.jsx','pipeline/workload.mjs','pipeline/verify_workload.py']
files+=['experiments/inspection/'+s for s in 'protocol.md README.md SHA256SUMS index.html inventory.csv ledger.csv example.json reviews.json'.split()]
assert not any(s in html for s in ('/connect-storage','/api/review-blob','/api/review-lab'))
assert '福岡と大阪の同時更新を試す' in html
files+=['src/team.js','src/team.jsx','team.test.js','pipeline/proposal_store.py','pipeline/test_proposal_store.py']
files+=['src/proposals.js','src/proposalLog.jsx','proposals.test.js']
files+=['src/swaps.js','src/swapPanel.jsx','src/swaps.css','src/swapSample.js','swaps.test.js','fabric/StockLens-swaps.dax','pipeline/swap_bridge.py','pipeline/test_swap_bridge.py']
tmp=out/'source.tmp'
with zipfile.ZipFile(tmp,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    for name in files+['src/signals.jsx','src/signals.css','src/docPriority.js','docPriority.test.js']+['docs/REPRODUCE.md']:
        raw=(root/name).read_bytes()
        check(name,raw)
        z.writestr('StockLens/'+name,raw)
    readme=(root/'README.md').read_bytes()
    check('README.md',readme)
    z.writestr('StockLens/README.md',readme)
    z.writestr('StockLens/THIRD_PARTY_NOTICES.txt',notices)
tmp.replace(out/'StockLens-source.zip')
print('Verified',len(files)+3,'source entries')
