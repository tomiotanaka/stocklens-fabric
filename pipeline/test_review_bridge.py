import unittest
from review_bridge import prepare,execute,FIELDS
from fabric_sync import SyncError

class ReviewTests(unittest.TestCase):
    def test_invalid(self):
        for x in ([],[60,[]],[True,[]],[59,[[1,1]]],[58,[[72012,2]]],[59,[[72012,True]]],
                  [59,[[72012,0]]],[59,[[72012,3]]*2],[59,[[72012,'1);']]]):
            with self.assertRaises(SyncError):
                prepare(x)
    def test_projection(self):
        payload=[59,[[72012,2]]]
        ids,marks,dax=prepare(payload)
        self.assertEqual(len(ids),171)
        self.assertIn('{72012,2}',dax)
        self.assertNotIn('>=59',prepare([12,[]])[2])
        response=[dict(zip(['['+k+']' for k in FIELDS],[n,0,0,0,0,0,marks.get(n,0),0])) for n in ids]
        self.assertEqual(len(execute(payload,lambda q:response)),171)
        for r in [response[:-1],response[::-1],response+[response[0]]]:
            with self.assertRaises(SyncError):
                execute(payload,lambda q:r)
