import json
import os
import unittest
from unittest.mock import patch
import history_guide as h
import guide_search as gs

GATE = "The two entrance gates are Pune darwaja and Kalyan darwaja."
BIO = "A hill fort in Pune."
GUIDE = dict(bio=BIO,star="Gates",look=["Gate","Hill","Wall"],source="https://en.wikipedia.org/wiki/Sinhagad",time="1 hr",tip="Plan ahead")


@patch.dict(os.environ, AI_PROVIDER="groq")
class FollowUp(unittest.TestCase):
    def setUp(self):
        def mock(name):
            p=patch(name)
            self.addCleanup(p.stop)
            return p.start()
        mock("history_guide.GUIDES").read_text.return_value=json.dumps({"Sinhagad Fort":GUIDE})
        self.fetch=mock("guide_search.article")
        self.fetch.side_effect=self.article
        self.ai=mock("cloud_ai.generate")
        for f in (gs.wiki,gs.related):
            f.cache_clear()
            self.addCleanup(f.cache_clear)

    @staticmethod
    def article(title):
        pages=[("Sinhagad",GATE,11)] if "|" not in title else [
            ("Battle of Sinhagad","A battle took place in which Tanaji fought at Sinhagad.",12),
            ("Tanaji Malusare","Tanaji Malusare led troops at the hill fort during the battle.",13)]
        return {"query":{"pages":[dict(ns=0,title=n,extract=t,lastrevid=r) for n,t,r in pages]}}

    def ask(self,q,previous=None):
        return h.ask(h.Question(place="Sinhagad Fort",question=q,previous=previous))

    def test_gate(self):
        self.ai.return_value=GATE+" [1]"
        r=self.ask("What are the entrance gates?")
        self.assertEqual(r["mode"],"generated")
        self.assertEqual(r["excerpts"][0]["text"],GATE)

    def test_builder(self):
        self.ai.return_value="UNKNOWN"
        with patch.object(gs,"wiki",return_value=[dict(label="Fort",text="The fort was built on steep slopes.")]):
            r=self.ask("Who built the fort?")
        self.assertIn("original builder",r["answer"])

    def test_follow_up(self):
        self.ai.return_value="He led troops. [1]"
        r=self.ask("What did he do?",dict(question="Who was Tanaji Malusare?",answer="Tanaji Malusare was a soldier."))
        self.assertGreaterEqual(len(set(i.get("url") for i in r["excerpts"] if i.get("url"))),2)
        self.assertIn("prior_question", self.ai.call_args.args[0][-1]["content"])
        self.assertNotIn("What did he do",str(self.fetch.call_args_list))

    def test_fail_closed(self):
        for answer in ("A gate. [9]","Built in 1500. [1]","Missing source.",None):
            self.ai.return_value=answer
            self.assertEqual(self.ask("Which gates?")["mode"],"excerpts")

    def test_no_wiki(self):
        self.fetch.side_effect=OSError()
        self.ai.return_value=None
        self.assertEqual(self.ask("What is the history?")["mode"],"excerpts")

    def test_no_context(self):
        self.ai.return_value="UNKNOWN"
        self.ask("Which gates?")
        self.assertNotIn("prior_question",self.ai.call_args.args[0][-1]["content"])
