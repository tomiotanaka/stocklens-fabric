"""Loopback-only StockLens viewer. OAuth state and credentials live in memory."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit
from uuid import UUID
from threading import Lock, Thread
import json, time, os, msal
from fabric_sync import ROOT,STORE,SNAP,SCOPE,query_client,sync,SyncError

BASE='http://localhost:8765'
SETTINGS=STORE/'ids.json'
STORE.mkdir(parents=True,exist_ok=True)
os.umask(0o077)
lock=Lock()
client=None
pending=None
bridge_auth=None
def remember_bridge(cfg,result):
    global bridge_auth
    if 'access_token' not in result:
        return False
    bridge_auth=(cfg,result['access_token'],time.monotonic()+max(0,int(result.get('expires_in',300))-60))
    return True
def connected():
    return bool(bridge_auth and bridge_auth[2]>time.monotonic())
status={'busy':False,'message':'','error':''}

def run(config,token,action):
    try:
        query=query_client(config,token)
        def progress(message):
            status.update(message=message)
        if action in ('/analysis','/full-analysis'):
            from cloud_audit import analyze
            report=analyze(query,progress,full=action!='/analysis')
            status.update(analysisAt=report['at'])
        else:
            meta=sync(query,progress)
            status.update(at=meta['at'],analysisAt=None)
    except SyncError as e:
        status.update(error=str(e))
    except Exception as e:
        status.update(error='接続またはデータ形式を確認してください（'+type(e).__name__+'）')
    finally:
        status.update(message='',busy=False)

def start(config,result,action):
    if 'access_token' not in result:
        status.update(error='サインインを完了できませんでした')
        return
    status.update(busy=True,message='接続を確認中',error='')
    Thread(target=run,args=(config,result['access_token'],action),daemon=True).start()

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def reply(self,data=b'',mime='text/plain',code=200,location=None):
        if isinstance(data,str):data=data.encode()
        self.send_response(code)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','same-origin')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'")
        if location:self.send_header('Location',location)
        self.end_headers()
        self.wfile.write(data)
    def jump(self,url='/'):self.reply(code=303,location=url)
    def valid(self):return self.headers.get('Host')=='localhost:8765'
    def bridge_reply(self,cfg,result):
        if not remember_bridge(cfg,result):
            return self.reply('接続できませんでした。元のタブで再試行してください。',code=401)
        self.reply('StockLens と Power BI の接続が完了しました。このタブを閉じて元の画面で照合を開始してください。')
    def import_query(self):
        if not connected():
            return self.reply('先に Microsoft に接続してください。',code=401)
        if self.headers.get_content_type()!='application/json':
            return self.reply(code=415)
        try:
            from import_bridge import execute
            length=int(self.headers.get('Content-Length','0'))
            if not 0<length<=262144:return self.reply(code=413)
            rows=json.loads(self.rfile.read(length))
            cfg,token,_=bridge_auth
            return self.reply(json.dumps(execute(rows,query_client(cfg,token))),'application/json')
        except SyncError as exc:
            return self.reply(str(exc),code=422)
        except Exception:
            return self.reply('Fabricの応答を確認できません。接続またはデータを確認してください。',code=502)
    def do_GET(self):
        if not self.valid():return self.reply(code=403)
        path=urlsplit(self.path).path
        if path=='/setup' and not SETTINGS.exists():
            fields=''.join(f'<p><label>{n} <input name="{n}" required size="40"></label></p>' for n in ('client','tenant','workspace','model'))
            return self.reply('<title>StockLens 初期設定</title><h1>StockLens 初期設定</h1><form method="post" action="/setup" autocomplete="off">'+fields+'<button>接続先を保存</button></form>','text/html')
        if path=='/':
            if not SETTINGS.exists():return self.jump('/setup')
            page=ROOT/'preview'/'index.html'
            return self.reply(page.read_bytes(),'text/html')
        if path=='/api/connection':return self.reply(json.dumps({'ready':connected()}),'application/json')
        if path=='/api/status':
            return self.reply(json.dumps(dict(status,available=SNAP.exists())),'application/json')
        if path=='/api/data' and SNAP.exists():
            return self.reply(SNAP.read_bytes(),'application/json')
        return self.reply(code=404)
    def do_POST(self):
        global pending,client
        if not self.valid():return self.reply(code=403)
        if self.path!='/callback' and self.headers.get('Origin')!=BASE:return self.reply(code=403)
        if self.path=='/api/import-check':return self.import_query()
        if self.path=='/api/disconnect':
            global bridge_auth
            bridge_auth=None
            return self.reply('OK')
        length=int(self.headers.get('Content-Length','0'))
        if not 0<=length<32768:return self.reply(code=400)
        args={k:v[0] for k,v in parse_qs(self.rfile.read(length).decode()).items()}
        with lock:
            try:
                if self.path=='/setup' and not SETTINGS.exists():
                    config={k:str(UUID(args[k])) for k in ('client','tenant','workspace','model')}
                    with SETTINGS.open('x') as f:json.dump(config,f)
                    return self.jump()
                if status['busy']:return self.jump()
                cfg=json.loads(SETTINGS.read_text())
                if self.path in ('/sync','/analysis','/full-analysis','/connect'):
                    if not client:
                        client=msal.PublicClientApplication(cfg['client'],authority='https://login.microsoftonline.com/'+cfg['tenant'],
                            exclude_scopes=['offline_access'],timeout=15,enable_pii_log=False)
                    accounts=client.get_accounts()
                    cached=client.acquire_token_silent(SCOPE,account=accounts[0]) if len(accounts)==1 else None
                    if cached and cached.get('access_token'):
                        if self.path=='/connect':return self.bridge_reply(cfg,cached)
                        start(cfg,cached,self.path)
                        return self.jump()
                    flow=client.initiate_auth_code_flow(SCOPE,redirect_uri=BASE+'/callback',response_mode='form_post',prompt='select_account')
                    pending=(time.monotonic(),flow,self.path)
                    return self.jump(flow['auth_uri'])
                if self.path=='/callback':
                    if not pending or time.monotonic()-pending[0]>600 or args.get('state')!=pending[1]['state']:
                        return self.reply('認証期限切れです。ダッシュボードから再度お試しください。',code=400)
                    flow,action=pending[1:];pending=None
                    result=client.acquire_token_by_auth_code_flow(flow,args,scopes=SCOPE)
                    if action=='/connect':return self.bridge_reply(cfg,result)
                    start(cfg,result,action)
                    return self.jump()
                return self.reply(code=404)
            except Exception as e:
                status.update(error='認証設定を確認してください（'+type(e).__name__+'）')
                return self.jump()
if __name__=='__main__':
    ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()
