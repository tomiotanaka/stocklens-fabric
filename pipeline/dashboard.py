"""Loopback-only StockLens viewer. OAuth state and credentials live in memory."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit
from uuid import UUID
from threading import Lock, Thread
import json, time, os, msal
from fabric_sync import ROOT,STORE,SNAP,SCOPE,query_client,sync,SyncError

from review_store import Blob, LocalLab, ReviewError, record, SCOPE as BLOB_SCOPE

LAB_SETTINGS = STORE / 'review-storage.json'
storage_auth = None
delta_auth = None
delta_lock = Lock()


def storage_account():
    try:
        account = json.loads(LAB_SETTINGS.read_text())['account']
        Blob(account, '')
        return account
    except (OSError, KeyError, TypeError, ValueError, ReviewError):
        return None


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
    def storage_reply(self, result, account):
        global storage_auth
        if not account or storage_account() != account or not result.get('access_token'):
            return self.reply('共有先に接続できません。設定と権限を確認してください。', code=401)
        storage_auth = (account, result['access_token'],
                        time.monotonic() + max(0, int(result.get('expires_in', 300)) - 60))
        return self.reply('共有先に接続しました。元の画面で「共有結果を取得」を押してください。')

    def delta_reply(self, result):
        global delta_auth
        if not result.get('access_token'):
            return self.reply('OneLake に接続できません。', code=401)
        from proposal_store import identity
        actor=identity(result.get('id_token_claims') or {})
        delta_auth = (result['access_token'], time.monotonic()+max(0,int(result.get('expires_in',300))-60),actor)
        return self.reply('OneLake に接続しました。元の画面に戻り、「共有一覧を開く」「共有を開始」または「4表を更新」を押してください。')

    def delta_read(self,flex=False,send=False):
        auth = delta_auth
        if not auth or auth[1] <= time.monotonic():
            return self.reply('OneLake に接続してください。',code=401)
        if not delta_lock.acquire(False):
            return self.reply('取得中です。',code=409)
        try:
            from delta_read import fetch, DeltaError
            try:
                if send:
                    from field_send import queue
                    size=int(self.headers.get('Content-Length','0'))
                    if not 0<size<=4000000 or self.headers.get_content_type()!='application/json' or self.headers.get('X-StockLens')!='send-csv':
                        return self.reply(code=400)
                    result=queue(auth[0],self.rfile.read(size).decode('ascii'))
                elif flex:
                    import flex_read
                    size=int(self.headers.get('Content-Length','0'))
                    if size!=64 or self.headers.get_content_type()!='text/plain':
                        return self.reply(code=400)
                    result=flex_read.fetch(auth[0],self.rfile.read(size).decode('ascii'))
                else:
                    result = fetch(auth[0])
                if delta_auth is not auth:
                    return self.reply('接続が解除されました。',code=401)
                return self.reply(json.dumps(result,separators=(',',':')),'application/json')
            except DeltaError as exc:
                return self.reply(str(exc),code=422)
        except Exception:
            return self.reply('OneLake での取得または検算に失敗しました。',code=502)
        finally:
            delta_lock.release()

    def proposals(self):
        from proposal_store import exchange, BoardError
        auth = delta_auth
        if not auth or auth[1]<=time.monotonic():
            return self.reply('OneLake に接続してから、共有一覧を開いてください。',code=401)
        if self.headers.get_content_type()!='application/json':
            return self.reply(code=415)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=65536:return self.reply(code=413)
            result=exchange(auth[0],auth[2],json.loads(self.rfile.read(size)))
            if delta_auth is not auth:return self.reply('接続が変わりました。再取得してください。',code=401)
            return self.reply(json.dumps(result,ensure_ascii=False,separators=(',',':')),'application/json')
        except BoardError as exc:
            return self.reply(str(exc),code=exc.status)
        except Exception:
            return self.reply('保存状態を確認できません。接続を確認して一覧を再取得してください。',code=502)

    def cycle(self):
        auth = delta_auth
        if not auth or auth[1]<=time.monotonic():
            return self.reply('OneLake に接続してください。',code=401)
        if self.headers.get_content_type()!='application/json':
            return self.reply(code=415)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=512:return self.reply(code=413)
            body=json.loads(self.rfile.read(size))
            from cycle_store import exchange, CycleError
            try:
                result=exchange(auth[0],body)
                if delta_auth is not auth:return self.reply('再接続してください。',code=401)
                return self.reply(json.dumps(result,separators=(',',':')),'application/json')
            except CycleError as exc:
                return self.reply(str(exc),code=exc.code)
        except Exception:
            return self.reply('月次データと確認履歴を再取得してください。',code=502)

    def shared_review(self):
        if self.headers.get_content_type() != 'application/json':
            return self.reply(code=415)
        try:
            size = int(self.headers.get('Content-Length', 0))
            if not 0 < size <= 128:
                return self.reply(code=413)
            args = json.loads(self.rfile.read(size))
            if self.path == '/api/review-lab':
                store = LocalLab()
            else:
                auth = storage_auth
                if not auth or auth[2] <= time.monotonic() or auth[0] != storage_account():
                    return self.reply('先に Azure 共有に接続してください。', code=401)
                store = Blob(auth[0], auth[1])
            return self.reply(json.dumps(record(args, store)), 'application/json')
        except ReviewError as e:
            return self.reply(str(e), code=e.status)
        except Exception:
            return self.reply('通信または保存先を確認し、共有結果を再取得してください。', code=502)

    def import_query(self):
        if not connected():
            return self.reply('先に Microsoft に接続してください。',code=401)
        if self.headers.get_content_type()!='application/json':
            return self.reply(code=415)
        try:
            if self.path=="/api/swap-check":
                from swap_bridge import execute
            elif self.path=="/api/review-check":
                from review_bridge import execute
            else:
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
            labels={'client':'アプリケーション（クライアント）ID','tenant':'ディレクトリ（テナント）ID',
                    'workspace':'Power BI ワークスペースID','model':'セマンティックモデルID'}
            fields=''.join(f'<label>{label} <small>{name}</small><input name="{name}" required maxlength="36" pattern="[0-9a-fA-F]{{8}}-([0-9a-fA-F]{{4}}-){{3}}[0-9a-fA-F]{{12}}" title="ハイフンを含む36文字のID"></label>' for name,label in labels.items())
            return self.reply("""<!doctype html><html lang="ja"><meta name="viewport" content="width=device-width,initial-scale=1">
                <title>StockLens 初期設定</title><style>
                body{font:16px/1.65 system-ui;color:#193653;max-width:35rem;margin:4vh auto;padding:0 20px}
                h1{font-size:24px}label{display:block;margin:14px 0;font-weight:600}
                input,button{box-sizing:border-box;font:inherit;padding:8px 12px;border-radius:8px;border:1px solid #a8bcd1}
                input{display:block;width:100%}button{color:white;background:#1544ab}small{color:#496889}</style>
                <h1>StockLens｜Power BI に接続</h1>
                <p>自社の管理者が許可した環境を指定します。パスワードやシークレットは入力しないでください。</p>
                <details><summary>4つのIDの確認方法</summary>
                <p>Entra の「アプリの登録」で本人用アプリの概要から上の2つを取得します。戻り先は http://localhost:8765/callback です。</p>
                <p>Power BI で対象のモデルを開き、URL の groups/ と datasets/ の直後にある各36文字を使います。読み取り・ビルド権限と Execute Queries の許可が必要です。</p></details>
                <form method="post" action="/setup" autocomplete="off">"""+fields+"""
                <p>この端末に4つのIDを保存します。取り込み照合だけなら、実験用の明細と伝票は不要です。認証は次の画面から行います。</p>
                <button>接続先を保存</button></form></html>""",'text/html')
        if path=='/':
            if not SETTINGS.exists():return self.jump('/setup')
            page=ROOT/'preview'/'index.html'
            return self.reply(page.read_bytes(),'text/html')
        if path=='/api/review-config':
            return self.reply(json.dumps({'configured': bool(storage_account())}), 'application/json')
        if path=='/api/connection':return self.reply(json.dumps({'ready':connected()}),'application/json')
        if path=='/api/status':
            return self.reply(json.dumps(dict(status,available=SNAP.exists())),'application/json')
        if path=='/api/data' and SNAP.exists():
            return self.reply(SNAP.read_bytes(),'application/json')
        return self.reply(code=404)
    def do_POST(self):
        global pending,client,storage_auth,bridge_auth,delta_auth
        if not self.valid():return self.reply(code=403)
        if self.path!='/callback' and self.headers.get('Origin')!=BASE:return self.reply(code=403)
        if self.path in ('/api/five','/api/proof'):
            if not connected():return self.reply('Power BI に接続してください。',code=401)
            session=bridge_auth
            try:
                if self.path=='/api/proof':
                    from proof import execute
                else:
                    from five import execute
                result=execute(query_client(*session[:2]))
                if bridge_auth is not session:return self.reply('接続が変更されました。',code=401)
                return self.reply(json.dumps(result),'application/json')
            except SyncError as exc:return self.reply(str(exc),code=422)
            except Exception:return self.reply('照合結果を取得できません。',code=502)
        if self.path=='/api/proposals':return self.proposals()
        if self.path=='/api/cycle':return self.cycle()
        if self.path=='/api/field-send':return self.delta_read(send=True)
        if self.path=='/api/flex':return self.delta_read(flex=True)
        if self.path=='/api/delta':return self.delta_read()
        if self.path=='/api/delta-disconnect':
            with lock:
                delta_auth=None
                if pending and pending[2]=='/connect-delta':pending=None
                client=None
            return self.reply('OK')
        if self.path in ('/api/import-check','/api/review-check','/api/swap-check'):return self.import_query()
        if self.path in ('/api/review-lab', '/api/review-blob'):
            return self.shared_review()
        if self.path in ('/api/disconnect', '/api/storage-disconnect'):
            with lock:
                storage_auth = None
                if self.path == '/api/disconnect':
                    bridge_auth = None
                    delta_auth = None
                client = pending = None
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
                if self.path in ('/sync','/analysis','/full-analysis','/connect','/connect-storage','/connect-delta'):
                    storage = self.path == '/connect-storage'
                    account = storage_account() if storage else None
                    if storage and not account:
                        return self.reply('非公開の専用ストレージの設定が必要です。', code=400)
                    scopes = BLOB_SCOPE if storage or self.path=='/connect-delta' else SCOPE
                    if not client:
                        client=msal.PublicClientApplication(cfg['client'],authority='https://login.microsoftonline.com/'+cfg['tenant'],
                            exclude_scopes=['offline_access'],timeout=15,enable_pii_log=False)
                    accounts=client.get_accounts()
                    cached=client.acquire_token_silent(scopes,account=accounts[0]) if not storage and self.path!="/connect-delta" and len(accounts)==1 else None
                    if cached and cached.get('access_token'):
                        if self.path=='/connect':return self.bridge_reply(cfg,cached)
                        start(cfg,cached,self.path)
                        return self.jump()
                    flow=client.initiate_auth_code_flow(scopes,redirect_uri=BASE+'/callback',response_mode='form_post',prompt='select_account')
                    pending=(time.monotonic(),flow,self.path,account)
                    return self.jump(flow['auth_uri'])
                if self.path=='/callback':
                    if not pending or time.monotonic()-pending[0]>600 or args.get('state')!=pending[1]['state']:
                        return self.reply('認証期限切れです。ダッシュボードから再度お試しください。',code=400)
                    flow,action,account=pending[1:];pending=None
                    result=client.acquire_token_by_auth_code_flow(flow,args,scopes=BLOB_SCOPE if account or action=='/connect-delta' else SCOPE)
                    if action=='/connect-delta':return self.delta_reply(result)
                    if account:return self.storage_reply(result, account)
                    if action=='/connect':return self.bridge_reply(cfg,result)
                    start(cfg,result,action)
                    return self.jump()
                return self.reply(code=404)
            except Exception as e:
                status.update(error='認証設定を確認してください（'+type(e).__name__+'）')
                return self.jump()
if __name__=='__main__':
    ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()
