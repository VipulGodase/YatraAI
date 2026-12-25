"""Isolated API checks. No real database queries or Ollama calls."""
from unittest import TestCase
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError
import itinerary as planner
from test_itinerary import rows

VALID = dict(start="09:00", hours=6)


class PlannerAPI(TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(planner.router)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.db = self.mock("SessionLocal")
        session = self.db.return_value.__enter__.return_value
        session.query.return_value.order_by.return_value.all.return_value = rows
        self.guides = self.mock("GUIDES")
        self.guides.read_text.return_value = "{}"
        self.ai = self.mock("urlopen")

    def mock(self, name):
        item = patch.object(planner, name)
        self.addCleanup(item.stop)
        return item.start()

    def post(self, **options):
        return self.client.post("/itinerary", json={**VALID, **options})

    def test_basic(self):
        self.assertTrue(self.post().json()["plans"])
        self.ai.assert_not_called()

    def test_reject_invalid(self):
        for change in [dict(hours=True), dict(hours=13), dict(start="25:00"),
                       dict(origin=dict(latitude=91, longitude=0)), dict(favourites=[-1]),
                       dict(interests=["x"*81]), dict(wish="a"*161), dict(extra=True),
                       dict(budget=dict(limit=100, people=False, rate=0, entry=0, food=0, extras=0))]:
            with self.subTest(change=change):
                self.assertEqual(self.post(**change).status_code, 422)
        self.db.assert_not_called()

    def test_private_errors(self):
        response = self.post(origin={"latitude":"private-input","longitude":73.75})
        self.assertEqual(response.status_code,422)
        self.assertNotIn("private-input",response.text)
        self.assertNotIn("73.75",response.text)

    def test_invalid_json(self):
        response = self.client.post("/itinerary",content="{",headers={"Content-Type":"application/json"})
        self.assertEqual(response.status_code,422)

    def test_database_unavailable(self):
        self.db.side_effect = SQLAlchemyError("private database details")
        response = self.post()
        self.assertEqual(response.status_code,503)
        self.assertNotIn("private database details",response.text)

    def test_bad_guides(self):
        for content in ["[", "[]", '{"place":{"time":null}}']:
            self.guides.read_text.return_value = content
            self.assertEqual(self.post().status_code,503)
        self.db.assert_not_called()

    def test_invalid_ai_reply(self):
        self.ai.return_value.__enter__.return_value.read.return_value = b'{}'
        response = self.post(wish="gardens")
        self.ai.assert_called_once()
        self.assertFalse(response.json()["ai"])
        self.assertTrue(response.json()["plans"])
