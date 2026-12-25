import React,{useState} from 'react'
import {Compass,ArrowUpRight,ChevronRight} from './assets/icons'
import './DayPlan.css'

export default function DayPlan({places,location,saved,photo,show,disabled}){
  const [options,setOptions]=useState({hours:6,start:'09:00',pace:'Balanced',interests:[],wish:'',prioritize:false,useLocation:false})
  const [reply,setReply]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  function update(changes){setOptions({...options,...changes});setReply(null);setError('')}
  const plan=reply?.plans[reply.selected]
  async function generate(){
    if(busy)return
    setBusy(true);setReply(null);setError('')
    const {useLocation,prioritize,...prefs}=options
    try{
      const r=await fetch('http://127.0.0.1:8000/itinerary',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...prefs,origin:useLocation?location:null,favourites:prioritize?saved:[]}),signal:AbortSignal.timeout(40000)})
      const data=await r.json()
      if(!r.ok){setError(typeof data.detail==='string'&&r.status===422?data.detail:'Check that the itinerary router is installed in FastAPI.');return}
      setReply({...data,from:useLocation?'your location':'central Pune'})
    }catch{setError('Planner unavailable. Check FastAPI and try again.')}
    finally{setBusy(false)}
  }
  const categories=[...new Set(places.map(p=>p.category))].sort()
  return <details className="day">
    <summary><Compass size={24}/>Plan a day trip <ChevronRight size={20}/></summary>
    <div className="dayBox">
      <fieldset disabled={busy}>
        <label>Start time<input type="time" value={options.start} onChange={e=>update({start:e.target.value})}/></label>
        <label>Available time<select value={options.hours} onChange={e=>update({hours:Number(e.target.value)})}>
          {Array.from({length:12},(_,i)=><option key={i} value={i+1}>{i+1} hr</option>)}</select></label>
        <label>Pace<select value={options.pace} onChange={e=>update({pace:e.target.value})}>{['Relaxed','Balanced','Quick'].map(p=><option key={p}>{p}</option>)}</select></label>
        <div className="allDay"><b>Interests</b> · Leave blank for all categories
          <div className="dayTags">{categories.map(c=>{
            const on=options.interests.includes(c)
            return <button key={c} aria-pressed={on} onClick={()=>update({interests:on?options.interests.filter(k=>k!==c):[...options.interests,c]})}>{c}</button>
          })}</div>
        </div>
        <label className="allDay">Trip preference for local AI (optional)
          <input maxLength={160} placeholder="I like old architecture and quiet courtyards" value={options.wish} onChange={e=>update({wish:e.target.value})}/>
        </label>
        <div className="allDay dayCheck">
          <label><input type="checkbox" checked={options.prioritize} onChange={e=>update({prioritize:e.target.checked})}/>Prioritize saved places</label>
          <label><input type="checkbox" disabled={!location} checked={!!location&&options.useLocation} onChange={e=>update({useLocation:e.target.checked})}/>Start from my location</label>
        </div>
        <p className="allDay">Default round trip from central Pune. Use My Location above to change the start. Travel estimates use straight-line distances with a road allowance. Check routes, opening hours and access before leaving.</p>
        <button className="allDay makeDay" onClick={generate} disabled={disabled||!options.start}>{busy?'Planning…':'Build my itinerary'}</button>
      </fieldset>
      <div className="dayOutput" aria-live="polite">
        {disabled?'Connect to FastAPI to plan your trip.':error||(!reply?'':!plan?'No round trip fits. Allow more time or broaden your interests.':
          <>
            <small>{reply.ai?'AI-selected itinerary':'Time-based itinerary'}</small>
            <h3>{options.start} – {plan.return_at}</h3>
            <p>Round trip from {reply.from} · {plan.total_minutes} min</p>
            {options.wish.trim()&&!reply.manual&&!reply.ai&&<p>AI selection unavailable or only one route fits. The text preference was skipped.</p>}
            {plan.stops.map(s=>{
              const p=places.find(p=>p.id===s.id)
              return <div className="stop" key={s.id}>
                <p>{s.rest>0?'30 min break + ':''}{s.travel} min estimated travel</p>
                <button disabled={!p} onClick={()=>show(p)}>
                  {p&&<img src={photo(p)} alt=""/>}
                  <div>{s.arrival} – {s.leave}<b>{s.name}</b><p>{s.highlight}</p></div><ArrowUpRight size={17}/>
                </button>
              </div>
            })}
            <p>{plan.return_minutes} min back · Estimated return {plan.return_at}</p>
            {reply.plans.length>1&&<button className="anotherDay" onClick={()=>setReply({...reply,ai:false,selected:(reply.selected+1)%reply.plans.length,manual:true})}>Try another route <ChevronRight size={16}/></button>}
          </>)}
      </div>
    </div>
  </details>
}
