import React,{useState,useRef} from 'react'
import {Compass, X, ArrowUpRight} from './assets/icons'
import './Dashboard.css'

const indiaDay=()=>new Date(Date.now()+330*60000).toISOString().slice(0,10)
const pretty=day=>new Date(day+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})

export default function Dashboard({collection,places,initial,show,photo}){
  const {profile,visits,saved,visit,busy,message}=collection
  const panel=useRef(null)
  const [chosen,setChosen]=useState(initial?.id||'')
  const [day,setDay]=useState(indiaDay)
  const [tab,setTab]=useState('History')
  const [note,setNote]=useState('')
  const [confirm,setConfirm]=useState(null)
  const byId=new Map(places.map(p=>[p.id,p]))
  const history=visits||[]
  const unique=new Set(history.map(v=>v.place_id))
  const visited=[...unique].map(id=>byId.get(id)).filter(Boolean)
  const categories=[...new Set(visited.map(p=>p.category))]
  const duplicate=history.some(v=>v.place_id===Number(chosen)&&v.day===day)
  function open(){
    setChosen(initial?.id||'');setDay(indiaDay());setNote('');setConfirm(null)
    setTab('History');panel.current.showModal();panel.current.scrollTop=0
  }
  async function add(){
    if(!chosen||!day||duplicate)return
    setNote('')
    if(await visit(chosen+'/'+day,'PUT')){
      setTab('History');setNote('Added '+byId.get(Number(chosen)).name+' · '+pretty(day))
    }
  }
  async function remove(id){
    setNote('')
    if(await visit(String(id),'DELETE')){setConfirm(null);setNote('Visit removed.')}
  }
  return <>
    <button className="travelBtn" onClick={open}><Compass size={17}/>{initial?'Log a visit':'My dashboard'}</button>
    <dialog className="journal" ref={panel} aria-label="My travel dashboard" onClick={e=>{if(e.target===panel.current)panel.current.close()}}>
      <div>
        <div className="journalTop">
          <small>My travel dashboard</small>
          <h2>{profile.name}’s travels</h2>
          <button className="heart" aria-label="Close dashboard" onClick={()=>panel.current.close()}><X size={19}/></button>
          <div className="totals">
            {[[unique.size,'Places visited'],[history.length,'Total visits'],[saved.length,'Saved places']].map(([n,label])=><div key={label}><b>{n}</b>{label}</div>)}
          </div>
        </div>
        <div className="journalBody">
          {!visits?<p>Update the Step 21 backend and restart FastAPI to enable visit history.</p>:<>
          <div className="logRow">
            <label>Destination<select value={chosen} onChange={e=>{setChosen(e.target.value);setNote('')}} disabled={busy}>
              <option value="">Choose a place</option>
              {[...places].sort((a,b)=>a.name.localeCompare(b.name)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
            <label>Visit date<input type="date" max={indiaDay()} value={day} disabled={busy} onChange={e=>{setDay(e.target.value);setNote('')}}/></label>
            <button disabled={busy||!chosen||!day||day>indiaDay()||duplicate} onClick={add}>Add visit</button>
          </div>
          <div role="status">{message||note||(duplicate?'Already logged for this date.':day>indiaDay()?'Select today or an earlier date.':'')}</div>
          <div className="journalTabs">{['History','Saved','Statistics'].map(k=><button key={k} aria-pressed={tab===k} onClick={()=>{setTab(k);setConfirm(null);setNote('')}}>{k}</button>)}</div>
          {tab==='Statistics'?<div>
            <p>You’ve visited {visited.length} of {places.length} destinations. Repeat visits count once per place in this breakdown.</p>
            {categories.map(c=>{
              const count=visited.filter(p=>p.category===c).length
              return <div key={c} className="statRow">{c}<progress value={count} max={visited.length}/><b>{count}</b></div>
            })}
          </div>:<>
            {tab==='History'&&!history.length&&<p>No visits yet. Choose a destination and date above to record your first trip.</p>}
            {tab==='Saved'&&!saved.length&&<p>Tap the heart on a destination to save it here.</p>}
            {(tab==='History'?history:saved.map(id=>({place_id:id,id}))).map(v=>{
              const p=byId.get(v.place_id)
              if(!p)return null
              return <div className="journalItem" key={v.id}>
                <button onClick={()=>{panel.current.close();show(p)}}>
                  <img src={photo(p)} alt=""/><div>{p.name}<div>{v.day?pretty(v.day):p.city}</div></div><ArrowUpRight size={16}/>
                </button>
                {v.day&&(confirm===v.id?<div className="verifyRemove">
                  <button disabled={busy} onClick={()=>remove(v.id)}>Confirm removal</button>
                  <button onClick={()=>setConfirm(null)}>Cancel</button></div>:
                  <button className="removeVisit" onClick={()=>setConfirm(v.id)}>Remove</button>)}
              </div>
            })}
          </>}
          </>}
        </div>
      </div>
    </dialog>
  </>
}
