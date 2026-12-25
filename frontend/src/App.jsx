import {apiBase} from './apiBase.js'
import DayPlan from "./DayPlan.jsx"
import AskGuide from './AskGuide.jsx'
import ForYou from './ForYou.jsx'
import Weather from './Weather.jsx'
import Dashboard from './Dashboard.jsx'
import useCollection from './useCollection'
import Account from "./Account.jsx"
import PlaceMap from './PlaceMap.jsx'
import React, {useEffect, useRef, useState} from 'react'
import {Heart,Compass,MapPin,ArrowUpRight,Search,X,Mountain,Landmark,ChevronLeft,ChevronRight} from './assets/icons'
import './App.css'
import ridge from './assets/R1.webp'
import wada from './assets/S9.webp'
import fort from './assets/S1.webp'
import palace from './assets/A5.webp'

import {punePhotos,PuneCredits} from './punePack/index.jsx'
import guides from './guides.json'
import sample from './preview.json'

const guide = p => guides[p.name] || {star:p.category+' in '+p.city, bio:p.description,look:[]}
const maps = p => 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.name+', '+p.city+', Maharashtra')
const photos = {'Shaniwar Wada':wada,'Sinhagad Fort':fort,'Aga Khan Palace':palace}
const slides = [['Rajgad Fort',ridge],['Shaniwar Wada',wada],['Aga Khan Palace',palace]]
const credits = [
  ['Gadancha Raja, Rajancha Gad.jpg','rohit gowaikar',2],
  ['Shaniwar Wada during sunset.jpg','ny_nihal23',4],
  ['Sinhgad entrance.jpg','Rait at English Wikipedia',3],
  ['Aga Khan Palace Isometric View.jpg','Suraj Biradar',4]
]
const photo = p => p.image_url || photos[p.name] || punePhotos[p.name] || ridge
export default function App(){
  const [userLocation, setUserLocation] = useState(null)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')

  function getLocation() {
    if (locating) return
    if (!navigator.geolocation) {
      setLocationError('Location is unavailable. Open this site on localhost or HTTPS.')
      return
    }
    setLocating(true)
    setLocationError('')
    setUserLocation(null)

    function handleError(error) {
      const messages = {
        1: 'Location permission denied. Allow location in your browser settings and try again.',
        2: 'Location unavailable. Check your device location settings and try again.',
        3: 'Location request timed out. Please try again.'
      }
      setLocationError(messages[error.code] || 'Could not get your location. Please try again.')
      setLocating(false)
    }

    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          setUserLocation({ latitude: coords.latitude, longitude: coords.longitude })
          setLocating(false)
        },
        handleError,
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      )
    } catch (error) {
      handleError(error)
    }
  }

  const [places,setPlaces]=useState(sample)
  const [offline,setOffline]=useState(false)
  const [query,setQuery]=useState('')
  const [category,setCategory]=useState('All')
  const collection=useCollection()
  const {saved,toggle,ready,message}=collection
  const [onlySaved,setOnlySaved]=useState(false)
  const [index,setIndex]=useState(0)
  const [detail,setDetail]=useState(null)
  const dialog=useRef(null)
  const [tab,setTab]=useState('Highlights')
  const [mapMode,setMapMode]=useState(false)
  const [order,setOrder]=useState('default')
  const [loading,setLoading]=useState(true)
  const disabled=!ready||collection.busy||offline||loading
  function show(p){
    setDetail(p)
    setTab('Highlights')
    if(!dialog.current.open)dialog.current.showModal()
    dialog.current.scrollTop=0
  }
  useEffect(()=>{
    const controller=new AbortController()
    if(window.location.protocol==='file:'){setOffline(true);setLoading(false);return}
    setLoading(true)
    const options=userLocation ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(userLocation)} : {}
    fetch(apiBase+'/'+(userLocation?'nearby':'places'),{...options,signal:controller.signal})
      .then(r=>{if(!r.ok) throw Error();return r.json()})
      .then(data=>{
        if(!Array.isArray(data))throw Error()
        if(!controller.signal.aborted){setPlaces(data);setOffline(false);setOrder('default')}
      })
      .catch(()=>{if(!controller.signal.aborted){setPlaces(sample);setOffline(true)}})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    return ()=>controller.abort()
  },[userLocation])
  function browse(favorites){
    setOnlySaved(favorites);setQuery('');setCategory('All')
    document.getElementById('explore').scrollIntoView()
  }
  const results=places.filter(p=>(!onlySaved||(ready&&!offline&&saved.includes(p.id))) &&
    (category==='All'||category===p.category) &&
    [p.name,p.city,p.category,guide(p).star,guide(p).aliases].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  if(order==='az') results.sort((a,b)=>a.name.localeCompare(b.name))
  const current=detail && guide(detail)
  const nearby=!!userLocation&&!offline&&!loading
  const pairs = {'Khadakwasla Dam':'Sinhagad Fort','Sinhagad Fort':'Khadakwasla Dam','Dagdusheth Halwai Ganpati Temple':'Shaniwar Wada','Shaniwar Wada':'Dagdusheth Halwai Ganpati Temple'}
  const related=detail?places.filter(p=>p.id!==detail.id&&(p.category===detail.category||p.city===detail.city||p.name===pairs[detail.name])).sort((a,b)=>Number(b.name===pairs[detail.name])-Number(a.name===pairs[detail.name])).slice(0,2):[]
  return <>
    <style>{`
      button:disabled{opacity:.55;cursor:not-allowed}
      nav.wrap {gap: clamp(14px, 2.4vw, 36px)}
      nav .location-btn {
        background: #ffbc63;
        color: #172f29;
        border-radius: 28px;
        padding: 11px 18px;
        font-weight: 700;
        white-space: nowrap;
      }
      nav .location-btn:hover {background: #ffac42; opacity: 1; transform: translateY(-2px)}
      nav .location-btn:disabled {cursor: wait; opacity: .85}
      .location-status:not(:empty) {
        width: fit-content;
        max-width: 560px;
        display: flex;
        align-items: center;
        gap: 10px;
        background: #0c302ce6;
        color: white;
        margin-top: 14px;
        padding: 10px 15px;
        border-radius: 15px;
        font-size: 14px;
        line-height: 1.5;
      }
      .location-status button {flex-shrink: 0; padding: 4px}
      @media(max-width: 680px){
        nav.wrap {height: auto; min-height: 74px; flex-wrap: wrap; padding: 14px 0; gap: 12px}
        nav.wrap .location-btn {order: 4; width: 100%; padding: 9px 14px}
      }
    `}</style>
    <header style={{'--image':'url('+slides[index][1]+')'}}>
      <nav className="wrap">
        <a className="brand" href="#" onClick={()=>{setOnlySaved(false);setQuery('');setCategory('All')}}><Compass size={33}/>Yatra<b>AI</b></a>
        <button className="explore" onClick={()=>browse(false)}>Explore</button>
        <button type="button" className="location-btn" onClick={getLocation} disabled={locating}>
          <MapPin size={18} />
          {locating ? 'Locating…' : userLocation ? 'Refresh location' : 'My Location'}
        </button>
        <button className="saved" onClick={()=>browse(true)}><Heart size={18}/> Saved {saved.length>0 && saved.length}</button>
        <Account collection={collection} />
      </nav>
      <div className="wrap hero">
        <small>MAHARASHTRA &nbsp; / &nbsp; INDIA</small>
        <h1>Discover <em>Pune.</em></h1>
        <p>Find forts, caves and day trips in and around Pune.</p>
        <form onSubmit={e=>{e.preventDefault();document.getElementById('explore').scrollIntoView()}}>
          <Search color="#60706a" size={22}/>
          <input type="search" aria-label="Search destinations" placeholder="Search places or attractions" value={query} onChange={e=>{setQuery(e.target.value);setOnlySaved(false);setCategory('All')}}/>
          <button>Search</button>
        </form>
        <div role="status" className="location-status">
          {locating && 'Getting your location…'}
          {locationError && locationError}
          {userLocation && (
            <>
              <span>Latitude: {userLocation.latitude.toFixed(4)} · Longitude: {userLocation.longitude.toFixed(4)}</span>
              <button type="button" aria-label="Clear location" onClick={() => setUserLocation(null)}>
                <X size={18} />
              </button>
            </>
          )}
        </div>
      </div>
      <div className="wrap slider">
        <button className="featured" onClick={()=>{const p=places.find(p=>p.name===slides[index][0]);if(p)show(p)}} disabled={!places.some(p=>p.name===slides[index][0])}><MapPin size={16}/>{slides[index][0]} <ArrowUpRight size={16}/></button>
        <button aria-label="Previous photo" onClick={()=>setIndex((index+2)%3)}><ChevronLeft/></button>
        <button aria-label="Next photo" onClick={()=>setIndex((index+1)%3)}><ChevronRight/></button>
      </div>
    </header>
    <main className="wrap" id="explore">
      <DayPlan key={collection.profile?.id??"guest"} places={places} location={userLocation} saved={ready?saved:[]} photo={photo} show={show} disabled={offline||loading}/>
      {ready && collection.profile && !offline && !loading && !onlySaved && !mapMode && !query.trim() && category==="All" && <ForYou key={collection.profile.id} collection={collection} places={places} photo={photo} show={show}/>}
      <div className="toolbar">
        <div><small>{onlySaved?'YOUR COLLECTION':'EXPLORE THE CITY'}</small>
        <h2>{onlySaved?'Saved places':query.trim()?'Search results':'Places to visit'}</h2></div>
        <div className="filters">
          {['All',...new Set(places.map(p=>p.category).sort())].map(c=>
            <button key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}>
              {c==='Fort'?<Mountain size={17}/>:c!=='All'?<Landmark size={16}/>:null}
              {c==='Fort'?'Forts':c}
            </button>)}
        </div>
      </div>
      {message && <p role="alert">{message}</p>}
      {onlySaved&&ready&&<p>{collection.profile?'Saved to your YatraAI account':'Guest favourites on this browser'}</p>}
      <div className="controls">
        <div aria-live="polite">{loading?'Loading places…':results.length+' '+(results.length===1?'place':'places')}{nearby?' · Straight-line distances':''}</div>
        {collection.profile&&ready&&!offline&&!loading&&<Dashboard key={collection.profile.id} collection={collection} places={places} show={show} photo={photo}/>}
        <button className="mapSwitch" aria-pressed={mapMode} onClick={()=>setMapMode(!mapMode)}>
          {mapMode?<Compass size={17}/>:<MapPin size={17}/>}{mapMode?'Show cards':'Show map'}
        </button>
        <button disabled={!results.length} onClick={()=>show(results[Math.floor(Math.random()*results.length)])}><Compass size={17}/>Surprise me</button>
        <select aria-label="Sort places" value={order} onChange={e=>setOrder(e.target.value)}>
          <option value="default">{nearby?'Nearest first':'Featured'}</option><option value="az">Name A–Z</option>
        </select>
      </div>
      {offline&&<p className="notice">Offline preview · Saving and distances need the API.</p>}
      {mapMode && results.length>0 && <PlaceMap places={results} user={userLocation} nearby={nearby} photo={photo} show={show} guide={guide}/>}
      {!mapMode && <div className="grid">
        {results.map(p=><article key={p.id}>
          <button className="open" onClick={()=>show(p)}>
            <span className="picture"><img loading="lazy" src={photo(p)} alt=""/>
              <span className="tag">{p.category}</span>
              <span className="caption"><strong>{p.name}</strong><span><MapPin size={15}/>{p.city}{nearby&&Number.isFinite(p.distance)&&' · '+p.distance+' km away'}</span></span>
            </span>
            <span className="blurb"><small>Main attraction</small>{guide(p).star}</span>
            <span className="bottom"><span>{guide(p).time && 'Allow '+guide(p).time}</span><b>View guide <ArrowUpRight size={16}/></b></span>
          </button>
          <button className="heart" disabled={disabled} aria-pressed={saved.includes(p.id)} aria-label={'Save '+p.name} onClick={()=>toggle(p.id)}><Heart size={20} fill={saved.includes(p.id)?'currentColor':'none'}/></button>
        </article>)}
      </div>}
      {!results.length && <div className="empty">{onlySaved?(!ready||offline?'Reconnect to view saved places.':saved.length?'No saved places match this filter.':'No saved places here yet. Tap a heart to save a place.'):'No places found.'} <button onClick={()=>browse(false)}>Show all places</button></div>}
      <footer><PuneCredits/><details><summary>Photo credits</summary>Photos resized and converted to WebP under their original licenses.
        {credits.map(([file,author,v])=><p key={file}><a href={'https://commons.wikimedia.org/wiki/File:'+file.replaceAll(' ','_')}>{file}</a> by {author} · <a href={'https://creativecommons.org/licenses/by-sa/'+v+'.0/'}>CC BY-SA {v}.0</a></p>)}
      </details></footer>
    </main>
    <dialog onClose={()=>setTab("Highlights")} ref={dialog} aria-label={detail?.name} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      {detail&&<div className="spread">
        <div className="cover">
          <img src={photo(detail)} alt={detail.name}/>
          <div className="title"><small>{detail.category} · {detail.city}</small><h2>{detail.name}</h2>
            {current.time&&<p>Suggested visit · {current.time}</p>}
          </div>
        </div>
        <button className="heart" aria-label="Close guide" onClick={()=>dialog.current.close()}><X/></button>
        <section>
          <small>Main attraction</small><h3>{current.star}</h3>
          <div className="tabs">{['Highlights','Plan a visit','Weather','Ask guide'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</div>
          {tab==='Ask guide'?<AskGuide key={detail.id} place={detail} />:tab==='Weather'?<Weather key={detail.id} place={detail}/>:tab==='Highlights'?<>
            <p>{current.bio||detail.description}</p>
            {current.look.map((item,i)=><div className="line" key={item}><b>0{i+1}</b>{item}</div>)}
          </>:<>
            <h4>Before you go</h4>
            <p>{current.tip||detail.description}</p>
            <p>Check opening hours, entry fees and access before leaving. Visit estimates exclude travel from home.</p>
            {nearby && Number.isFinite(detail.distance)&&<p>{detail.distance} km from your location in a straight line.</p>}
            {!!related.length&&<h4>Explore next</h4>}
            {related.map(p=><button className="other" onClick={()=>show(p)} key={p.id}><img src={photo(p)} alt=""/>{p.name}<ChevronRight size={17}/></button>)}
          </>}
          {tab!=='Weather'&&current.source&&<a className="read" href={current.source} target="_blank" rel="noreferrer">Further reading <ArrowUpRight size={14}/></a>}
          {collection.profile&&ready&&!offline&&!loading&&<Dashboard key={collection.profile.id+'-'+detail.id} collection={collection} places={places} initial={detail} show={show} photo={photo}/>}
          {message&&<p role="alert">{message}</p>}<div className="actions">
            <button disabled={disabled} aria-pressed={saved.includes(detail.id)} onClick={()=>toggle(detail.id)}><Heart size={17} fill={saved.includes(detail.id)?'currentColor':'none'}/>{saved.includes(detail.id)?'Saved':'Save'}</button>
            <a href={maps(detail)} target="_blank" rel="noreferrer">Google Maps <ArrowUpRight size={17}/></a>
          </div>
        </section>
      </div>}
    </dialog>
  </>
}
