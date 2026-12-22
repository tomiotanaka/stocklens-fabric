import json
import unittest
from unittest.mock import patch,MagicMock
from proposal_store import BoardError, exchange, identity, blob, conflict


class Sharing(unittest.TestCase):
    def setUp(self):
        self.data={}
        self.people=[identity(dict(tid='tenant',oid=x)) for x in ['first','second']]
        self.entry=dict(id='1'*64,month='2026-09',site='福岡',last='2026-08',count=1,
                        products=[dict(name='牛肉',sku='K1',shelf='F1'),dict(name='野菜',sku='K2',shelf='F2')],
                        at='2026-09-01T00:00:00.000Z',events=[],relation='adjacent')
        self.group='test-board'

    def store(self,url,token,payload=None,tag=None):
        data,current=self.data.get(url,(b'[]',None))
        if payload is None:
            return json.loads(data),current
        if tag!=current:
            conflict()
        self.data[url]=payload,str(int(tag or '0')+1)

    def call(self,user=0,**kw):
        with patch('proposal_store.SETTINGS') as cfg,patch('proposal_store.blob',self.store):
            cfg.read_text.return_value=json.dumps(dict(workspace='test',lakehouse='private'))
            return exchange('mock',self.people[user],dict(group=self.group,**kw))

    def publish(self):
        return self.call(entry=self.entry,revision=self.call()['revision'])

    def test_two_people_one_board_and_conflict(self):
        self.publish()
        first,second=self.call(),self.call(1)
        self.assertNotEqual(first['actor'],second['actor'])
        self.assertEqual(first['rows'],second['rows'])
        reply=self.call(1,id=self.entry['id'],status='keep',revision=second['revision'])
        self.assertEqual(reply['rows'][0]['events'][0]['by'],second['actor'])
        with self.assertRaises(BoardError) as err:
            self.call(id=self.entry['id'],status='done',revision=first['revision'])
        self.assertEqual(err.exception.status,409)
        with self.assertRaises(BoardError):
            self.call(id=self.entry['id'],status='open',revision=reply['revision'])
        for status in ['open','done']:
            self.call(id=self.entry['id'],status=status,revision=self.call()['revision'])
        self.assertEqual([e['status'] for e in self.call(1)['rows'][0]['events']],['keep','open','done'])
        self.group='other-board'
        self.assertEqual(self.call()['rows'],[])

    def test_reject_unsafe_properties_duplicates_invalid_transitions(self):
        for bad in (dict(customer='no'),dict(id='invoice'),dict(by='me'),dict(events=[{'status':'keep','by':'me','at':self.entry['at']}])):
            with self.assertRaises(BoardError):
                self.call(entry={**self.entry,**bad},revision=self.call()['revision'])
        self.entry['events']=[dict(status='done',at=self.entry['at'])]
        saved=self.publish()
        self.assertEqual(saved['rows'][0]['events'][0]['by'],'端末履歴')
        with self.assertRaises(BoardError):
            self.call(entry=self.entry,revision=saved['revision'])
        with self.assertRaises(BoardError):
            self.call(id=self.entry['id'],status='keep',revision=saved['revision'])
        self.assertEqual(self.call()['rows'],saved['rows'])
        self.group='../escape'
        with self.assertRaises(BoardError):
            self.call()

    def test_reject_malformed_file_and_missing_identity(self):
        self.publish()
        self.data[next(iter(self.data))]=b'{}','2'
        with self.assertRaises(BoardError):
            self.call()
        self.people[0]=identity({})
        with self.assertRaises(BoardError) as err:
            self.call()
        self.assertEqual(err.exception.status,401)

    @patch('proposal_store.requests.request')
    def test_conditional_put_and_errors(self,request):
        response=MagicMock()
        request.return_value.__enter__.return_value=response
        for expected,tag in [('If-None-Match',None),('If-Match','tag')]:
            response.status_code=201
            blob('mock','mock',b'[]',tag)
            self.assertEqual(request.call_args.kwargs['headers'][expected],tag or '*')
            self.assertFalse(request.call_args.kwargs['allow_redirects'])
        for code,status in [(412,409),(401,401),(403,403),(302,502)]:
            response.status_code=code
            with self.assertRaises(BoardError) as err:
                blob('mock','mock',b'[]','tag')
            self.assertEqual(err.exception.status,status)
