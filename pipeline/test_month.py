import unittest
import json
from unittest.mock import patch
from compare_month import compare, ROOT
from priority import reference, fingerprint
from cycle_store import verified_priority, valid_batch

def load(path):
    return json.loads((ROOT/'src'/path).read_text())

class MonthTest(unittest.TestCase):
    def test_snapshot(self):
        prior=load('cycleRecord.json')
        events=load('priorityRecord.json')['events']
        captured=load('octoberRecord.json')
        month=captured['month']
        valid_batch(4,(61,json.dumps(month[:3],separators=(',',':')),month[3]),prior[-1][1])
        full=prior+[month]
        self.assertEqual(reference(full,events),captured['snapshot']['rows'])
        self.assertEqual(fingerprint(full,events),captured['snapshot']['key'])
        self.assertEqual([len(a[2]) for a in compare(prior,events,month)],[1,2])
        self.assertEqual(sum(len(b[1]) for b in full),826)
        with patch('cycle_store.board_request') as get:
            for value,status in [(([],None),'pending'),((load('priorityRecord.json')['snapshot'],'stale'),'unavailable'),((captured['snapshot'],'fresh'),'verified')]:
                get.return_value=value
                self.assertEqual(verified_priority('','example/board.json',full,events)['status'],status)

    def test_control(self):
        control=load('monthControl.json')
        self.assertEqual(len(control),48)
        self.assertEqual(sum(sum(x.values()) for x in control),144)
        self.assertEqual(sum(x.get('14',0) for x in control),11)
        self.assertFalse(any('1' in x for x in control))
