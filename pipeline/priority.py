"""Deterministic reference for the synthetic next inspection. Also embedded in Fabric."""
import json
from hashlib import sha256

def fingerprint(batches, events):
    source = [1, [item[3] for item in batches], events]
    return sha256(json.dumps(source,separators=(',',':')).encode()).hexdigest()

def evidence(batches, events):
    current = batches[-1][0]
    previous = {(m-1,doc):(a,b) for m,_,follow,_ in batches for doc,a,b in follow}
    marks = {(r[0],r[1]):r for r in events}
    for month,docs,_,_ in batches[-3:]:
        for row in docs:
            doc,sku = row[0],row[4]
            mark = marks.get((month,doc))
            cause = mark[3] if mark else 0
            remedy = mark[4] if mark else 0
            # Higher values win. Cleared observations and completed rechecks release the slot.
            priority = 0
            if cause and not remedy:
                priority = 3
            elif remedy and len(mark)==5:
                if month==current:
                    priority = 1
                elif any(previous[(month,doc)]):
                    priority = 2
            yield (sku,month,doc,cause,remedy,priority)

def reference(batches,events):
    grouped = {}
    for sku,month,doc,cause,remedy,priority in evidence(batches,events):
        item = grouped.setdefault(sku, [sku,0,0,0,0,0])
        item[1]+=1
        item[2]=max(item[2],priority)
        item[3]+=int(priority==3)
        item[4]+=int(priority==2)
        item[5]+=int(priority==1)
    base=sorted(grouped.values(),key=lambda r:(-r[1],r[0]))
    for i,r in enumerate(base,1):
        r.append(i)
    order=sorted(base,key=lambda r:(-r[2],-r[3],-r[4],-r[5],r[6]))
    front=[r for r in order[:3] if r[2]]
    return front+[r for r in base if r not in front]
