"""Offline contract tests. Never substitute local responses for live results in the app."""
import json, unittest, hashlib
from pathlib import Path
from operations import (ledger_input,ledger_query,national_query,snapshot_arrays,expected_docs,
                        expected_top,summary_query,document_values,national_values,ROOT,verify_ledger)
from fabric_sync import SyncError
from cloud_audit import extract,fingerprint
import cloud_rules

class OperationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data=json.loads((ROOT/'src/packed.json').read_text())
        cls.docs=ledger_input()
        cls.arrays=snapshot_arrays(cls.data)

    def test_public_dax_matches_application(self):
        last=[r for r in self.docs if r[1]==59]
        self.assertEqual((ROOT/'fabric/StockLens-transfer.dax').read_text().strip(),ledger_query(last))

    def test_full_ledger(self):
        out=expected_docs(self.docs,self.arrays)
        self.assertEqual(out[72011],[72012,-11,-11,11,11,2])
        self.assertEqual(len(out),72016)
        self.assertEqual(sum(r[-1]==2 for r in out),208)
        self.assertEqual(sum(r[-1]==2 for r in out[-1205:]),8)
        self.assertEqual(sum(r[-1]!=0 for r in out[-1205:]),171)
        self.assertEqual(sum(r[-1]!=0 for r in out),sum(r[-2]!=r[-1] for r in self.docs))

    def test_dax_ledger_variable_names(self):
        # The Power BI parser rejects VAR Totals, even for a valid GROUPBY.
        sql=ledger_query(self.docs[-1205:])
        self.assertNotRegex(sql,r'(?i)\bVAR\s+Totals\s*=')
        self.assertIn('VAR LegAmounts=GROUPBY(Flows',sql)
        self.assertIn('NATURALLEFTOUTERJOIN(LegAmounts,Balances)',sql)

    def test_readback_guards(self):
        expected=self.docs[:2]
        def rows():return [{f'[v{i}]':v for i,v in enumerate(row)} for row in expected]
        self.assertEqual(verify_ledger(lambda sql:rows(),expected),2)
        for bad in [rows()[:1],rows()[::-1],rows()+rows()]:
            with self.assertRaises(SyncError):verify_ledger(lambda _:bad,expected)
        for i in range(8):
            bad=rows()
            bad[1][f'[v{i}]']+=1
            with self.assertRaises(SyncError):verify_ledger(lambda _:bad,expected)

    def test_snapshot_m(self):
        from ledger_import import generate
        import base64,zlib,re
        code=generate()
        payload=''.join(re.findall(r'^"([a-zA-Z0-9+/=]+)"',code,re.M))
        raw=json.loads(zlib.decompress(base64.b64decode(payload),-15))
        self.assertEqual([[i,*r] for i,r in enumerate(raw,1)],self.docs)
        self.assertIn('Table.AddIndexColumn(Typed, "docID", 1, 1, Int64.Type)',code)

    def test_whole_month_batches_and_modes(self):
        chunks=[[r for r in self.docs if m<=r[1]<m+3] for m in range(0,60,3)]
        self.assertEqual(sum(chunks,[]),self.docs)
        for chunk in chunks:
            sql=ledger_query(chunk)
            self.assertNotIn('DATATABLE(',sql)
            self.assertIn('MINX(CURRENTGROUP()',sql)
            self.assertLess(len(sql.encode()),150000)
            self.assertIn("'明細'[qty]",sql)
        self.assertIn("FILTER('伝票'",ledger_query(chunks[-1]))
        self.assertEqual(document_values([dict(zip(['[id]','[e]','[o]','[f]','[p]','[state]'],range(6)))]),[list(range(6))])

    def test_all_months_tiebreak_and_totals(self):
        ranks=[expected_top(m,self.data,self.arrays) for m in range(23,60)]
        self.assertEqual(len(ranks),37)
        for top in ranks:
            self.assertEqual(len({x[0] for x in top}),30)
            self.assertEqual(top,sorted(top,key=lambda x:(-x[2],-x[3],-x[4],x[1])))
        self.assertEqual(ranks[-1][0],[0,'FD10001',818,100,12,-18480])
        self.assertIn("ORDER BY [n] DESC,[b] DESC,[m] DESC,[c]",national_query(59))
        self.assertEqual(national_values([dict(zip(['[i]','[c]','[n]','[b]','[m]','[s]'],range(6)))]),[list(range(6))])
        with self.assertRaises(SyncError):summary_query(lambda _:[],self.data,self.arrays)

    def test_run_evidence(self):
        from replay_check import outcome,summarize
        sample=json.loads((ROOT/'src/fabricRecord.json').read_text())
        proof=json.loads((ROOT/'src/benchmark.json').read_text())['replay']
        digest=hashlib.sha256(json.dumps(outcome(sample),sort_keys=True).encode()).hexdigest()
        self.assertEqual(digest,proof['digest'])
        self.assertEqual(proof['runs'][0]['at'],sample['at'])
        self.assertEqual(proof['runs'][0]['total'],sample['totalSeconds'])
        with self.assertRaises(SyncError):summarize([sample]*6)
        with self.assertRaises(SyncError):summarize([sample])

    def test_reuse_is_versioned(self):
        base=dict(self.data)
        old=json.loads((ROOT/'src/fabricRecord.json').read_text())
        old.update(stamp=fingerprint(base),rule=hashlib.sha256(Path(cloud_rules.__file__).read_bytes()).hexdigest())
        base['fabric']={'audit':old}
        calls=[]
        def callback(sql):
            if sql.startswith('EVALUATE\nVAR Cut='):
                if 'RETURN UNION(' in sql:return [{}]*15000
                calls.append(sql.split('VAR Cut=')[1].splitlines()[0])
                return [{'[b]':b,**{f'[m{i}]':0 for i in range(5)}} for b in range(100)]
            return [{'[b]':b} for b in range(100)]
        result=extract(callback,lambda _:None,base,reuse=True)
        self.assertEqual(calls,['59'])
        self.assertEqual(result['history'][0][0],old['sites'][0]['scores'][0])
        for field in ('stamp','rule'):
            orig=old[field]
            old[field]='invalid'
            calls.clear()
            self.assertEqual(extract(callback,lambda _:None,base,True)['reused'],0)
            self.assertEqual(len(calls),24)
            old[field]=orig

if __name__=='__main__':unittest.main()
