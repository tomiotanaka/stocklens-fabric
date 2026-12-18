from hashlib import sha256
from unittest import TestCase
import json
from tempfile import TemporaryDirectory
from pathlib import Path
import duckdb
from delta_read import DeltaError
from flex_read import read_run
from flex_spark import QUERY,unpack

def pack(inv,docs):
    raw=json.dumps([1,inv,docs],separators=(',',':'))
    return raw,sha256(raw.encode()).hexdigest()

def calculate(inv,docs):
    with duckdb.connect() as db:
        for table,cols,rows in [('flex_inv','period site item qty',inv),('flex_docs','period doc item src dst gap flag',docs)]:
            db.execute('create table '+table+' ('+', '.join(k+' bigint' for k in cols.split())+')')
            db.executemany('insert into '+table+' values ('+','.join('?'*len(rows[0]))+')',rows)
        return db.execute(QUERY+' ORDER BY doc').fetchall()

class Flex(TestCase):
    def test_integrity(self):
        a,b=[[0,1,1,1]],[[0,1,1,1,0,1,0]]
        raw,key=pack(a,b)
        self.assertRaises(ValueError,unpack,raw+' ',key)
        for inv,docs in [(a+a,b),(a,[[1,1,1,1,0,1,0]]),(a,[[0,1,1,1,1,-1,3]]),
                         (a,[[0,1,1,1,0,1,5]]),(a+[[60,2,3,1]],b),(a,[[0,1,1,1,0,True,0]])]:
            self.assertRaises(ValueError,unpack,*pack(inv,docs))

    def test_more_than_2000(self):
        pair=pack([[0,1,1,-2001]],[[0,i+1,1,1,0,-1,0] for i in range(2001)])
        expected=[(0,i+1,1,1,-2,0,1) for i in range(2001)]
        self.assertEqual(calculate(*unpack(*pair)),expected)

    def test_missing_and_real_zero(self):
        inv=[[0,1,1,-4],[0,2,1,4],[1,1,1,0]]
        docs=[[0,1,1,1,2,-4,3]]
        for extra,expected in [([],(-1,0)),([[1,2,1,0]],(0,0)),([[1,2,1,1]],(1,1))]:
            self.assertEqual(calculate(inv+extra,docs)[0][4:6],expected)

    def test_read_immutable_delta(self):
        with TemporaryDirectory() as tmp, duckdb.connect() as db:
            file=Path(tmp)/'part-test.parquet'
            db.execute("COPY (SELECT 0 AS period,1 AS doc,1 AS item,1 AS matched,-2 AS followup,0 AS weight,1 AS position) TO ? (FORMAT PARQUET)",[str(file)])
            buf=file.read_bytes()
        actions=[{'protocol':{'minReaderVersion':1}},{'metaData':{'partitionColumns':[],'format':{'provider':'parquet'}}},
                 {'add':{'path':file.name,'size':len(buf)}}]
        data={'_delta_log/%020d.json'%0:'\n'.join(map(json.dumps,actions)).encode(),file.name:buf}
        def get(path,missing=False):return data.get(path)
        self.assertEqual(read_run('a'*64,get)['rows'],[(0,1,1,1,-2,0,1)])
        data['_delta_log/%020d.json'%1]=b'changed'
        self.assertRaises(DeltaError,read_run,'a'*64,get)
        self.assertRaises(DeltaError,read_run,'../bad',get)
