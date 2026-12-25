import unittest
from unittest.mock import patch
import guide_search as gs

class GuideSearchTests(unittest.TestCase):
    def setUp(self):
        self.guide={"bio":"A hill fortress.","look":["A stone gate","A reservoir","A memorial"],"source":"https://en.wikipedia.org/wiki/Sinhagad"}
        self.page={"ns":0,"title":"Sinhagad","lastrevid":123,"extract":"The battle of Sinhagad took place in 1670 near Pune."}

    def test_article_link(self):
        self.assertTrue(gs.split_article(self.page)[0]["url"].endswith("oldid=123"))

    @patch("guide_search.embed",side_effect=OSError)
    @patch("guide_search.wiki",side_effect=OSError)
    @patch("guide_search.related",side_effect=OSError)
    def test_offline(self,*args):
        hits,method,online=gs.search("Sinhagad Fort",self.guide,"What is the history?")
        self.assertFalse(online)
        self.assertEqual(method,"BM25 keywords")
        self.assertEqual(hits[0]["text"],self.guide["bio"])

    @patch("guide_search.embed",side_effect=OSError)
    def test_keywords(self,*args):
        hits,_=gs.rank("Sinhagad Fort","What happened in 1670?",gs.split_article(self.page))
        self.assertIn("1670",hits[0]["text"])

    def test_vector_ranking(self):
        docs=[{"text":"A lake"},{"text":"A stone gate"}]
        with patch("guide_search.document_vectors",return_value=[[1,0],[0,1]]), patch("guide_search.embed",return_value=[[0,1]]):
            hits,method=gs.rank("Fort","entrance",docs)
            self.assertEqual(hits,[docs[1]])
            self.assertEqual(method,"MiniLM + BM25")
