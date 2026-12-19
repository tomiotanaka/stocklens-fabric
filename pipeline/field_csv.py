"""Strict numeric CSV, shared by the OneLake uploader and the batch notebook."""
import csv
import io
import hashlib
import json
import re

HEADER = 'kind,period,site,item,balance,doc,destination,gap,decision'
LIMIT = 6000000

def encode_csv(raw):
    inv, docs = json.loads(raw)[1:]
    lines = [HEADER]
    lines.extend(f'0,{m},{a},{k},{q},0,0,0,0' for m,a,k,q in inv)
    lines.extend(f'1,{m},{a},{k},0,{d},{b},{q},{s}' for m,d,k,a,b,q,s in docs)
    body = '\n'.join(lines)+'\n'
    if len(body)>LIMIT:
        raise ValueError('CSV too large')
    return body

def decode_csv(body, key):
    if not body.isascii() or not 0<len(body)<=LIMIT:
        raise ValueError('CSV size or encoding')
    rows=csv.reader(io.StringIO(body),strict=True)
    if next(rows,None)!=HEADER.split(','):
        raise ValueError('Unexpected header')
    inv,docs=[],[]
    for row in rows:
        if len(row)!=9 or not all(re.fullmatch(r'-?[0-9]{1,16}',x) for x in row):
            raise ValueError('Non-integer field')
        kind,m,a,k,v,d,b,q,s=map(int,row)
        if kind==0 and not docs and not (d or b or q or s):
            inv.append([m,a,k,v])
        elif kind==1 and v==0:
            docs.append([m,d,k,a,b,q,s])
        else:
            raise ValueError('Unexpected row layout')
        if max(len(inv),len(docs))>100000:
            raise ValueError('Too many rows')
    raw=json.dumps([1,inv,docs],separators=(',',':'))
    if hashlib.sha256(raw.encode()).hexdigest()!=key:
        raise ValueError('Input changed')
    return raw
