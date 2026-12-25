"""Run python -m unittest test_recommendations from backend. No database writes."""
from types import SimpleNamespace
from unittest import TestCase
from recommendations import recommend


def place(i, name, category, text):
    return SimpleNamespace(id=i, name=name, category=category, city="Pune", description=text)


class RankingTests(TestCase):
    def setUp(self):
        self.rows = [
            place(1, "Sinhagad", "Fort", "Mountain ridge and stone walls"),
            place(2, "Lohagad", "Fort", "Ridge and stone gateway"),
            place(3, "Dagdusheth", "Temple", "Ganesh shrine"),
            place(4, "Parvati", "Temple", "Hilltop shrine"),
            place(5, "Hill fort", "Fort", None),
        ]

    def test_no_history(self):
        self.assertEqual(recommend(self.rows, set(), set()), [])

    def test_distinct_interests(self):
        self.assertEqual(recommend(self.rows, {1}, set())[0]["place_id"], 2)
        self.assertEqual(recommend(self.rows, set(), {3})[0]["place_id"], 4)

    def test_exclusions(self):
        result = recommend(self.rows, {1}, {2})
        self.assertEqual([r["place_id"] for r in result], [5])

    def test_exhausted(self):
        self.assertEqual(recommend(self.rows, {1,2,3}, {4,5}), [])
