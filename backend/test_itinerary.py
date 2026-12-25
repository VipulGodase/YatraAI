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

    def costs(self, **changes):
        return dict(dict(limit=900, people=2, rate=0, food=200, entry=100, extras=100), **changes)

    def test_exact_limit(self):
        plans=self.plans(budget=self.costs())["plans"]
        self.assertEqual(len(plans[0]["stops"]),2)
        self.assertEqual(plans[0]["cost"]["remaining"],0)
        self.assertEqual(plans[0]["cost"]["food"],400)
        self.assertEqual(plans[0]["cost"]["entry"],400)

    def test_shortfall(self):
        result=self.plans(budget=self.costs(limit=699))
        self.assertEqual(result["minimum"],700)
        self.assertEqual(result["plans"],[])

    def test_return_fare(self):
        from itinerary import road_km
        import math
        p=rows[0]
        cost=math.ceil(2*road_km((18.5204,73.8567),(p.latitude,p.longitude))*20)
        def sample(limit):
            prefs=Preferences(start="09:00",hours=6,budget=self.costs(rate=20,limit=limit))
            return build(prefs,[p],guides)["plans"]
        self.assertFalse(sample(699+cost))
        self.assertEqual(sample(700+cost)[0]["cost"]["transport"],cost)

    @patch("itinerary.ai_choice",return_value=1)
    def test_ai_candidates(self,choose):
        self.plans(budget=self.costs(limit=850),wish="history")
        options=choose.call_args.args[0]
        self.assertGreater(len(options),1)
        self.assertTrue(all(p["cost"]["total"]<=850 for p in options))

    def test_zero_and_invalid(self):
        self.assertTrue(self.plans(budget=self.costs(limit=0,food=0,entry=0,extras=0))["plans"])
        for changes in [dict(people=0),dict(rate=-1),dict(limit=-1)]:
            with self.assertRaises(ValueError):
                self.plans(budget=self.costs(**changes))

    def test_crossed_route(self):
        from itinerary import optimize
        loc={i:(0,i/100) for i in range(1,4)}
        # Move stop 2 to the opposite side to make the starting order longer.
        loc[2]=(0,-0.01)
        stops=[dict(id=i,visit=10) for i in (1,2,3)]
        pref=Preferences(start="09:00", hours=6,budget=self.costs(limit=3000,rate=10))
        result=optimize(dict(stops=stops),(0,0),loc,540,pref)
        self.assertEqual(result["orders"],6)
        self.assertLess(result["km"],result["original"]["km"])
        self.assertLess(result["cost"]["total"],result["original"]["cost"]["total"])
        self.assertEqual([s["rest"] for s in result["stops"]],[0,0,30])
        self.assertEqual(result["return_at"],"11:15")

    def test_exact_tour(self):
        from itertools import permutations
        from itinerary import road_km
        origin=(18.5204,73.8567)
        plans=self.plans(pace="Quick")["plans"]
        self.assertEqual(plans[0]["orders"],120)
        for plan in plans:
            pts=[(rows[s["id"]].latitude,rows[s["id"]].longitude) for s in plan["stops"]]
            shortest=min(sum(road_km(a,b) for a,b in zip((origin,)+seq,seq+(origin,))) for seq in permutations(pts))
            self.assertEqual(plan["km"],round(shortest,2))
