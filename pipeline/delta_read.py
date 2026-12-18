"""Read only the immutable v0, unpartitioned synthetic Fabric lab tables over OneLake DFS."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import quote
import json
import re
import threading
import time

import duckdb
import requests
from fabric_sync import STORE

SETTINGS = STORE / 'onelake.json'
SPECS = {
    'monthly': ('period branch items affected net gross', 'period,branch', 6000,
                '19fafad8e7b97c8c53aaa72ee156de5f95b437c765cc268a518cae448b2f59a3'),
    'top30': ('sku occurrences sites months net', 'occurrences DESC,sites DESC,months DESC,code', 30,
              '246f0d87d227da772b8014b5ac63d39e914f729937999223dc7a91ed3e87f03c'),
    'controls': ('shift hits tested', 'shift', 60,
                 '1edee63f2190cbbd5979d0e90d5423daae0d7a8e6e95b79a17c725710c762c69'),
    'scores': ('rate method k added total_hits examinedDocs first_hit firstDocs found lost miss otherGained otherLost spent spentEligible unique_hits',
               'rate,method,k', 175, 'af631740927534d9b1c1cd17e94adb6686fcf66c0b31e03431ba9e2124f0b289'),
}

class DeltaError(Exception):
    pass

def require(ok, message='想定外のDelta形式です。初回作成時の検証用4表を指定してください。'):
    if not ok:
        raise DeltaError(message)

def root(cfg):
    def segment(key):
        name = cfg.get(key)
        require(isinstance(name,str) and re.fullmatch(r'[\w -]{1,128}',name) and name.strip()==name,
                'OneLake の接続先設定を確認してください。')
        return quote(name, safe='')
    schema = segment('schema')+'/' if cfg.get('schema') else ''
    return ('https://onelake.dfs.fabric.microsoft.com/'+segment('workspace')+'/'+
            segment('lakehouse')+'.Lakehouse/Tables/'+schema+'sl_lab_v1_')

def reader(token, prefix):
    local = threading.local()
    def get(path, missing=False):
        if not hasattr(local,'session'):
            local.session = requests.Session()
        headers = {'Authorization':'Bearer '+token,'x-ms-version':'2021-06-08'}
        with local.session.get(prefix+path,headers=headers,timeout=(8,25),
                               stream=True,allow_redirects=False) as r:
            if missing and r.status_code==404 and r.headers.get('x-ms-error-code')=='PathNotFound':
                return None
            require(r.status_code==200, 'OneLake の読み取りに失敗しました（HTTP %d）。接続と権限を確認してください。'%r.status_code)
            buf = bytearray()
            for block in r.iter_content(65536):
                buf.extend(block)
                require(len(buf)<=4*1024**2)
            return bytes(buf)
    return get

def files(payload):
    parts = {}
    protocol = metadata = False
    for line in payload.splitlines():
        action = json.loads(line)
        require(len(action)==1)
        kind, item = next(iter(action.items()))
        if kind=='add':
            name = item['path']
            require(re.fullmatch(r'part-[A-Za-z0-9_.-]+\.parquet',name)
                    and name not in parts and not item.get('partitionValues')
                    and 'deletionVector' not in item and 0<item['size']<=4*1024**2)
            parts[name] = item['size']
        elif kind=='protocol':
            require(not protocol and item['minReaderVersion'] in (1,3)
                    and set(item.get('readerFeatures',[])) <= {'deletionVectors'})
            protocol = True
        elif kind=='metaData':
            require(not metadata and not item['partitionColumns'] and item['format']['provider']=='parquet'
                    and item.get('configuration',{}).get('delta.columnMapping.mode','none')=='none')
            metadata = True
        else:
            require(kind in ('commitInfo','txn'))
    require(protocol and metadata and 0<len(parts)<=256 and sum(parts.values())<=16*1024**2)
    return parts

def verify(key, rows):
    fields, _, count, expected = SPECS[key]
    require(len(rows)==count and all(len(row)==len(fields.split()) for row in rows))
    data=rows
    if key=='controls':
        require(all(row[0]==n and row[2]==10157 for n,row in enumerate(rows)))
        data=[row[1] for row in rows]
    digest=sha256(json.dumps(data,separators=(',',':')).encode()).hexdigest()
    require(digest==expected,key+' の検算が一致しません。表示データは更新しません。')
    return digest

def read_snapshot(get):
    started=time.monotonic()
    def initial(key):
        prefix=key+'/_delta_log/'
        parts=files(get(prefix+'00000000000000000000.json'))
        unchanged(key)
        return key,parts
    def unchanged(key):
        require(get(key+'/_delta_log/00000000000000000001.json',True) is None,
                '検証用の表が更新されています。初版以外は読み込みません。')
    with TemporaryDirectory() as folder, ThreadPoolExecutor(max_workers=6) as pool:
        parts=dict(pool.map(initial,SPECS))
        def download(task):
            key,name,size=task
            raw=get(key+'/'+name)
            require(len(raw)==size)
            (Path(folder)/key/name).write_bytes(raw)
        for key in parts:
            (Path(folder)/key).mkdir()
        list(pool.map(download,[(key,n,s) for key,items in parts.items() for n,s in items.items()]))
        tables={}
        hashes={}
        with duckdb.connect(config={'threads':2,'memory_limit':'256MB'}) as con:
            for key,(columns,order,count,_) in SPECS.items():
                names=','.join('"'+col+'"' for col in columns.split())
                sql=f'SELECT {names} FROM read_parquet(?) ORDER BY {order} LIMIT {count+1}'
                rows=con.execute(sql,[str(Path(folder)/key/'*.parquet')]).fetchall()
                hashes[key]=verify(key,rows)
                tables[key]=rows
        list(pool.map(unchanged,SPECS))
    return dict(at=datetime.now(timezone.utc).isoformat(timespec='seconds'),
                elapsedMs=round((time.monotonic()-started)*1000),version=0,
                tables=tables,hashes=hashes,files={k:len(v) for k,v in parts.items()})

def fetch(token):
    if not SETTINGS.is_file():
        raise DeltaError('先に onelake.json で検証環境を指定してください。')
    return read_snapshot(reader(token,root(json.loads(SETTINGS.read_text()))))
