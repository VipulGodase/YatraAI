import {apiBase} from './apiBase.js'
import React, {useEffect, useState} from 'react'
import {ArrowUpRight} from './assets/icons'
import './ForYou.css'

export default function ForYou({collection,places,photo,show}){
  const [items,setItems]=useState(null)
  const [error,setError]=useState(false)
  const [retry,setRetry]=useState(0)
  const account=collection.profile.id
  const activity=JSON.stringify([collection.saved,collection.visits?.map(v=>v.place_id)])
  const hasActivity=Boolean(collection.saved.length || collection.visits?.length)

  useEffect(()=>{
    if(!hasActivity)return
    const controller=new AbortController()
    let active=true
    setError(false)
    setItems(null)
    const timer=setTimeout(()=>controller.abort(),10000)
    fetch(apiBase+'/auth/web/recommendations',{
      credentials:'include',cache:'no-store',signal:controller.signal,
      headers:{'X-Yatra':'web','X-Account':String(account)}
    }).then(async r=>{
      if(!r.ok)throw Error()
      const data=await r.json()
      if(!Array.isArray(data))throw Error()
      if(active)setItems(data)
    }).catch(()=>{if(active)setError(true)}).finally(()=>clearTimeout(timer))
    return ()=>{active=false;controller.abort();clearTimeout(timer)}
  },[account,activity,hasActivity,retry])

  const picks=(items||[]).map(item=>({...item,place:places.find(p=>p.id===item.place_id)})).filter(x=>x.place)
  return <aside className="forYou" aria-label="Recommendations">
    <div className="pickHead"><h3>Picked for you</h3>
      <details><summary>How it works</summary><p>We compare descriptions, categories and cities with your favourites and visit history. Saves have twice the weight of visits. Places you’ve already saved or visited are excluded.</p></details>
    </div>
    <div aria-live="polite">
      {!hasActivity?<p>Tap a heart or log your first visit to get suggestions here.</p>:
        error?<p>Couldn’t load suggestions. <button onClick={()=>setRetry(n=>n+1)}>Try again</button></p>:
        !items?<p>Finding similar places…</p>:
        !picks.length?<p>No new matches yet. Save a different type of destination to explore more.</p>:
        <div className="pickRow">{picks.map(({place,reason})=>
          <button key={place.id} onClick={()=>show(place)}>
            <img alt="" src={photo(place)}/>
            <div><b>{place.name}</b><div>{reason}</div></div>
            <ArrowUpRight size={16}/>
          </button>)}</div>}
    </div>
  </aside>
}
