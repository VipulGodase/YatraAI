import {apiBase} from './apiBase.js'
import React,{useState} from 'react'
import {Compass,ArrowUpRight,ChevronRight} from './assets/icons'
import './DayPlan.css'

const fields=[
  ['limit','Group cap ₹ (optional)',0,10000000],
  ['people','Travellers',1,100],
  ['rate','Travel ₹/km · group',0,10000],
  ['food','Food ₹/person · day',0,100000],
  ['entry','Entry ₹/person · each stop',0,100000],
  ['extras','Extras ₹ · group',0,1000000],
]
const money=value=>'₹'+value.toLocaleString('en-IN')

function Breakdown({cost}){
  return <div className="dayCost">
    <div><strong>Group estimate</strong><strong>{money(cost.total)}</strong></div>
    <div>Travel · ~{cost.km} km round trip<span>{money(cost.transport)}</span></div>
    <div>Food<span>{money(cost.food)}</span></div>
    <div>Entry fees<span>{money(cost.entry)}</span></div>
    <div>Extras<span>{money(cost.extras)}</span></div>
    {cost.remaining!=null&&<div><b>Budget left</b><b>{money(cost.remaining)}</b></div>}
  </div>
}

export default function DayPlan({places,location,saved,photo,show,disabled}){
  const [options,setOptions]=useState({trip_date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date()),allow_unknown:false,hours:6,start:'09:00',pace:'Balanced',interests:[],wish:'',prioritize:false,useLocation:false})
  const [autoFees,setAutoFees]=useState(true)
  const [amounts,setAmounts]=useState({limit:'',people:'1',rate:'12',food:'250',entry:'100',extras:'0'})
  const [reply,setReply]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  function update(changes){setOptions({...options,...changes});setReply(null);setError('')}
  const shortest=reply?.plans[reply.selected]
  const plan=reply?.compare&&shortest?.original?shortest.original:shortest
  async function generate(){
    if(busy)return
    {
      for(const [key,label,min,max] of fields){
        if(key==='entry'&&autoFees&&!options.allow_unknown)continue
        if(key==='limit'&&amounts.limit==='')continue
        const value=Number(amounts[key])
        if(!amounts[key]||!Number.isInteger(value)||value<min||value>max){
          setError(label+' must be a whole number from '+min+' to '+max+'.')
          return
        }
      }
    }
    setBusy(true);setReply(null);setError('')
    const {useLocation,prioritize,...prefs}=options
    try{
      const r=await fetch(apiBase+'/itinerary',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...prefs,budget:{use_fees:autoFees,...Object.fromEntries(fields.map(([key])=>[key,key==='entry'&&autoFees&&!options.allow_unknown?100:amounts[key]===""?null:Number(amounts[key])]))},origin:useLocation&&location?location:null,favourites:prioritize?saved:[]}),signal:AbortSignal.timeout(90000)})
      const data=await r.json()
      if(!r.ok){setError(typeof data.detail==='string'&&[422,503].includes(r.status)?data.detail:'Could not build a trip. Check the planner service and try again.');return}
      if(!data.trip_date){setError('Update itinerary.py and restart FastAPI to enable visit hours.');return}
      setReply({...data,from:useLocation&&location?'your location':'central Pune'})
    }catch(err){setError(err.name==='TimeoutError'?'Planning timed out. Try again without the optional AI preference.':'Planner unavailable. Check FastAPI and try again.')}
    finally{setBusy(false)}
  }
  const categories=[...new Set(places.map(p=>p.category))].sort()
  return <details className="day">
    <summary><Compass size={24}/>Plan a day trip <ChevronRight size={20}/></summary>
    <div className="dayBox">
      <fieldset disabled={busy}>
        <label className="allDay">Visit date · Pune time<input type="date" value={options.trip_date} onChange={e=>update({trip_date:e.target.value})}/></label>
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
        <label className="allDay">Optional AI preference · Cloud mode sends this text and route options to Groq. Leave blank to skip. Avoid personal details.
          <input maxLength={160} placeholder="I like old architecture and quiet courtyards" value={options.wish} onChange={e=>update({wish:e.target.value})}/>
        </label>
        <div className="allDay dayCheck">
          <label><input type="checkbox" checked={options.prioritize} onChange={e=>update({prioritize:e.target.checked})}/>Prioritize saved places</label>
          <label><input type="checkbox" disabled={!location} checked={!!location&&options.useLocation} onChange={e=>update({useLocation:e.target.checked})}/>Start from my location</label>
        </div>
        <div className="allDay dayBudget">
          <label><input type="checkbox" checked={autoFees} onChange={e=>{setAutoFees(e.target.checked);update({})}}/> Use listed Indian adult entry fees</label>
          <p>Travel and food start with example amounts. Edit them below. Leave the cap blank for an estimate without a limit. Add parking and tolls to extras.</p>
          <label><input type="checkbox" checked={options.allow_unknown} onChange={e=>update({allow_unknown:e.target.checked})}/> Include places with unconfirmed hours</label>
          <p>Hours and fees are saved estimates for 10 Pune destinations. Check holiday changes before leaving.</p>
            <div>{fields.map(([key,label,min,max])=>
              <label key={key} hidden={key==='entry'&&autoFees&&!options.allow_unknown}>{key==='entry'&&autoFees?'Unlisted entry ₹/person per stop':label}<input type="number" inputMode="numeric" name={key} min={min} max={max} value={amounts[key]}
                onChange={e=>{setAmounts({...amounts,[key]:e.target.value});update({})}}/></label>)}</div>
        </div>
        <p className="allDay">Default round trip from central Pune. Use My Location above to change the start. Travel estimates use straight-line distances with a road allowance. Check routes, opening hours and access before leaving.</p>
        <button className="allDay makeDay" onClick={generate} disabled={disabled||!options.start||!options.trip_date}>{busy?'Planning…':'Build my itinerary'}</button>
      </fieldset>
      <div className="dayOutput" aria-live="polite">
        {disabled?'Connect to FastAPI to plan your trip.':error||(!reply?'':!plan&&reply.minimum!=null?
          'The lowest estimated round trip costs '+money(reply.minimum)+'. That’s '+money(reply.minimum-Number(amounts.limit))+' over budget.':
          !plan?'No visit fits these hours and filters. Try a later start, a longer trip or other interests. Places without confirmed hours are optional.':
          <>
            <small>{reply.ai?'AI-selected itinerary':plan.cost?.remaining!=null?'Budget itinerary':'Day itinerary'}</small>
            <h3>{options.start} – {plan.return_at}</h3>
            <p>{reply.trip_date} · Round trip from {reply.from} · {plan.total_minutes} min</p>
            {reply.excluded>0&&<p>{reply.excluded} excluded due to closures or missing hours.</p>}
            {plan.orders&&<div className="routeStats">
              <strong>{plan.km} km · {reply.compare?'Original order':'Shortest feasible order'}</strong>
              <p>{plan.orders} {plan.orders===1?'order':'orders'} checked for these stops, including the return. Distances are estimates.</p>
              {shortest.original&&<>
                <p>Estimated distance saved by reordering · {(shortest.original.km-shortest.km).toFixed(2)} km</p>
                <button onClick={()=>setReply({...reply,compare:!reply.compare})}>{reply.compare?'Show shortest order':'Compare original order'}</button>
              </>}
            </div>}
            {plan.cost&&<Breakdown cost={plan.cost}/>}
            {options.wish.trim()&&!reply.manual&&!reply.ai&&<p>AI selection unavailable or only one route fits. The text preference was skipped.</p>}
            {plan.stops.map((s,i)=>{
              const p=places.find(p=>p.id===s.id)
              return <div className="stop" key={s.id}>
                <p><span className="routeNum">{i+1}</span> {s.leg_km!=null&&s.leg_km+' km · '}{s.rest>0?'30 min break + ':''}{s.travel} min estimated travel</p>
                {s.wait>0&&<p className="dayWait">Wait {s.wait} min for the next visiting window</p>}
                <button disabled={!p} onClick={()=>show(p)}>
                  {p&&<img src={photo(p)} alt=""/>}
                  <div>{s.arrival} – {s.leave}<b>{s.name}</b><p>{s.highlight}</p></div><ArrowUpRight size={17}/>
                </button>
                <p className="dayHours">{s.hours} · {money(s.fee)} per person {s.source&&<a href={s.source} target="_blank" rel="noreferrer">Check hours ↗</a>}</p>
                {s.note&&<p>{s.note}</p>}
              </div>
            })}
            <p>{plan.return_km!=null&&plan.return_km+' km · '}{plan.return_minutes} min back · Estimated return {plan.return_at}</p>
            {reply.plans.length>1&&<button className="anotherDay" onClick={()=>setReply({...reply,ai:false,compare:false,selected:(reply.selected+1)%reply.plans.length,manual:true})}>Try another route <ChevronRight size={16}/></button>}
          </>)}
      </div>
    </div>
  </details>
}
