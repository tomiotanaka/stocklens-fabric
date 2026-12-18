from pathlib import Path
from hashlib import sha256
import json
from unittest import TestCase
from unittest.mock import patch
from priority import reference, fingerprint
from cycle_store import verified_priority,CycleError

batches=json.loads((Path(__file__).resolve().parents[1]/'src/cycleRecord.json').read_text())
events=[[m,i,1,c,a] for m,i in [(58,70811),(59,72012)] for c,a in [(0,0),(1,0),(1,1)]]

class PriorityTest(TestCase):
    def test_order(self):
        self.assertEqual(reference(batches,events)[0],[1,2,2,0,1,0,23])
        self.assertEqual(reference(batches,[])[22][0],1)
        self.assertEqual(reference(batches,events+[[58,70811,1,1,1,1]]),reference(batches,[]))
        self.assertNotEqual(fingerprint(batches,events),fingerprint(batches,events[:-1]))
        self.assertNotEqual(fingerprint(batches,events),fingerprint(batches[:-1],events))

    @patch('cycle_store.board_request')
    def test_published_snapshot(self,storage):
        key=fingerprint(batches,events)
        snapshot=dict(version=1,key=key,asOf=60,rows=reference(batches,events))
        self.assertEqual(sha256(json.dumps(snapshot,separators=(',',':')).encode()).hexdigest()[:16],'69aec358a23922ce')
        def read():
            return verified_priority('','synthetic/board.json',batches,events)['status']
        storage.return_value=(snapshot,'present')
        self.assertEqual(read(),'verified')
        storage.assert_called_once_with('synthetic/rank-v1-'+key+'.json','')
        for field,wrong in [('asOf',59),('key','wrong'),('rows',snapshot['rows'][1:]),('version',True)]:
            storage.return_value=({**snapshot,field:wrong},'present')
            self.assertEqual(read(),'unavailable')
        storage.return_value=([],None)
        self.assertEqual(read(),'pending')
        storage.side_effect=CycleError('unavailable')
        self.assertEqual(read(),'unavailable')
