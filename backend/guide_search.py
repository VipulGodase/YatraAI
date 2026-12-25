"""English Wikipedia + local MiniLM retrieval, with BM25 fallback."""
import json
import cloud_ai
import math
import os
import re
import time
from collections import Counter
from functools import lru_cache
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SPECIAL = {"Aga Khan Palace": "Aga_Khan_Palace",
           "Khadakwasla Dam": "Khadakwasla_Dam",
           "Dagdusheth Halwai Ganpati Temple": "Dagadusheth_Halwai_Ganapati_Temple"}
STOP = set("a the this that i you me please what who where is about it of to at for and here there when did does how are were was an why tell in by on from do which its his can".split())
FAIL = (OSError, KeyError, TypeError, ValueError, IndexError, AttributeError)


def tokens(text):
    return re.findall(r"[a-z0-9]+", text.casefold())


def article(title):
    # The user's question, browser ID and account details are never sent to Wikipedia.
    params = urlencode(dict(action="query", format="json", formatversion=2,
                            prop="extracts|info", explaintext=1, redirects=1, titles=title))
    if "|" in title:
        params += "&exintro=1&exlimit=2"
    req = Request("https://en.wikipedia.org/w/api.php?"+params, headers={
        "User-Agent": os.getenv("YATRA_WIKI_AGENT", "YatraAI/1.0 (local student travel guide; English Wikipedia extracts)")})
    with urlopen(req, timeout=8) as response:
        return json.load(response)


def split_article(page):
    if page.get("ns") != 0 or not page.get("extract"):
        return []
    revision = int(page["lastrevid"])
    url = "https://en.wikipedia.org/w/index.php?oldid="+str(revision)
    text = re.split(r"(?im)^==+\s*(?:see also|references|external links|notes|bibliography)\s*==+",page["extract"])[0]
    chunks = []
    for line in text.splitlines():
        line = " ".join(line.split())
        if len(line)<32 or line.startswith("="):
            continue
        parts = line.split()
        for start in range(0,len(parts),85):
            passage = " ".join(parts[start:start+95])
            if len(passage)>30:
                chunks.append({"label":"Wikipedia · "+page["title"], "text":passage,"url":url})
    return chunks[:24]


@lru_cache(maxsize=64)
def wiki(title, hour):
    return split_article(article(title)["query"]["pages"][0])


def embed(texts):
    if cloud_ai.provider() != "ollama":
        raise OSError("Using keyword search")
    body=json.dumps({"model":"all-minilm","input":texts}).encode()
    req=Request("http://127.0.0.1:11434/api/embed",data=body,headers={"Content-Type":"application/json"})
    with urlopen(req,timeout=18) as res:
        vectors=json.load(res)["embeddings"]
    if len(vectors)!=len(texts):
        raise ValueError("Embedding batch mismatch")
    result=[]
    for row in vectors:
        length=math.sqrt(sum(x*x for x in row))
        if not length or not math.isfinite(length):
            raise ValueError("Invalid vector")
        result.append([x/length for x in row])
    return result


@lru_cache(maxsize=32)
def document_vectors(texts):
    return embed(list(texts))


