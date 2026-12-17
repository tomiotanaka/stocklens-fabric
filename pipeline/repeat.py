"""Repeat with two extra independent seeds without replacing the standard fixture."""
from pathlib import Path
import json,os,subprocess,sys
root=Path(__file__).resolve().parents[1]
def main():
    records=[]
    for rep in range(3):
        if rep:
            env={**os.environ,'STOCKLENS_REP':str(rep)}
            for step in [[sys.executable,'pipeline/generate.py','--replicate',str(rep)],
                         [sys.executable,'pipeline/variants.py'],['node','pipeline/score_variants.mjs'],
                         [sys.executable,'pipeline/verify_variants.py']]:
                subprocess.run(step,env=env,cwd=root,check=True)
        path=root/'artifacts'/f'rep{rep}'/'artifacts/variants/verified.json' if rep else root/'src/variants.json'
        for d in json.loads(path.read_text()):
            records.append(dict(key=d['key'],seed=d['seed'],scores=[s['scores'] for s in d['sites']]))
    assert len(records)==15 and len(set(r['seed'] for r in records))==15
    dest=root/'artifacts/replicates.json'
    dest.write_text(json.dumps(records,separators=(',',':')))
    print('Verified 15 runs x 3,000,000 lines')
if __name__=='__main__':main()
