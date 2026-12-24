import React, {useEffect, useRef, useState} from 'react'
import {Compass, X} from './assets/icons'
import './Account.css'

const base='http://127.0.0.1:8000/auth'
async function request(path, body, token, signal) {
  const response=await fetch(base+path, {
    method:body?'POST':'GET',
    headers:body?{'Content-Type':'application/json'}:{Authorization:'Bearer '+token},
    body:body?JSON.stringify(body):undefined, signal
  })
  if(!response.ok){
    const errors={409:'This email is already registered. Try logging in.',401:'Incorrect email or password.',422:'Check your email and use a password of 15–128 characters.'}
    throw new Error(errors[response.status] || 'Account service unavailable. Check the FastAPI server.')
  }
  return response.json()
}

export default function Account(){
  const modal=useRef(null)
  const pending=useRef(null)
  const [profile,setProfile]=useState(null)
  const [signup,setSignup]=useState(false)
  const [email,setEmail]=useState('')
  const [name,setName]=useState('')
  const [password,setPassword]=useState('')
  const [visible,setVisible]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [expires,setExpires]=useState(0)
  useEffect(()=>{
    if(!expires)return
    const timer=setTimeout(()=>{
      setProfile(null);setExpires(0);setNotice('Your session ended. Log in again to continue.')
    },Math.max(0,expires-Date.now()))
    return ()=>clearTimeout(timer)
  },[expires])
  function reset(){
    pending.current?.abort()
    pending.current=null
    setPassword('');setVisible(false);setBusy(false);setError('');setSignup(false);setName('');setEmail('')
  }
  async function submit(e){
    e.preventDefault()
    if(pending.current)return
    if(signup&&!name.trim()){setError('Enter your name.');return}
    const controller=new AbortController()
    pending.current=controller
    const timer=setTimeout(()=>controller.abort(),15000)
    const credentials={email:email.trim(),password}
    let registered=false
    setBusy(true);setError('');setNotice('')
    try{
      if(signup){
        await request('/register',{name:name.trim(),...credentials},null,controller.signal)
        registered=true
      }
      const {access_token}=await request('/login',credentials,null,controller.signal)
      const user=await request('/me',null,access_token,controller.signal)
      if(pending.current!==controller)return
      setProfile(user)
      setExpires(Date.now()+30*60*1000)
      setPassword('');setVisible(false)
    }catch(err){
      if(pending.current!==controller)return
      if(registered){setSignup(false);setNotice('Account created. Please log in.')}
      setError(controller.signal.aborted?'Request timed out. Try again.':err instanceof TypeError?'Cannot reach FastAPI. Check that the backend is running on port 8000.':err.message)
    }finally{
      clearTimeout(timer)
      if(pending.current===controller){pending.current=null;setBusy(false)}
    }
  }
  const label=signup?'Sign up':'Log in'
  return <>
    <button className="accountBtn" onClick={()=>modal.current.showModal()}>
      {profile?<><i>{profile.name.slice(0,1).toUpperCase()}</i>Profile</>:'Log in'}
    </button>
    <dialog className="accountPanel" ref={modal} aria-labelledby="accountTitle"
      onClose={reset} onClick={e=>{if(e.target===modal.current)modal.current.close()}}>
      <div className="accountBody">
        <aside><div><Compass size={25}/> YatraAI</div><div>Explore <em>Pune.</em></div></aside>
        <button aria-label="Close account" className="heart" onClick={()=>modal.current.close()}><X size={19}/></button>
        <div className="accountFields">
          <small>YatraAI account</small>
          <h2 id="accountTitle">{profile?'Your profile':signup?'Create an account':'Welcome back'}</h2>
          {profile?<div className="profileBox">
            <b>{profile.name}</b><p>{profile.email}</p>
            <p>You're signed in for this page. Refreshing or closing it ends your session. Saved places stay in this browser.</p>
            <button className="submitAccount" onClick={()=>modal.current.close()}>Explore places</button>
            <button className="switchAccount" onClick={()=>{reset();setProfile(null);setExpires(0);setNotice('You’re logged out.')}}>Log out</button>
          </div>:<>
            <div role="status">{notice}</div>
            <form className="accountForm" onSubmit={submit}>
              {signup&&<label>Full name<input required maxLength={100} autoComplete="name" value={name} onChange={e=>setName(e.target.value)} disabled={busy}/></label>}
              <label>Email address<input required type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)} disabled={busy}/></label>
              <label>Password<div className="passwordRow">
                <input required type={visible?'text':'password'} autoComplete={signup?'new-password':'current-password'} minLength={15} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/>
                <button type="button" onClick={()=>setVisible(!visible)}>{visible?'Hide':'Show'}</button>
              </div></label>
              <p>Use 15–128 characters.</p>
              {error&&<div role="alert">{error}</div>}
              <button disabled={busy} className="submitAccount">{busy?'Please wait…':label}</button>
            </form>
            <button className="switchAccount" disabled={busy} onClick={()=>{setSignup(!signup);setError('');setPassword('');setVisible(false);setNotice('')}}>
              {signup?'Already registered? Log in':'New to YatraAI? Sign up'}
            </button>
          </>}
        </div>
      </div>
    </dialog>
  </>
}
