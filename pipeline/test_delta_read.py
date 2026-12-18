import json
import unittest
from fabric_sync import ROOT
from delta_read import files, root, verify, DeltaError, SPECS, read_snapshot

class DeltaTest(unittest.TestCase):
    def test_real_recording(self):
        record=json.loads((ROOT/'src/deltaRecord.json').read_text())
        self.assertEqual(set(record['tables']),set(SPECS))
        self.assertEqual(sum(len(t) for t in record['tables'].values()),6265)
        for key,rows in record['tables'].items():
            self.assertEqual(verify(key,rows),record['hashes'][key])
            with self.assertRaises(DeltaError):verify(key,rows[:-1])
            rows[0][-1]+=1
            with self.assertRaises(DeltaError):verify(key,rows)

    def test_restricted_scope(self):
        cfg=dict(workspace='Test Lab',lakehouse='Synthetic',schema='dbo')
        self.assertIn('/Test%20Lab/Synthetic.Lakehouse/Tables/dbo/sl_lab_v1_',root(cfg))
        for value in ('..','other/site','?q','%2f',''):
            with self.assertRaises(DeltaError):root(dict(cfg,lakehouse=value))

    def log(self,**overrides):
        add={'path':'part-abc.parquet','size':1024,**overrides}
        actions=[{'protocol':{'minReaderVersion':3,'readerFeatures':['deletionVectors']}},
            {'metaData':{'format':{'provider':'parquet'},'partitionColumns':[]}}, {'add':add}]
        return '\n'.join(map(json.dumps,actions)).encode()

    def test_refuse_unsafe_or_unsupported_log(self):
        self.assertEqual(files(self.log()),{'part-abc.parquet':1024})
        for kwargs in [dict(path='../secret.parquet'),dict(deletionVector={}),dict(size=0),
                       dict(partitionValues={'x':1}),dict(path='part-x.parquet?other')]:
            with self.assertRaises(DeltaError):files(self.log(**kwargs))
        with self.assertRaises(DeltaError):files(self.log()+b'\n{"remove":{}}')

    def test_new_version_or_short_download_stops(self):
        for changed in (True,False):
            def get(path,missing=False):
                if missing:return b'{}' if changed else None
                if path.endswith('json'):return self.log()
                return b'incomplete'
            with self.assertRaises(DeltaError):read_snapshot(get)
