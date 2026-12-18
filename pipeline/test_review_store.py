import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier
from unittest.mock import Mock, patch

from review_store import Blob, LocalLab, ReviewError, record

KEY = [59, 72012]
OPEN = [2, 1, 1]
WAIT = [1, 0, 0]
EMPTY = [0, 0, 0]


class Reviews(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.lab = LocalLab(Path(d.name) / 'test.db')

    def test_clear_keeps_version(self):
        self.assertEqual(record(KEY, self.lab), [0, EMPTY])
        self.assertEqual(record(KEY + [0, OPEN], self.lab), [1, OPEN])
        self.assertEqual(record(KEY + [1, EMPTY], self.lab), [2, EMPTY])
        with self.assertRaises(ReviewError) as err:
            record(KEY + [0, WAIT], self.lab)
        self.assertEqual(err.exception.status, 409)
        self.assertEqual(record(KEY, LocalLab(self.lab.path)), [2, EMPTY])

    def test_race(self):
        for version in (0, 1):
            wait = Barrier(2)
            def competing(mark):
                key = 'same'
                _, tag = self.lab.read(key)
                wait.wait(timeout=4)
                try:
                    self.lab.write(key, tag, [version + 1, mark])
                    return 201
                except ReviewError as e:
                    return e.status
            with ThreadPoolExecutor(2) as pool:
                self.assertEqual(sorted(pool.map(competing, [OPEN, WAIT])), [201, 409])

    def test_reject_before_network(self):
        store = Mock()
        for payload in ([], [58, 72012], [59, 0], [True, 1], [59, 'T72012'], KEY+[True, OPEN],
                        KEY+[-1, WAIT], KEY+[0, [0, 1, 0]], KEY+[0, [4, 0, 4]], KEY+[0, [2, 0, 1]],
                        KEY+[0, [1, 0, False]], KEY+[0, 'text'], KEY+[0, [3, 1, 5]], KEY+[0, OPEN, 'text']):
            with self.assertRaises(ReviewError):
                record(payload, store)
        store.read.assert_not_called()
        for account in ('not.a.host', 'example/path', 'x', 'host@outside'):
            with self.assertRaises(ReviewError):
                Blob(account, '')

    @patch('review_store.requests.request')
    def test_conditional_headers(self, req):
        store = Blob('example', '')
        missing = Mock(status_code=404, headers={'x-ms-error-code': 'BlobNotFound'})
        old = Mock(status_code=200, headers={'ETag': '"0xDDE11"'}, content=b'')
        old.json.return_value = [1, OPEN]
        req.side_effect = [missing, Mock(status_code=201), old, Mock(status_code=412)]
        self.assertEqual(record(KEY + [0, OPEN], store), [1, OPEN])
        self.assertEqual(req.call_args.kwargs['headers']['If-None-Match'], '*')
        with self.assertRaises(ReviewError) as err:
            record(KEY + [1, WAIT], store)
        self.assertEqual(err.exception.status, 409)
        self.assertEqual(req.call_args.kwargs['headers']['If-Match'], '"0xDDE11"')
        self.assertTrue(req.call_args.kwargs['headers']['x-ms-date'].endswith(' GMT'))
        self.assertFalse(req.call_args.kwargs['allow_redirects'])
        self.assertEqual(req.call_count, 4)

    @patch('review_store.requests.request')
    def test_refuse_broken_or_missing_container(self, req):
        store = Blob('example', '')
        broken = Mock(status_code=200, headers={'ETag': '"0xDD"'}, content=b'')
        broken.json.return_value = [1, [7, 0, 0]]
        for response in [broken, Mock(status_code=404, headers={'x-ms-error-code':'ContainerNotFound'}),
                         Mock(status_code=403), Mock(status_code=302)]:
            req.return_value = response
            with self.assertRaises(ReviewError):
                record(KEY + [0, OPEN], store)
            self.assertEqual(req.call_args.args[0], 'GET')