def rank(name,question,chunks):
    texts=tuple(item["text"] for item in chunks)
    terms=set(tokens(question))-STOP-set(tokens(name))
    if terms & {"gates","gate","entrance","entrances","darwaja"}:
        terms.difference_update({"name","names","two","called","tell","me","please"})
    for synonyms in ({"gate","gates","entrance","entrances","darwaja"},
                     {"battle","fought","war","siege"},{"died","death","killed"},
                     {"tanaji","tanhaji"},{"builder","commissioned","built","constructed"}):
        if terms & synonyms:
            terms.update(synonyms)
    if terms & {"built","founded","build","constructed","builder"}:
        terms.update(("constructed","built","founded"))
    docs=[Counter(tokens(t)) for t in texts]
    avg=max(1,sum(sum(d.values()) for d in docs)/len(docs))
    scores=[0.0]*len(docs)
    for word in terms:
        df=sum(word in d for d in docs)
        idf=math.log(1+(len(docs)-df+0.5)/(df+0.5))
        for i,d in enumerate(docs):
            f=d[word]
            scores[i]+=idf*f*2.2/(f+1.2*(0.25+0.75*sum(d.values())/avg))
    peak=max(scores) or 1
    lex=[v/peak for v in scores]
    semantics=None
    try:
        matrix=document_vectors(texts)
        query=embed([question])[0]
        if any(len(row)!=len(query) for row in matrix):
            raise ValueError("Inconsistent dimensions")
        semantics=[sum(a*b for a,b in zip(query,row)) for row in matrix]
    except FAIL:
        pass
    ranked=[]
    history=bool(terms & {"history","historical","story","past","background","happened"})
    for i,item in enumerate(chunks):
        sim=semantics[i] if semantics else 0
        intro=history and (i==0 or i==4)
        if not (lex[i] or sim>=0.39 or intro):
            continue
        score=(0.58*sim+0.42*lex[i] if semantics else lex[i])+(0.6 if intro else 0)
        ranked.append((score,i))
    if {"gates", "entrances"} & set(tokens(question)):
        specific = [row for row in ranked if
                    {"gates","entrances","darwaja"} & set(docs[row[1]])]
        if specific:
            ranked = specific
    ranked.sort(key=lambda row:-row[0])
    # Reserve space for place-specific evidence when a related article dominates.
    selected = []
    counts = Counter()
    for _,i in ranked:
        item = chunks[i]
        key = item.get("url", "guide")
        if counts[key] >= 2 or any(x["text"] == item["text"] for x in selected):
            continue
        selected.append(item)
        counts[key] += 1
        if len(selected) == 5:
            break
    return selected,("MiniLM + BM25" if semantics else "BM25 keywords")


def search(name, guide, question):
    local=[{"label":"YatraAI · History","text":guide["bio"]}]
    local.extend({"label":f"YatraAI · Highlight {i+1}","text":line} for i,line in enumerate(guide["look"]))
    title=SPECIAL.get(name,guide.get("source","").split("/")[-1])
    remote=[]
    if re.fullmatch(r"[A-Za-z0-9_()'-]+",title):
        try:
            remote=wiki(title,int(time.time()//3600))
        except FAIL:
            pass
    if title in RELATED:
        try:
            remote = remote + related(title,int(time.time()//3600))
        except FAIL:
            pass
    passages,method=rank(name,question,local+remote)
    return passages,method,bool(remote)

# Only curated titles cross the Wikipedia boundary. Include a destination page
# plus up to two related introductions in one additional Action API request.
RELATED = {
    "Sinhagad": ("Battle_of_Sinhagad", "Tanaji_Malusare"),
    "Shaniwar_Wada": ("Bajirao_I", "Peshwa"),
    "Aga_Khan_Palace": ("Aga_Khan_III", "Kasturba_Gandhi"),
    "Purandar_Fort": ("Treaty_of_Purandar_(1665)", "Battle_of_Purandar"),
    "Lohagad": ("Visapur_Fort", "Treaty_of_Purandar_(1665)"),
    "Visapur_Fort": ("Lohagad", "Third_Anglo-Maratha_War"),
    "Rajgad_Fort": ("Shivaji", "Torna_Fort"),
    "Torna_Fort": ("Rajgad_Fort", "Shivaji"),
    "Shivneri_Fort": ("Shivaji", "Jijabai"),
    "Tikona": ("Tung_Fort", "Treaty_of_Purandar_(1665)"),
    "Tung_Fort": ("Tikona",),
    "Rajmachi": ("Bhor_Ghat",),
    "Karnala_Fort": ("Karnala_Bird_Sanctuary",),
    "Karla_Caves": ("Bhaja_Caves", "Chaitya"),
    "Bhaja_Caves": ("Karla_Caves", "Bedse_Caves"),
    "Bedse_Caves": ("Bhaja_Caves", "Karla_Caves"),
    "Pataleshwar": ("Rashtrakuta_dynasty",),
    "Raja_Dinkar_Kelkar_Museum": ("Mastani",),
    "Parvati_Hill": ("Balaji_Baji_Rao",),
    "Chaturshringi_Temple": ("Navaratri",),
    "Jejuri": ("Khandoba",),
    "Korigad": ("Shivaji",),
    "Matheran": ("Matheran_Hill_Railway",),
    "Panshet_Dam": ("Khadakwasla_Dam",),
    "Khadakwasla_Dam": ("Panshet_Dam", "Mutha_River"),
    "Dagadusheth_Halwai_Ganapati_Temple": ("Ganesh_Chaturthi",),
}


@lru_cache(maxsize=64)
def related(title, hour):
    pages = article("|".join(RELATED[title]))["query"]["pages"]
    return [part for page in pages[:2] for part in split_article(page)[:4]]
