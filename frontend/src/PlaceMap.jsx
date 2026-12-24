import React, { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './PlaceMap.css'
import {ArrowUpRight, Compass, MapPin} from './assets/icons'

function valid(p) {
  return Number.isFinite(p.latitude) && Math.abs(p.latitude)<=90 &&
    Number.isFinite(p.longitude) && Math.abs(p.longitude)<=180
}
const point = p => [p.latitude, p.longitude]

export default function PlaceMap({places, user, nearby, photo, show, guide}) {
  const host = useRef(null)
  const map = useRef(null)
  const pins = useRef([])
  const rail = useRef(null)
  const [selected, select] = useState(null)
  const [failed, setFailed] = useState(false)
  const visible = places.filter(valid)
  // Keep the viewport in place when opening a guide or saving a favourite.
  const signature = JSON.stringify(visible.map(p=>[p.id,p.name,...point(p)]))
  const active = visible.find(p=>p.id===selected) || visible[0]

  function fit() {
    const coords = visible.map(point)
    if (user) coords.push(point(user))
    if (coords.length) map.current.fitBounds(coords,{paddingTopLeft:[32,72],paddingBottomRight:[32,135],maxZoom:14,animate:false})
  }

  useEffect(()=>{
    const m = L.map(host.current,{scrollWheelZoom:false, zoomControl:false}).setView([18.52,73.86],10)
    map.current=m
    L.control.zoom({position:'topright'}).addTo(m)
    const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    })
    let loaded=0
    tiles.on('loading',()=>{loaded=0})
    tiles.on('tileload',()=>{loaded++;setFailed(false)})
    tiles.on('load',()=>setFailed(loaded===0))
    tiles.addTo(m)
    const observer=new ResizeObserver(()=>m.invalidateSize({pan:false}))
    observer.observe(host.current)
    return ()=>{observer.disconnect();tiles.off('tileload');tiles.off('load');m.remove();map.current=null}
  },[])

  useEffect(()=>{
    const m=map.current
    const group=L.layerGroup().addTo(m)
    if(user){
      L.circleMarker(point(user),{radius:10,color:'white',weight:3,fillColor:'#1766dc',fillOpacity:1})
        .addTo(group).bindTooltip('Your location')
    }
    pins.current=visible.map((p,i)=>{
      const marker=L.marker(point(p),{
        title:p.name,
        icon:L.divIcon({className:'placePin',html:String(i+1),iconSize:[30,30],iconAnchor:[15,15]})
      }).addTo(group)
      marker.getElement().setAttribute('aria-label',p.name)
      const label=document.createElement('div')
      label.textContent=p.name
      marker.bindTooltip(label,{direction:'top',offset:[0,-15]})
      marker.on('click',()=>{
        select(p.id)
        if(m.getZoom()<12) m.setView(point(p),12,{animate:false})
        const row=rail.current?.children[i]
        if(row) rail.current.scrollTop=row.offsetTop-8
      })
      return marker
    })
    select(visible[0]?.id)
    if(rail.current) rail.current.scrollTop=0
    fit()
    return ()=>{group.remove()}
  },[signature,user])

  useEffect(()=>{
    pins.current.forEach((pin,i)=>{
      const on=visible[i]?.id===active?.id
      pin.getElement()?.classList.toggle('pinOn',on)
      pin.setZIndexOffset(on?1000:0)
    })
  },[active?.id,signature,user])

  return <div className="atlas">
    <div className="canvasWrap">
      <div className="mapSurface" ref={host} aria-label="Destination map"/>
      <div className="mapTools">
        <button onClick={fit}><Compass size={16}/>Fit all</button>
        {user&&<button onClick={()=>map.current.setView(point(user),14)}><i/>My location</button>}
      </div>
      {failed&&<div className="tileNotice">Map tiles unavailable. Check your internet connection or use the place list.</div>}
      {active&&<button className="focusPlace" onClick={()=>show(active)}>
        <img src={photo(active)} alt=""/>
        <div><b>{active.name}</b><div>{guide(active).star}</div></div>
        <ArrowUpRight size={20}/>
      </button>}
    </div>
    <div className="mapSide">
      <div className="mapHeading"><MapPin size={17}/> {visible.length} on the map</div>
      <div className="mapList" ref={rail}>
        {visible.map((p,i)=><button key={p.id} aria-pressed={active?.id===p.id}
          onClick={()=>{select(p.id);map.current.setView(point(p),Math.max(map.current.getZoom(),13),{animate:false})}}>
          <b>{i+1}</b><img src={photo(p)} loading="lazy" alt=""/>
          <div>{p.name}<div>{p.category}{nearby&&Number.isFinite(p.distance)?' · '+p.distance+' km': ' · '+p.city}</div></div>
        </button>)}
      </div>
      {visible.length!==places.length&&<p>Some places have no map coordinates. Use Show cards to see them.</p>}
    </div>
  </div>
}
