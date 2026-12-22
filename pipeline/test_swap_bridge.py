import unittest
from fabric_sync import SyncError
from swap_bridge import prepare,execute

class SwapTests(unittest.TestCase):
    row=[1,-10,10,1,1,10,1,1,1,1,1,1,1,1,1,0,1]
    def test_validate(self):
        for rows in ([],[self.row[:-1]],[self.row]*501,[self.row,self.row],
                     [self.row[:-1]+['secret']],[self.row[:-1]+[2]],[self.row[:-1]+[True]],
                     [[1,-10,10,0]+self.row[4:]]):
            with self.assertRaises(SyncError):
                prepare(rows)
    def test_query(self):
        text=prepare([self.row])
        self.assertNotIn('/*ROWS*/',text)
        self.assertEqual(text.count('{{1,-10,10,1,1,10,'),1)
        self.assertEqual(execute([self.row],lambda q:[{'[k]':1,'[balanced]':1,'[docHit]':1,'[points]':22}]),[[1,1,1,22]])
        for bad in ([],[{'[k]':1}], [{}]):
            with self.assertRaises(SyncError):
                execute([self.row],lambda q:bad)
