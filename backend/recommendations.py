"""Content-based ranking for a small destination catalogue. No external ML service."""
import math
import re
from collections import Counter

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from collections_api import Favourite, Visit, browser_only, require_user, session
from auth import User
from models import Place

router = APIRouter(prefix="/auth/web", tags=["Recommendations"],
                   dependencies=[Depends(browser_only)])

STOP = set("the and with for you from this that over its their your are have into near across above through along around look see pune".split())


def unit(vector):
    length = math.sqrt(sum(x*x for x in vector.values())) or 1
    return {key: value/length for key, value in vector.items()}


def cosine(a, b):
    # Both vectors are already scaled to length one.
    return sum(value*b.get(term, 0) for term, value in a.items())


def features(places):
    counts = {}
    frequency = Counter()
    for p in places:
        text = f"{p.name} {p.description or ''}".casefold()
        terms = Counter(w for w in re.findall(r"[^\W\d_]{3,}", text) if w not in STOP)
        counts[p.id] = terms
        frequency.update(terms.keys())

    vectors = {}
    for p in places:
        tfidf = {}
        for word, count in counts[p.id].items():
            idf = 1 + math.log((len(places)+1)/(frequency[word]+1))
            tfidf[word] = (1 + math.log(count))*idf
        vector = unit(tfidf)
        # Category and city are separate features. Category has greater influence.
        vector["category:"+p.category.strip().casefold()] = 1.15
        vector["city:"+p.city.strip().casefold()] = 0.25
        vectors[p.id] = unit(vector)
    return vectors


def recommend(places, saved, visited, limit=3):
    known = set(saved) | set(visited)
    seeds = [p for p in places if p.id in known]
    if not seeds:
        return []
    vectors = features(places)
    # One vote per distinct visit location, two for a favourite.
    weights = {p.id: 2*int(p.id in saved)+int(p.id in visited) for p in seeds}
    total = Counter()
    for p in seeds:
        for key, value in vectors[p.id].items():
            total[key] += weights[p.id]*value
    profile = unit(total)
    ranked = []
    for p in places:
        if p.id in known:
            continue
        score = cosine(profile, vectors[p.id])
        source = max(seeds, key=lambda s: weights[s.id]*cosine(vectors[s.id], vectors[p.id]))
        shared = vectors[source.id].keys() & vectors[p.id].keys()
        words = [w for w in shared if ':' not in w]
        # Never suggest an unrelated destination solely because it shares a city.
        if not words and not any(k.startswith('category:') for k in shared):
            continue
        action = "saved" if source.id in saved else "visited"
        ranked.append((score, p.name, p.id, f"Because you {action} {source.name}"))
    ranked.sort(key=lambda item: (-item[0], item[1], item[2]))
    return [{"place_id": p_id, "reason": reason} for _, _, p_id, reason in ranked[:limit]]


@router.get("/recommendations")
def suggestions(request: Request, user: User = Depends(require_user), db: Session = Depends(session)):
    if request.headers.get("x-account") != str(user.id):
        raise HTTPException(409, "Account changed. Refresh the page.")
    saved = {r[0] for r in db.query(Favourite.place_id).filter_by(user_id=user.id)}
    visited = {r[0] for r in db.query(Visit.place_id).filter_by(user_id=user.id).distinct()}
    places = db.query(Place).order_by(Place.id).all()
    return recommend(places, saved, visited)
