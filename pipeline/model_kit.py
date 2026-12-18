"""Build synthetic model inputs offline, without reading or replacing a user's datasets."""
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import hashlib
import json
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
STAGES = ('generate', 'documents', 'prepare_detail', 'ledger_import')
OUTPUTS = ('stocklens_detail.parquet', 'stocklens_ledger.pq')


def build(dest, lab=False):
    if dest.exists():
        raise SystemExit('出力先が存在します。別のフォルダを --out で指定してください。')
    if not __debug__:
        raise SystemExit('検証を省略する -O オプションを外してください。')
    # Run the same generators as the long-form instructions, in an empty workspace.
    with TemporaryDirectory() as folder:
        work = Path(folder)
        (work/'src').mkdir()
        scripts = work/'pipeline'
        scripts.mkdir()
        for file in [*ROOT.joinpath('pipeline').glob('*.py'), ROOT/'pipeline/seed.json']:
            shutil.copyfile(file, scripts/file.name)
        for name in (STAGES[:-1]+('prepare_ledger',) if lab else STAGES):
            subprocess.run([sys.executable, '-E', str(scripts/(name+'.py'))], cwd=work, check=True)
        source = work/'artifacts/fabric-input'
        files = [source/name for name in OUTPUTS] + [
            ROOT/'fabric/StockLens-detail.dax', ROOT/'fabric/StockLens-transfer.dax']
        if lab:
            protocol = ROOT/'experiments/inspection/protocol.md'
            shutil.copyfile(protocol, work/'protocol.md')
            subprocess.run(['node', 'pipeline/workload.mjs', str(work)], cwd=ROOT, check=True)
            subprocess.run([sys.executable,'-E','pipeline/verify_workload.py',str(work)], cwd=ROOT, check=True)
            files = [source/OUTPUTS[0], source/'stocklens_ledger.parquet',
                     work/'cases.jsonl', ROOT/'fabric/StockLens-Lab.ipynb']
        digest = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in files}
        if lab:
            reference = (ROOT/'experiments/inspection/SHA256SUMS').read_text().splitlines()
            if digest['cases.jsonl'] != next(row.split()[0] for row in reference if row.endswith(' cases.jsonl')):
                raise ValueError('Unexpected synthetic cases')
        dest.mkdir(parents=True, exist_ok=False)
        for file in files:
            shutil.copyfile(file, dest/file.name)
        (dest/'manifest.json').write_text(json.dumps({
            'synthetic': True, 'detail': 3000000, 'ledger': 72016, 'sha256': digest
        }, indent=2)+'\n', encoding='utf-8')
        print('合成明細 3,000,000行・伝票 72,016件を準備しました。外部送信はありません。')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path)
    parser.add_argument('--lab', action='store_true', help='Prepare the Fabric Spark notebook and three synthetic inputs')
    args = parser.parse_args()
    build(args.out or ROOT/'artifacts'/('lab-kit' if args.lab else 'model-kit'), args.lab)
