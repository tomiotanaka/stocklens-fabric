"""Rebuild the append feed offline and exercise the numeric workflow."""
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch,Mock
import duckdb
from cycle_store import CycleError, board_request, months, replay, valid_batch
from delta_read import DeltaError

ROOT=Path(__file__).resolve().parents[1]
BATCHES=json.loads((ROOT/'src/cycleRecord.json').read_text())
def log(v):
    return '_delta_log/%020d.json'%v

def serialize(batch):
    m,rows,previous,digest=batch
    return m,json.dumps([m,rows,previous],separators=(',',':')),digest

class CycleTest(unittest.TestCase):
    def test_conditional_save_conflicts(self):
        with patch('cycle_store.requests.request',return_value=Mock(status_code=412)) as put:
            for tag in [None,'old']:
                with self.assertRaises(CycleError) as err:
                    board_request('unused','',b'[]',tag)
                self.assertEqual(err.exception.code,409)
                headers=put.call_args.kwargs['headers']
                self.assertEqual(headers['If-Match' if tag else 'If-None-Match'],tag or '*')

    def test_events(self):
        def complete(i):
            return [[58,i,1,0,0],[58,i,1,1,0],[58,i,1,1,1]]
        saved=complete(70811)
        recheck=[*saved[-1],1]
        self.assertEqual(replay(BATCHES,saved+[recheck])[58,70811],recheck)
        zero=complete(69661)
        for events in [saved+[recheck,recheck],zero+[[*zero[-1],1]],saved[1:],
                       [saved[0],saved[0]],saved[:1]+[[58,70811,2,1,0]],
                       [[58,70811,True,0,0]],[[58,1,1,0,0]],[[58,70811,4,0,0]]]:
            with self.assertRaises(CycleError):
                replay(BATCHES,events)
        with self.assertRaises(CycleError):
            replay(BATCHES[:2],saved+[recheck])

    def test_digest_and_follow(self):
        m,body,h=serialize(BATCHES[0])
        for altered in [(m,body+' ',h),(m,body+' ',sha256((body+' ').encode()).hexdigest()),(m+1,body,h)]:
            with self.assertRaises(CycleError):
                valid_batch(0,altered,[])
        with self.assertRaises(CycleError):
            valid_batch(1,serialize(BATCHES[1]),BATCHES[0][1][::-1])

    def test_delta_replay(self):
        data={}
        with TemporaryDirectory() as folder,duckdb.connect() as db:
            for v,batch in enumerate(BATCHES):
                name=f'part-{v}.parquet'
                path=Path(folder)/name
                db.execute('COPY (SELECT ? AS period, ? AS payload, ? AS digest) TO ? (FORMAT PARQUET)',
                           [*serialize(batch),str(path)])
                data[name]=path.read_bytes()
                actions=[] if v else [{'protocol':{'minReaderVersion':1}},
                    {'metaData':{'partitionColumns':[],'format':{'provider':'parquet'}}}]
                actions.append({'add':{'path':name,'size':len(data[name])}})
                data[log(v)]='\n'.join(map(json.dumps,actions)).encode()
        def read(store):
            return months(lambda name,optional=False:store.get(name) if optional else store[name])
        self.assertEqual(read(data),BATCHES)
        for key,value in [(log(1),None),(log(2),b'{"remove":{}}'),(log(2),data[log(1)]),
                          ('part-2.parquet',b'truncated'),(log(3),b'{"protocol":{}}')]:
            with self.assertRaises((CycleError,DeltaError)):
                read({**data,key:value})

if __name__=='__main__':
    unittest.main()
