import unittest
from measurement import compare
import duckdb
from pathlib import Path
from tempfile import TemporaryDirectory
from fabric_sync import encode,sync,SyncError,coverage,detail,month_digest
import numpy as np

class SyncTests(unittest.TestCase):
    def test_one_month_dax_and_boundaries(self):
        for month in range(60):
            self.assertIn("TREATAS({"+str(month)+"},'明細'[period])",detail(month))
        expected=[{'[a]':1,'[s]':3,'[g]':3}]+[{'[a]':0,'[s]':0,'[g]':0}]*99
        for month in (0,2):
            with self.assertRaises(SyncError):
                encode([{'[k]':month*100*30000,'[q]':1}],expected,np.array([3]),1)
        self.assertNotEqual(month_digest([{'[k]':1,'[q]':1}]),month_digest([{'[k]':2,'[q]':1}]))
        with self.assertRaises(SyncError):
            coverage([{'[k]':i,'[l]':500,'[a]':501,'[i]':3500} for i in range(6000)])

    def test_equal_or_different_fixture(self):
        with TemporaryDirectory() as tmp:
            folder=Path(tmp)
            expected=[dict(zip(['[k]','[l]','[i]','[a]','[s]','[g]'],[0,3,10,1,-3,3]))]
            self.assertEqual(compare(folder,expected),{'state':'absent'})
            with duckdb.connect() as db:
                db.sql("select * from (values (0,0,0,4),(0,0,0,-4),(0,0,1,-3)) x(period,branch,sku,amount)").write_parquet(str(folder/'postings.parquet'))
                db.sql("select 0 as period,0 as branch,10 as items").write_parquet(str(folder/'inventory.parquet'))
            ok=compare(folder,expected)
            self.assertEqual(ok['state'],'matched')
            self.assertEqual(len(ok['localMs']),3)
            expected[0]['[i]']=11
            self.assertEqual(compare(folder,expected),{'state':'different'})
    def test_partial_duplicate_imbalance(self):
        exp=[{'[a]':2,'[s]':-2,'[g]':6}]
        ok=[{'[k]':0,'[q]':1},{'[k]':1,'[q]':-2}]
        prices=np.array([2,2])
        self.assertEqual(encode(ok,exp,prices,0)[1].tolist(),[1,-2])
        for bad in (ok[:1],ok[::-1],[ok[0],ok[0]],[ok[0],{'[k]':1,'[q]':-1}]):
            with self.assertRaises(SyncError):
                encode(bad,exp,prices,0)
    def test_new_period_and_partial_month(self):
        stats=[{'[k]':i,'[l]':500,'[a]':1,'[i]':100} for i in range(6100)]
        self.assertEqual(coverage(stats),61)
        with self.assertRaises(SyncError):
            coverage(stats[:-1])
        stat=[{'[a]':1,'[s]':2,'[g]':2}]+[{'[a]':0,'[s]':0,'[g]':0}]*99
        self.assertEqual(encode([{'[k]':6000*30000,'[q]':1}],stat,np.array([2]),60)[0].tolist(),[0])

    def test_failed_update_keeps_previous(self):
        with TemporaryDirectory() as tmp:
            p=Path(tmp)/'snapshot.json'
            p.write_text('previous')
            with self.assertRaises(SyncError):
                sync(lambda q:[],lambda msg:None,p)
            self.assertEqual(p.read_text(),'previous')
if __name__=='__main__':
    unittest.main()
