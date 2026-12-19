from unittest import TestCase
from unittest.mock import patch
from fabric_sync import SyncError
import five


class FiveTest(TestCase):
    def test_query(self):
        dax=five.expression()
        self.assertNotIn('/*HITS*/',dax)
        self.assertIn('[docMonth]<targetMonth',dax)
        self.assertIn('EXCEPT(pool,reserved)',dax)
        self.assertIn('GENERATESERIES(0,5)',dax)

    @patch('five.verify_ledger')
    def test_incomplete(self,verify):
        with self.assertRaises(SyncError):
            five.execute(lambda _:[])
        verify.assert_called_once()

    @patch('five.verify_ledger')
    def test_bad_values(self,verify):
        with self.assertRaises(SyncError):
            five.execute(lambda _:[{'[m]':3,'[q]':False}])
