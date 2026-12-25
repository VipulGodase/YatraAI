import os
import json
from unittest import TestCase
from unittest.mock import patch
import httpx
import cloud_ai
import history_guide
import itinerary
import guide_search


@patch.dict(os.environ, AI_PROVIDER="groq", GROQ_API_KEY="test-only")
@patch("cloud_ai.httpx.post")
class CloudTests(TestCase):
    def reply(self, post, text):
        post.return_value.json.return_value = {"choices":[{"finish_reason":"stop","message":{"content":text}}]}

    def test_answer(self,post):
        self.reply(post,"A fort.")
        self.assertEqual(history_guide.generate("Pune","History?",[{"text":"A fort."}]),"A fort.")
        self.assertNotIn("test-only",str(post.call_args.kwargs["json"]))

    def test_number(self,post):
        self.reply(post,"Built in 1200.")
        self.assertIsNone(history_guide.generate("Pune","History?",[{"text":"A fort."}]))

    def test_quota(self,post):
        post.return_value=httpx.Response(429,request=httpx.Request("POST",cloud_ai.ENDPOINT))
        self.assertIsNone(cloud_ai.generate([]))

    def test_key(self,post):
        os.environ["GROQ_API_KEY"]=""
        self.assertIsNone(cloud_ai.generate([]))
        post.assert_not_called()

    def test_routes(self,post):
        options=[{"stops":[{"name":"Fort","highlight":"Gate"}],"origin":"secret","cost":12345}]*2
        for text,expected in [('{"choice":1}',1),('{"choice":-1}',None),('bad',None)]:
            self.reply(post,text)
            self.assertEqual(itinerary.ai_choice(options,"History"),expected)
            data=json.dumps(post.call_args.kwargs["json"])
            self.assertNotIn("secret",data)
            self.assertNotIn("12345",data)

    def test_search(self,post):
        with patch("guide_search.urlopen") as local:
            hits,method=guide_search.rank("Fort","gate",[{"text":"A gate"}])
            local.assert_not_called()
            self.assertTrue(hits)
            self.assertEqual(method,"BM25 keywords")
