from unittest import TestCase
from unittest.mock import patch
from datetime import date
from types import SimpleNamespace
from fastapi import HTTPException
from itinerary import Preferences, build, optimize
from visit_rules import RULES, details

WADA = "Shaniwar Wada"
MUSEUM = "Raja Dinkar Kelkar Museum"

def trip(names, **kw):
    rows = [SimpleNamespace(id=i,name=n,category="Test",latitude=18.5204,
             longitude=73.8567,description="test") for i,n in enumerate(names)]
    data = dict(start="09:00",hours=6,trip_date="2027-01-04")
    return build(Preferences(**{**data,**kw}), rows, {n:{"time":"60 min"} for n in names})

class VisitingHours(TestCase):
    def test_early_morning(self):
        self.assertFalse(trip([WADA,MUSEUM],start="05:00",hours=4)["plans"])

    def test_wait(self):
        stop=trip([MUSEUM])["plans"][0]["stops"][0]
        self.assertEqual((stop["arrival"],stop["wait"]),("10:00",50))

    def test_end(self):
        self.assertTrue(trip([WADA],start="15:50",hours=2)["plans"])
        self.assertFalse(trip([WADA],start="15:51",hours=2)["plans"])

    def test_holidays(self):
        for day in ["2027-01-26","2027-08-15","2027-09-14","2027-09-15"]:
            self.assertFalse(trip([MUSEUM],trip_date=day)["plans"])

    def test_weekly(self):
        name="Chaturshringi Temple"
        self.assertFalse(trip([name],start="13:00",trip_date="2027-01-05")["plans"])
        self.assertTrue(trip([name],start="13:00")["plans"])
        with patch.dict(RULES[name],weekly={0:None}):
            self.assertFalse(trip([name])["plans"])

    def test_unknown(self):
        self.assertFalse(trip(["Unknown"])["plans"])
        self.assertTrue(trip(["Unknown"],allow_unknown=True)["plans"])

    def test_invalid_date(self):
        with self.assertRaises(HTTPException):
            trip([WADA],trip_date="2027-02-29")

    def test_budget(self):
        b=dict(limit=None,entry=5,rate=0,people=2,extras=0,food=0,use_fees=True)
        def plan():
            return trip([WADA,MUSEUM],budget=b)["plans"][0]
        self.assertEqual(plan()["cost"]["entry"],320)
        b["limit"]=319
        self.assertEqual(len(plan()["stops"]),1)
        b["use_fees"]=False
        self.assertEqual(plan()["cost"]["entry"],20)

    def test_reorder_closing(self):
        stops=[dict(id=i,visit=20,windows=[(0,580 if i==1 else 1200)]) for i in (1,2,3)]
        loc={1:(0,.01),2:(0,-.01),3:(0,.03)}
        p=optimize(dict(stops=stops),(0,0),loc,540,Preferences(start="09:00",hours=6))
        self.assertEqual(p["stops"][0]["id"],1)
        self.assertEqual(p["stops"][0]["leave"],"09:35")

    def test_split(self):
        p=trip(["Dagdusheth Halwai Ganpati Temple"],start="13:00")["plans"][0]
        self.assertEqual(p["stops"][0]["arrival"],"14:00")
