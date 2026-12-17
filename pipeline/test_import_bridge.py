import unittest
from import_bridge import execute,prepare,FIELDS
from fabric_sync import SyncError
class ImportBridgeTests(unittest.TestCase):
    def test_no_arbitrary_input(self):
        for value in [[],[[1,1,0,1,'text',0]],[[1,1,1,2,3,4]],[[1,0,1,1,0,1]],[[1,0,False,0,0,1]],[[0,1,4,0,0,0]],[[1,-1,3,0,0,0]]*2001,[[1,0,1,0,0,0]]*2]:
            with self.assertRaises(SyncError):prepare(value)
    def test_missing_or_duplicate(self):
        rows=[[1,0,-4,0,0,0],[1,-1,4,0,0,0],[1,-1,4,0,0,0]]
        keys,dax=prepare(rows)
        self.assertEqual(keys,[1])
        self.assertIn('{1,0,-4,0,0,0}',dax)
        self.assertNotIn('-3300',dax)
        # Power BI rejects Totals as a variable name in this query.
        self.assertNotRegex(dax, r'(?i)\bVAR\s+Totals\b')
        self.assertIn('GROUPBY (',dax)
        with self.assertRaises(SyncError):execute(rows,lambda _:[])
        response=[1,1,-4,-8,2,0,0,0,0,4]
        self.assertEqual(execute(rows,lambda _:[dict(zip(['['+k+']' for k in FIELDS],response))]),[response])
