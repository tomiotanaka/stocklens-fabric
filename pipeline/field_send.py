"""Write one immutable numeric export. No arbitrary account, folder or table names."""
import hashlib
import json
import requests
from delta_read import SETTINGS, root, require
from field_csv import encode_csv
from flex_spark import unpack

def queue(token,raw):
    key=hashlib.sha256(raw.encode()).hexdigest()
    inv,docs=unpack(raw,key)
    if raw!=json.dumps([1,inv,docs],separators=(',',':')):
        raise ValueError('Noncanonical input')
    data=encode_csv(raw).encode()
    base=root(json.loads(SETTINGS.read_text())).split('/Tables/')[0].replace('.dfs.','.blob.')
    url=base+'/Files/stocklens_field/incoming/'+key+'.csv'
    headers={'Authorization':'Bearer '+token,'x-ms-version':'2021-06-08'}
    r=requests.put(url,data=data,headers={**headers,'Content-Type':'text/csv','x-ms-blob-type':'BlockBlob','If-None-Match':'*'},
                   allow_redirects=False,timeout=(6,20))
    require(r.status_code in (201,409,412),'専用フォルダの書込権限と接続先を確認してください。')
    with requests.get(url,headers=headers,allow_redirects=False,timeout=(6,20),stream=True) as check:
        require(check.status_code==200 and check.raw.read(len(data)+1)==data,'配置内容が一致しません。上書きしません。')
    return {'key':key,'created':r.status_code==201}
