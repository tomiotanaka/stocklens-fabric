import unittest
from proof import cases, expression, execute
from fabric_sync import SyncError

class ProofTest(unittest.TestCase):
    def test_synthetic_cases_and_response_shape(self):
        rows=[]
        for i,t,left,right,a,b in cases():
            src=left==-(a+b)
            both=src and right==a+b
            rows.append(dict(zip(('[idx]','[truth]','[srcOK]','[pairOK]','[soloOK]'),
                                 (i,t,int(src),int(both),int(both and b==0)))))
        self.assertNotIn('/*CASES*/',expression())
        self.assertIn('BLANK()',expression())
        flags=execute(lambda _:rows)
        self.assertEqual([sum(r[j] for r in flags) for j in range(1,5)], [194,255,154,133])
        self.assertEqual([sum(r[j] and not r[1] for r in flags) for j in range(2,5)], [80,8,8])
        for invalid in (rows[1:],rows[::-1],rows[:-1]+[rows[0]],rows[:-1]+[{}]):
            with self.assertRaises(SyncError):
                execute(lambda _:invalid)
