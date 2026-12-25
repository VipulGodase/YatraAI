from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch
from fastapi import HTTPException
from itinerary import build, Preferences

rows=[SimpleNamespace(name=f"Place {i}",id=i,latitude=18.52,longitude=73.85+i/100,
                      category="Temple" if i%2 else "Museum",description="Gallery") for i in range(6)]
guides={p.name:{"time":"45–60 min"} for p in rows}


class TestPlanner(TestCase):
    def plans(self,**kwargs):
        return build(Preferences(start="09:00",hours=6,**kwargs),rows,guides)

    def test_budget(self):
        for pace in ["Quick","Balanced","Relaxed"]:
            plans=self.plans(pace=pace)["plans"]
            self.assertTrue(plans)
            for p in plans:
                self.assertLessEqual(p["total_minutes"],360)
                self.assertEqual(p["total_minutes"],sum(s["travel"]+s["visit"]+s["rest"] for s in p["stops"])+p["return_minutes"])
                self.assertEqual(len(p["stops"]),len({s["id"] for s in p["stops"]}))

    def test_interests(self):
        self.assertTrue(all(s["id"]%2 for p in self.plans(interests=["Temple"])["plans"] for s in p["stops"]))

    def test_no_fit(self):
        self.assertFalse(build(Preferences(start="08:00",hours=1),rows,guides)["plans"])

    def test_midnight(self):
        with self.assertRaises(HTTPException):
            build(Preferences(start="21:00",hours=6),rows,guides)

    @patch('itinerary.urlopen',side_effect=OSError)
    def test_offline(self,_):
        result=self.plans(wish="history")
        self.assertTrue(result["plans"])
        self.assertFalse(result["ai"])

    @patch('itinerary.urlopen')
    def test_choice(self,mock):
        mock.return_value.__enter__.return_value.read.return_value=b'{"message":{"content":"{\\"choice\\":1}"}}'
        result=self.plans(wish="history")
        self.assertTrue(result["ai"])
        self.assertEqual(result["selected"],1)
