"""Per-transfer optimistic writes, restricted to the synthetic StockLens fixture."""
from contextlib import closing
from email.utils import formatdate
from hashlib import sha256
import json
import re
import sqlite3
import requests
from fabric_sync import STORE
from review_bridge import DOCS

SCOPE = ['https://storage.azure.com/user_impersonation']
STORAGE_DOMAIN = 'blob.core.windows.net'
CONTAINER = 'stocklens-review-lab'
START = [0, 0, 0]
MAX_VERSION = 2_147_483_647


class ReviewError(Exception):
    def __init__(self, reason, status=400):
        super().__init__(reason)
        self.status = status


def require(ok, reason='架空伝票の月・番号・判定を確認してください。'):
    if not ok:
        raise ReviewError(reason)


def valid(mark):
    if type(mark) is not list or len(mark) != 3 or any(type(n) is not int for n in mark):
        return False
    s, r, a = mark
    return (mark == START or mark == [4, 0, 5] or
            (0 <= a <= 4 and ((s == 1 and r == 0) or (s in (2, 3) and 1 <= r <= 4))))


def record(payload, backend):
    require(type(payload) is list and len(payload) in (2, 4))
    m, n = payload[:2]
    require(type(m) is int and type(n) is int and 1 <= n <= len(DOCS))
    doc = DOCS[n - 1]
    require(doc[0] == m and doc[5] != doc[6])
    digest = sha256(json.dumps(doc).encode()).hexdigest()
    key = f'v1-{m}-{n}-{digest}'
    if len(payload) == 4:
        version, mark = payload[2:]
        require(type(version) is int and 0 <= version < MAX_VERSION and valid(mark))
    current, tag = backend.read(key)
    require(type(current) is list and len(current) == 2 and type(current[0]) is int
            and 0 <= current[0] <= MAX_VERSION and valid(current[1])
            and ((tag is None and current == [0, START]) or (tag is not None and current[0] > 0)),
            '保存済みのデータが不正です。更新を中止しました。')
    if len(payload) == 2:
        return current
    if version != current[0]:
        raise conflict()
    if mark == current[1]:
        return current
    # A cleared verdict still has a revision. Old readers cannot resurrect a cleared value.
    result = [version + 1, mark]
    backend.write(key, tag, result)
    return result


def conflict():
    return ReviewError('別の担当者が更新しました。保存を止めました。共有結果を再取得して原票を確認してください。', 409)


class LocalLab:
    def __init__(self, path=STORE / 'review-lab.db'):
        self.path = path

    def read(self, key):
        with closing(sqlite3.connect(self.path)) as db:
            db.execute('CREATE TABLE IF NOT EXISTS lab (doc TEXT PRIMARY KEY, value TEXT NOT NULL)')
            row = db.execute('SELECT value FROM lab WHERE doc=?', (key,)).fetchone()
            return (json.loads(row[0]), row[0]) if row else ([0, START], None)

    def write(self, key, tag, value):
        with closing(sqlite3.connect(self.path)) as db, db:
            text = json.dumps(value)
            if tag is None:
                cursor = db.execute('INSERT OR IGNORE INTO lab VALUES (?, ?)', (key, text))
            else:
                cursor = db.execute('UPDATE lab SET value=? WHERE doc=? AND value=?', (text, key, tag))
            if cursor.rowcount != 1:
                raise conflict()


class Blob:
    def __init__(self, account, token):
        require(type(account) is str and re.fullmatch('[a-z0-9]{3,24}', account),
                '専用ストレージの接続設定を確認してください。')
        self.base = f'https://{account}.{STORAGE_DOMAIN}/{CONTAINER}/'
        self.headers = {'Authorization': 'Bearer ' + token, 'x-ms-version': '2023-11-03'}

    def request(self, method, key, headers, data=None):
        response = requests.request(method, self.base + key + '.json', headers={**self.headers, **headers,
                                             'x-ms-date': formatdate(usegmt=True)},
                                    data=data, timeout=(5, 12), allow_redirects=False)
        if response.status_code in (409, 412):
            raise conflict()
        if response.status_code in (401, 403):
            raise ReviewError('Azure の接続期限とコンテナーの読み書き権限を確認してください。', 403)
        return response

    def read(self, key):
        response = self.request('GET', key, {})
        if response.status_code == 404 and response.headers.get('x-ms-error-code') == 'BlobNotFound':
            return [0, START], None
        tag = response.headers.get('ETag', '')
        require(response.status_code == 200 and re.fullmatch(r'"[A-Za-z0-9]+"', tag)
                and len(response.content) < 128, '共有結果を取得できません。保存先を確認してください。')
        return response.json(), tag

    def write(self, key, tag, value):
        headers = {'If-Match': tag} if tag else {'If-None-Match': '*'}
        headers.update({'Content-Type': 'application/json', 'x-ms-blob-type': 'BlockBlob'})
        response = self.request('PUT', key, headers, json.dumps(value).encode())
        require(response.status_code == 201, '保存の成否が不明です。共有結果を再取得してください。')
