import React,{useState,useEffect} from 'react'
import './Weather.css'

const cache = new Map()
const ttl = 15 * 60 * 1000
const fmt = (value, unit='°') => Number.isFinite(value) ? Math.round(value)+unit : '—'

function condition(code) {
  if(code===0)return 'Clear sky'
  if(code===1)return 'Mainly clear'
  if(code===2)return 'Partly cloudy'
  if(code===3)return 'Overcast'
  if([45,48].includes(code))return 'Fog'
  if([51,53,55].includes(code))return 'Drizzle'
  if([56,57,66,67].includes(code))return 'Freezing rain'
  if([61,63,65].includes(code))return 'Rain'
  if([71,73,75,77,85,86].includes(code))return 'Snow'
  if([80,81,82].includes(code))return 'Showers'
  if([95,96,99].includes(code))return 'Thunderstorms'
  return 'Unavailable'
}

function Sky({code,night=false,size=22}){
  const clear=code===0||code===1
  return <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {clear ? night ? <path d="M27 20A12 12 0 0 1 12 5a12 12 0 1 0 15 15Z"/> : <>
    <circle cx="16" cy="16" r="7"/><path d="M16 2v4m0 20v4M2 16h4m20 0h4M6 6l3 3m14 14 3 3M6 26l3-3M23 9l3-3"/></> : <>
    <path d="M8 20a6 6 0 0 1-1-12 8 8 0 0 1 15 2 5 5 0 1 1 1 10Z"/>
    {code>=95?<path d="M17 17l-4 7h6l-4 6"/>:code>=51?<path d="M10 24l-2 4m9-4-2 4m9-4-2 4"/>:code>=45?<path d="M6 24h20M9 28h14"/>:null}
    </>}
  </svg>
}

export default function Weather({place}){
  const {latitude:lat,longitude:lon}=place
  const [data,setData]=useState(null)
  const [error,setError]=useState('')
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180){
      setError('This destination has no valid coordinates.')
      return
    }
    let active=true
    const controller=new AbortController()
    const query=new URLSearchParams({
      latitude:lat,longitude:lon,
      current:'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day',
      daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
      timezone:'Asia/Kolkata',forecast_days:5
    })
    const key=lat+','+lon
    const cached=cache.get(key)
    let refresh,timeout
    function display(value,expires){
      setData(value);setError('')
      refresh=setTimeout(()=>setRevision(v=>v+1),Math.max(1,expires-Date.now()))
    }
    if(cached && cached.expires>Date.now()) display(cached.value,cached.expires)
    else{
      setError('');setData(null)
      timeout=setTimeout(()=>controller.abort(),12000)
      fetch('https://api.open-meteo.com/v1/forecast?'+query,{signal:controller.signal})
        .then(async response=>{
          if(!response.ok)throw new Error()
          const value=await response.json()
          if(!active)return
          if(!Number.isFinite(value.current?.temperature_2m)||!value.current.time||!Array.isArray(value.daily?.time)||!value.daily.time.length)throw new Error()
          const expires=Date.now()+ttl
          cache.set(key,{value,expires})
          display(value,expires)
        })
        .catch(()=>{if(active)setError('Weather is unavailable. Check your connection or try again later.')})
        .finally(()=>clearTimeout(timeout))
    }
    return ()=>{active=false;controller.abort();clearTimeout(refresh);clearTimeout(timeout)}
  },[lat,lon,revision])
  if(error)return <div className="forecast" role="status">{error}<button className="retryWeather" onClick={()=>setRevision(v=>v+1)}>Try again</button></div>
  if(!data)return <div className="forecast" role="status">Getting weather for {place.name}…</div>
  const {current:c,daily:d}=data
  return <div className="forecast">
    <div className={'wxNow'+(c.is_day?'':' night')}>
      <div className="wxDate">Local time · {c.time.slice(11,16)} IST</div>
      <div className="wxReading"><Sky code={c.weather_code} night={!c.is_day} size={38}/><b>{fmt(c.temperature_2m,'°C')}</b>{condition(c.weather_code)}</div>
      <div className="wxMetrics">
        <div>Feels like<b>{fmt(c.apparent_temperature,'°C')}</b></div>
        <div>Humidity<b>{fmt(c.relative_humidity_2m,'%')}</b></div>
        <div>Wind<b>{fmt(c.wind_speed_10m,' km/h')}</b></div>
      </div>
    </div>
    <div className="wxRow wxHead"><b>5 days</b><b>Conditions</b><b>Rain*</b><b>Low / High</b></div>
    {d.time.map((day,i)=><div className="wxRow" key={day}>
      <b>{i===0?'Today':new Date(day+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric'})}</b>
      <div><Sky code={d.weather_code?.[i]}/>{condition(d.weather_code?.[i])}</div>
      <div>{fmt(d.precipitation_probability_max?.[i],'%')}</div>
      <div>{fmt(d.temperature_2m_min?.[i])} / <b>{fmt(d.temperature_2m_max?.[i])}</b></div>
    </div>)}
    <div className="wxSource">* Highest hourly chance of precipitation. Model estimates from <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Values rounded.</div>
  </div>
}
