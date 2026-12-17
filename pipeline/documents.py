"""Synthetic operational records. No production input or posting labels required."""
import json, random
from pathlib import Path
root=Path(__file__).resolve().parents[1]
rng=random.Random(441212)
# period, type (sale/purchase/returned by customer/transfer), site, other site,
# SKU, physical quantity, booked quantity at count, event day
docs=[]
for m in range(60):
    for b in range(100):
        for kind in range(4):
            for j in range(3):
                to=(b+rng.randrange(1,100))%100 if kind==3 else -1
                sku=rng.randrange(8,30) if j<2 else rng.randrange(30,30000)
                qty=rng.randint(1,18)
                missing=rng.randrange(7)==0
                docs.append([m,kind,b,to,sku,qty,qty-rng.randint(1,min(3,qty)) if missing else qty,rng.randint(24,28)])
    if m>=48:
        docs.append([m,3,0,1,1,11,0,28])
# Deliberate examples of unposted dispatch, receipt, customer return and partial entry.
docs.extend([[59,0,0,-1,3,3,0,28],[59,1,1,-1,7,3,0,28],[59,2,2,-1,5,1,0,27],[59,0,0,-1,4,4,3,28]])
(root/'src'/'documents.json').write_text(json.dumps(docs,separators=(',',':')))
print(len(docs),'synthetic documents')
