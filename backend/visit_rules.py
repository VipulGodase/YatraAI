"""Local planning estimates. Monday=0, Sunday=6. All times in Pune."""
from datetime import datetime, timedelta, timezone

def today():
    return datetime.now(timezone(timedelta(hours=5, minutes=30))).date()

def rule(slug, hours, fee, **extra):
    url = slug if slug.startswith("https://") else "https://punetourism.co.in/"+slug+"-pune"
    return dict(source=url, hours=hours, fee=fee, **extra)

RULES = {
    "Shaniwar Wada": rule("shaniwar-wada","09:30-17:00",20),
    "Raja Dinkar Kelkar Museum": rule("https://rajakelkarmuseum.org/plan-a-visit-2",
        "10:00-17:30",140, holidays={"01-26","08-15"},
        dates={"2026-09-25","2026-09-26","2027-09-14","2027-09-15"},
        note="Confirm festival hours. Anant Chaturdashi closures recorded for 2026–27 only."),
    "Aga Khan Palace": rule("aga-khan-palace","09:00-17:30",25),
    "Shivneri Fort": rule("shivneri-fort","07:00-18:00",0),
    "Pataleshwar Cave Temple": rule("pataleshwar-cave-temple","08:30-17:30",0),
    "Parvati Hill": rule("parvati-hill","05:00-20:00",0),
    "Khadakwasla Dam": rule("khadakwasla-dam","06:00-18:00",0, note="Public viewpoints only. Check access before leaving."),
    "Sinhagad Fort": rule("sinhagad-fort","06:00-18:00",0, note="Add vehicle fees to extras if applicable."),
    "Chaturshringi Temple": rule("chaturshringi-temple","06:30-21:00",0,
        weekly={1:"06:30-12:30",4:"06:30-12:30"}),
    "Dagdusheth Halwai Ganpati Temple": rule("https://www.dagdushethganpati.com/temple-schedule",
        "05:30-06:00,08:15-13:30,14:00-15:00,15:15-20:00,20:15-22:30,22:45-23:00",0,
        note="Conservative darshan windows around rituals. Regular entry only."),
}

def details(name, day, allow_unknown, budget):
    data = RULES.get(name)
    standard = data["fee"] if data else None
    fee = budget.entry if budget and (not budget.use_fees or standard is None) else standard
    if not data:
        if not allow_unknown:
            return None
        return dict(windows=[(0,1440)], hours="Hours unconfirmed", source=None,
                    fee=fee, note="Confirm opening hours and admission before travelling.")
    if day.isoformat() in data.get("dates",()) or day.isoformat()[5:] in data.get("holidays",()):
        return None
    hours = data.get("weekly",{}).get(day.weekday(), data["hours"])
    if not hours:
        return None
    windows=[]
    for period in hours.split(","):
        a,b = period.split("-")
        windows.append((int(a[:2])*60+int(a[3:]),int(b[:2])*60+int(b[3:])))
    return dict(windows=windows, hours=hours.replace(",",", "), source=data["source"],
                fee=fee, note=data.get("note",""))

def admit(stop, arrival):
    for opening, closing in stop.get("windows",[(0,1440)]):
        start = max(opening,arrival)
        if start + stop["visit"] <= closing:
            return start
    return None
