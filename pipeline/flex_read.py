"""Read a single immutable v0 import run. Never upload source records."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import re
import duckdb
import delta_read
from delta_read import require,files,reader,root
from flex_spark import FIELDS

def read_run(key,get):
    require(isinstance(key,str) and re.fullmatch('[0-9a-f]{64}',key),'入力識別値が不正です。')
    def immutable():
        require(get('_delta_log/00000000000000000001.json',True) is None,'結果が更新されています。初版のみ照合できます。')
    payload=get('_delta_log/00000000000000000000.json',True)
    require(payload,'この入力の結果がありません。出力ファイルを配置し、Flex の完了を確認してください。')
    immutable()
    paths=[]
    with TemporaryDirectory() as tmp,duckdb.connect(config={'threads':2,'memory_limit':'256MB'}) as db:
        for name,size in files(payload).items():
            buf=get(name)
            require(len(buf)==size)
            path=Path(tmp)/name
            path.write_bytes(buf)
            paths.append(str(path))
        rows=db.execute('SELECT '+FIELDS+' FROM read_parquet(?) ORDER BY doc LIMIT 100001',[paths]).fetchall()
        require(0<len(rows)<=100000 and all(r[1]==i and all(type(x)==int and abs(x)<2**53 for x in r) for i,r in enumerate(rows,1)),
                '月次表の行が不正です。')
        immutable()
    return dict(key=key,rows=rows)

def fetch(token,key):
    require(isinstance(key,str) and re.fullmatch('[0-9a-f]{64}',key),'入力識別値が不正です。')
    prefix=root(json.loads(delta_read.SETTINGS.read_text())).removesuffix('sl_lab_v1_')+'sl_flex_'+key+'/'
    return read_run(key,reader(token,prefix))
