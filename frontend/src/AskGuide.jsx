import {apiBase} from './apiBase.js'
import React,{useState,useRef,useEffect} from 'react'
import {Compass} from './assets/icons'
import './AskGuide.css'

const sourceStyle={display:'inline',padding:0,background:'none',color:'#105949',textDecoration:'underline'}

export default function AskGuide({place}){
  const [question,setQuestion]=useState('')
  const [asked,setAsked]=useState('')
  const [result,setResult]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [context,setContext]=useState(null)
  const [sentContext,setSentContext]=useState(null)
  const pending=useRef(null)
  useEffect(()=>()=>{pending.current?.abort();pending.current=null},[])
  async function ask(text,previous=context){
    const q=text.trim()
    if(q.length<2||pending.current)return
    const controller=new AbortController()
    pending.current=controller
    const timer=setTimeout(()=>controller.abort(),100000)
    setSentContext(previous);setContext(null)
    setBusy(true);setResult(null);setAsked(q);setError('');setQuestion('')
    try{
      const r=await fetch(apiBase+'/guide/ask',{
        method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
        body:JSON.stringify({place:place.name,question:q,previous})
      })
      if(!r.ok)throw Error()
      const data=await r.json()
      if(pending.current===controller)setResult(data)
    }catch{
      if(pending.current===controller)setError('Guide unavailable. Check FastAPI and the /guide/ask route, then try again.')
    }finally{
      clearTimeout(timer)
      if(pending.current===controller){pending.current=null;setBusy(false)}
    }
  }
  return <div className="askGuide">
    <div className="guideIntro"><Compass size={21}/><b>Ask about {place.name}</b></div>
    <p>Cloud mode may send your question, optional previous exchange, destination and guide passages to Groq. Avoid personal details.</p>
    <div className="prompts">{['What is the history?','What should I see?','What’s special and nearby?','Any visit tips?'].map(q=>
      <button key={q} disabled={busy} onClick={()=>ask(q,null)}>{q}</button>)}</div>
    <div aria-live="polite">
      {sentContext&&<div className="guideCheck">Following up on “{sentContext.question}”</div>}
      {asked&&<div className="asked">{asked}</div>}
      {busy&&<div role="status">Finding passages and checking the guide…</div>}
      {error&&<div role="alert">{error}<button onClick={()=>ask(asked,sentContext)}>Retry</button></div>}
      {result&&<div className="guideReply">
        <small>{result.mode==='local'?'YatraAI guide':result.mode==='generated'?(result.provider==='groq'?'Groq AI answer':'Local AI answer'):result.mode==='excerpts'?'Source excerpts':'Guide limit'}</small>
        <p>{result.answer}</p>
        {result.method&&<div className="guideCheck">{result.method}{result.method!=='Local guide'&&(result.wikipedia?' · Wikipedia + local guide':' · Local guide only')}</div>}
        {result.excerpts?.some(item=>item.url)&&<div className="guideCheck">
          Shortened Wikipedia passages · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer" style={sourceStyle}>CC BY-SA 4.0</a>
        </div>}
        {result.nearby?.length>0 && <>
          <ol style={{paddingLeft:22}}>
            {result.nearby.map(p=><li key={p.name} style={{marginBottom:9}}>
              <a href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.name+', Maharashtra, India')}
                 target="_blank" rel="noreferrer" style={{display:'inline',padding:0,background:'none',color:'#105949',textDecoration:'underline'}}>{p.name}</a>
              {' · '+p.km.toFixed(1)+' km'}
            </li>)}
          </ol>
          <div className="guideCheck">Road distances may be longer. Tap a name to open Google Maps.</div>
        </>}
        {result.excerpts.length>0&&<details open={result.mode!=='generated'}>
          <summary>Source passages ({result.excerpts.length})</summary>
          {result.excerpts.map((item,i)=><div key={i}>
            <b>[{i+1}] {item.label}</b> · {item.text}
            {item.url&&<div><a href={item.url} target="_blank" rel="noreferrer" style={sourceStyle}>Article &amp; contributors ↗</a></div>}
          </div>)}
        </details>}
        {result.mode==='generated'&&<div className="guideCheck">Check the passages above for accuracy.</div>}
      </div>}
    </div>
    {result&&['local','generated','excerpts'].includes(result.mode)&&<div className="guideFollow">
      <button type="button" aria-pressed={!!context} onClick={()=>{
        setContext(context?null:{question:asked,answer:result.answer.slice(0,900)})
      }}>{context?'Cancel follow-up':'Ask a follow-up'}</button>
      {context&&<span>Including only the last question and answer.</span>}
    </div>}
    <form className="guideForm" onSubmit={e=>{e.preventDefault();ask(question)}}>
      <input aria-label="Ask about the destination" placeholder={context?"Ask a follow-up…":"Ask a question…"} value={question} disabled={busy} maxLength={300} onChange={e=>setQuestion(e.target.value)}/>
      <button disabled={busy||question.trim().length<2}>Ask</button>
    </form>
  </div>
}
