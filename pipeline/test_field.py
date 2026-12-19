from unittest import TestCase
from unittest.mock import patch,MagicMock
from hashlib import sha256
import io,json
from field_csv import encode_csv,decode_csv
from field_send import queue
from flex_spark import unpack
from delta_read import DeltaError

raw='[1,[[0,1,1,-11],[0,2,1,0]],[[0,1,1,1,2,-11,2]]]'
key=sha256(raw.encode()).hexdigest()

class FieldTest(TestCase):
    def test_csv(self):
        body=encode_csv(raw)
        self.assertEqual(decode_csv(body,key),raw)
        self.assertEqual(unpack(decode_csv(body,key),key),tuple(json.loads(raw)[1:]))
        for bad in [body+'\n',body.replace('-11','-1'),body.replace('period','date'),body.replace('-11','=1'),body+body]:
            self.assertRaises(ValueError,decode_csv,bad,key)
        duplicate=raw.replace('[0,2,1,0]','[0,1,1,0]')
        self.assertRaises(ValueError,queue,'',duplicate)
    @patch('field_send.SETTINGS')
    @patch('field_send.requests.get')
    @patch('field_send.requests.put')
    def test_no_overwrite(self,put,get,settings):
        settings.read_text.return_value='{"workspace":"Trial","lakehouse":"Sample"}'
        put.return_value.status_code=412
        result=MagicMock(status_code=200,raw=io.BytesIO(encode_csv(raw).encode()))
        get.return_value.__enter__.return_value=result
        self.assertFalse(queue('',raw)['created'])
        self.assertEqual(put.call_args.kwargs['headers']['If-None-Match'],'*')
        self.assertTrue(put.call_args.args[0].endswith('/Files/stocklens_field/incoming/'+key+'.csv'))
        result.raw=io.BytesIO(b'wrong input')
        self.assertRaises(DeltaError,queue,'',raw)

    def test_sql_agrees_with_dashboard(self):
        import duckdb, subprocess
        from pathlib import Path
        from field_bench import field_cases,FIELD_SQL
        cases=list(field_cases())
        with duckdb.connect() as db:
            db.execute("CREATE TABLE field_cases AS SELECT unnest(?) pct, unnest(?) moved, unnest(?) n, unnest(?) pages, unnest(?) src, unnest(?) dst", list(map(list,zip(*cases))))
            rows=[list(r) for r in db.execute(FIELD_SQL).fetchall()]
        program="""import {simulate} from './src/field.js'
const out=[]
for (const pct of [1,5,20]) for (const omit of [0,1]){
 const s=simulate(pct,Boolean(omit))
 s.counts.forEach((x,i)=>out.push([pct,omit,i+1,100000,s.moves,s.missing,x.picked,x.docs,x.miss,x.falseAlarm]))
}
console.log(JSON.stringify(out))"""
        dashboard=json.loads(subprocess.check_output(['node','--input-type=module','-e',program],cwd=Path(__file__).resolve().parents[1]))
        self.assertEqual(rows,dashboard)
