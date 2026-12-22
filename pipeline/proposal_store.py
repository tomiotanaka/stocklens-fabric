"""Small private OneLake boards. The client can append a proposal or one decision, never replace a board."""
from datetime import datetime, timezone
from hashlib import sha256
import json
import re
import requests
from delta_read import SETTINGS, root

LIMIT = 500_000
ID = r'[0-9a-f]{64}'
ACTOR = r'担当-[0-9a-f]{12}'
MONTH = r'[0-9]{4}-(?:0[1-9]|1[0-2])'


class BoardError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def require(ok):
    if not ok:
        raise BoardError('提案の形式かサイズを確認してください。')


def digest(text):
    return sha256(text.encode()).hexdigest()


def identity(claims):
    # Only MSAL's verified sign-in claims. No client-provided author, name, or email.
    subject = claims.get('oid') or claims.get('sub')
    if subject and claims.get('tid'):
        return '担当-' + digest('stocklens:proposals:' + claims['tid'] + ':' + subject)[:12]


def timestamp(s):
    require(isinstance(s, str) and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z', s))
    try:
        datetime.fromisoformat(s)
    except ValueError:
        require(False)


def label(v):
    require(isinstance(v, str) and 0 < len(v.strip()) <= 180 and len(v) <= 180 and v.replace('　',' ').isprintable())


def validate(entry, published):
    require(isinstance(entry, dict))
    fields = {'id','month','site','products','relation','last','count','at','events'}
    require(set(entry) == (fields | {'by','sharedAt'} if published else fields))
    require(re.fullmatch(ID, str(entry['id'])) and isinstance(entry['id'], str))
    for k in ('month','last'):
        require(re.fullmatch(MONTH, str(entry[k])))
    require(entry['last'] <= entry['month'] and type(entry['count']) is int and 1 <= entry['count'] <= 10000000)
    label(entry['site'])
    timestamp(entry['at'])
    require(entry['relation'] in ('same','adjacent'))
    products = entry['products']
    require(isinstance(products, list) and len(products) == 2)
    for p in products:
        require(isinstance(p, dict) and set(p) == {'name','sku','shelf'})
        for value in p.values():
            label(value)
    require(products[0]['sku'] != products[1]['sku'])
    if published:
        require(re.fullmatch(ACTOR, str(entry['by'])))
        timestamp(entry['sharedAt'])
    require(isinstance(entry['events'], list))
    prior = 'open'
    online = False
    for e in entry['events']:
        require(isinstance(e, dict) and set(e) == ({'at','status','by'} if published else {'at','status'}))
        timestamp(e['at'])
        require(e['status'] in (('done','keep') if prior=='open' else ('open',)))
        if published:
            if e['by'] == '端末履歴':
                require(not online)
            else:
                require(re.fullmatch(ACTOR, str(e['by'])))
                online = True
        prior = e['status']


def conflict():
    raise BoardError('別の人の更新または接続の変更があります。最新の一覧を取得して確認してください。', 409)


def blob(url, token, payload=None, tag=None):
    headers = {'Authorization':'Bearer '+token, 'x-ms-version':'2021-06-08'}
    if payload is not None:
        headers.update({'Content-Type':'application/json','x-ms-blob-type':'BlockBlob'})
        headers.update({'If-Match':tag} if tag else {'If-None-Match':'*'})
    with requests.request('GET' if payload is None else 'PUT', url, headers=headers, data=payload,
                          allow_redirects=False, stream=True, timeout=(6,15)) as res:
        if res.status_code in (401,403):
            raise BoardError('OneLake の読み取り・書き込み権限とサインインを確認してください。', res.status_code)
        if res.status_code in (409,412):
            conflict()
        if payload is None and res.status_code == 404 and res.headers.get('x-ms-error-code') == 'BlobNotFound':
            return [], None
        if payload is not None and res.status_code == 201:
            return
        if payload is not None or res.status_code != 200 or not res.headers.get('ETag'):
            raise BoardError('OneLake の保存先と容量を確認してください。',502)
        raw = bytearray()
        for block in res.iter_content(32768):
            raw.extend(block)
            require(len(raw) <= LIMIT)
        return json.loads(raw), res.headers['ETag']


def exchange(token, actor, body):
    if not actor:
        raise BoardError('本人の確認が必要です。OneLake に再接続してください。',401)
    require(isinstance(body,dict) and set(body) in (
        {'group'}, {'group','revision','entry'}, {'group','revision','id','status'}))
    group = body['group']
    require(isinstance(group,str) and re.fullmatch(r'[a-z0-9_-]{3,40}', group))
    config = json.loads(SETTINGS.read_text())
    base = root(config).split('/Tables/')[0].replace('.dfs.','.blob.')
    url = base+'/Files/stocklens_cycle/tasks/proposals-v1-'+digest(group)+'.json'

    def read():
        rows, tag = blob(url,token)
        require(isinstance(rows,list))
        for item in rows:
            validate(item,True)
        require(len({x['id'] for x in rows})==len(rows))
        return rows, tag, digest(url+'|'+actor+'|'+(tag or 'empty'))

    rows, tag, revision = read()
    if 'revision' in body:
        if body['revision'] != revision:
            conflict()
        now = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
        if 'entry' in body:
            entry = body['entry']
            validate(entry,False)
            if any(x['id']==entry['id'] for x in rows):
                conflict()
            rows.append(dict(entry, by=actor, sharedAt=now,
                             events=[dict(e,by='端末履歴') for e in entry['events']]))
        else:
            match = next((r for r in rows if r['id']==body['id']),None)
            require(match is not None)
            match['events'].append(dict(at=now,by=actor,status=body['status']))
            validate(match,True)
        data = json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode()
        if len(data)>LIMIT:
            raise BoardError('共有一覧の上限です。別の共有コードで新しい一覧を作成してください。',413)
        blob(url,token,data,tag)
        saved, tag, revision = read()
        if saved != rows:
            conflict()
    return dict(rows=rows,revision=revision,actor=actor,location=config['workspace']+' / '+config['lakehouse'])
