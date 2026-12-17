import unittest,json
from tempfile import TemporaryDirectory
from pathlib import Path
from cloud_rules import literal,selection_query
from cloud_audit import publish,site_check
from cloud_experiments import reference,read_choices
from fabric_sync import SyncError

class AnalysisTests(unittest.TestCase):
    def test_numerical_input_only(self):
        with self.assertRaises(ValueError):literal(['x'],[['not numeric']])
        with self.assertRaises(ValueError):selection_query([dict(scores=[[31]*5]*24)])
        with self.assertRaises(ValueError):selection_query([dict(scores=[[1]*5]*23)])
    def test_no_future_leak(self):
        s=[[0]*5 for _ in range(24)]
        s[12]=[0,0,0,30,0]
        self.assertEqual(reference(s,12)[:4],[0]*4)
        self.assertEqual(reference(s,13)[:4],[0,0,0,3])
    def test_reject_truncation_or_wrong_prediction(self):
        with self.assertRaises(SyncError):site_check([{'[b]':0}]*100)
        site={'scores':[[0]*5 for _ in range(24)]}
        with self.assertRaises(SyncError):read_choices(lambda q:[],[site])
        rows=[dict(zip(('[b]','[j]','[a]','[d]','[f]','[c]','[ah]','[dh]','[fh]','[ch]'),[0,j]+[0]*8)) for j in range(12,25)]
        rows[2]['[c]']=3
        with self.assertRaises(SyncError):read_choices(lambda q:rows,[site])
    def test_do_not_publish_stale_analysis(self):
        data=dict(summary=[],prods=[],offices=[],sku='',qty='',fabric={'at':'A'})
        with TemporaryDirectory() as tmp:
            dest=Path(tmp)/'data.json'
            dest.write_text(json.dumps(data))
            with self.assertRaises(SyncError):publish({**data,'summary':[1]}, {}, {},dest)
            self.assertEqual(json.loads(dest.read_text()),data)
            publish(data,{'t':60},{},dest)
            self.assertEqual(json.loads(dest.read_text())['fabric']['audit']['t'],60)
if __name__=='__main__':unittest.main()
