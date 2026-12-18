"""Independently score stored rankings and outcomes with Python sets; no app imports."""
import collections
import csv
import hashlib
import json
import sys
from pathlib import Path

folder = Path(sys.argv[1] if len(sys.argv) > 1 else 'artifacts/qa/workload-20261218')
summary = json.loads((folder/'results.json').read_text())
assert summary['design'] == hashlib.sha256((folder/'protocol.md').read_bytes()).hexdigest()
cases = [json.loads(line) for line in (folder/'cases.jsonl').read_text().splitlines()]
assert len(cases) == len({(c['seed'], c['trial']) for c in cases}) == 600
assert collections.Counter(c['seed'] for c in cases) == {20261218+i:60 for i in range(10)}
with (folder/'paired.csv').open() as f:
    records = list(csv.reader(f))[1:]
paired = {(*map(int,row[:3]),row[3]): list(map(int,row[4:])) for row in records}
assert len(records) == len(paired) == 6000
checks = collections.Counter()
for c in cases:
    docs = c['documents']
    assert len(set(d[0] for d in docs)) == len(docs) == 12
    truth = {s for s,op,_ in docs if op}
    assert set(c['continued'][0]) == set()
    assert set(c['continued'][4]) == truth
    assert all(set(a)<=set(b) for a,b in zip(c['continued'],c['continued'][1:]))
    for _,op,status in docs:
        checks['open'] += int(op)
        checks['waiting'] += int(status==1)
        checks[['tn','fp','fn','tp'][2*op+(status==2)]] += 1
    checks['aboveCap'] += int(sum(d[2]>0 for d in docs)>3)
    for lists in c['lists']:
        for k,name in [(1,'first'),(5,'top5'),(30,'top30')]:
            checks[name] += len(truth.intersection(lists['base'][:k]))
        checks['outside'] += len(truth.difference(lists['base']))
        checks['changed'] += int(lists['review']!=lists['base'])
        checks['identical'] += int(lists['review']==lists['manual'])
        assert all(len(v)==len(set(v))==30 for v in lists.values())
assert dict(checks)==summary['checks']
verified = 0
for p,report in summary['results'].items():
    idx = int(p)//25
    for method,rows in report['methods'].items():
        for n,expected in rows.items():
            k = int(n)
            totals = collections.Counter()
            unique = events = affected = positive = 0
            for c in cases:
                persisting = set(c['continued'][idx])
                linked = {d[0] for d in c['documents']}
                positive += bool(persisting)
                events += len(persisting)
                both = set()
                for site,lists in enumerate(c['lists']):
                    truth = persisting | set(c['ordinary'][site])
                    affected += len(truth)
                    order = lists[method]
                    short = set(order[:k])
                    both.update(short & persisting)
                    orig = set(lists['base'][:k])
                    gains = (truth & short)-orig
                    losses = (truth & orig)-short
                    position = min([order.index(s)+1 for s in persisting.intersection(order)],default=0)
                    stop = min(k, position or k)
                    totals.update(dict(
                        found=len(short & persisting),miss=len(persisting-short),all=len(truth & short),
                        first=int(0<position<=k),spent=stop,spentEligible=stop*bool(persisting),
                        firstDocs=len(linked.intersection(order[:stop])),examinedDocs=len(linked & short),
                        added=len(gains),lost=len(losses),otherGained=len(gains-persisting),
                        otherLost=len(losses-persisting)))
                    if idx==2 and k==5:
                        assert paired[c['seed'],c['trial'],site,method] == [
                            len(persisting),len(truth),position,len(short & persisting),len(short & truth),
                            len(persisting.intersection(order)),len(truth.intersection(order))]
                unique += len(persisting & both)
            totals['unique']=unique
            assert totals == expected, (p,method,k)
            assert [events,affected,positive] == [report['events'],report['differences'],report['positiveCases']]
            verified += 1
assert verified == 175
print('OK: 600 paired cases, 6,000 CSV rows and all 175 condition totals')
