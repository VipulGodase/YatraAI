import {apiBase} from './apiBase.js'
import {useEffect, useRef, useState} from 'react'

const base = apiBase+'/auth'
const guestKey = 'yatra-favorites'
function guestList(){
  try {
    const ids=JSON.parse(localStorage.getItem(guestKey))
    return Array.isArray(ids)?ids.filter(Number.isInteger):[]
  } catch {return []}
}
async function call(path,method='GET',body,id){
  const headers={'X-Yatra':'web'}
  if(id) headers['X-Account']=String(id)
  if(body) headers['Content-Type']='application/json'
  const res=await fetch(base+path,{method,headers,credentials:'include',
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(90000)})
  if(!res.ok){
    const err=new Error('Request failed')
    err.status=res.status
    throw err
  }
  return res.json()
}

export default function useCollection(){
  const [account,setAccount]=useState(null)
  const [guest,setGuest]=useState(guestList)
  const [ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const seq=useRef(0)
  const locked=useRef(false)

  async function restore(){
    if(locked.current)return
    const n=++seq.current
    try{
      const result=await call('/web/me')
      if(seq.current===n){setAccount(result);setMessage('');setReady(true)}
    }catch(e){
      if(seq.current!==n)return
      if(e.status===401){
        setGuest(guestList());setAccount(null);setReady(true);setMessage('')
      }else{
        setReady(false);setMessage('Account sync unavailable. Check the backend and refresh.')
      }
    }
  }
  useEffect(()=>{
    restore()
    window.addEventListener('focus',restore)
    window.addEventListener('pageshow',restore)
    return ()=>{seq.current++;window.removeEventListener('focus',restore);window.removeEventListener('pageshow',restore)}
  },[])

  async function change(fn){
    if(locked.current)return
    locked.current=true;seq.current++;setBusy(true);setMessage('')
    try{return await fn()}
    finally{locked.current=false;setBusy(false)}
  }
  function login(credentials){
    return change(async()=>{
      try{
        setAccount(await call('/web/login','POST',credentials));setReady(true)
      }catch(e){throw new Error(e.status===401?'Incorrect email or password.':'Could not log in. Check FastAPI and refresh the page.')}
    })
  }
  async function logout(){
    return change(async()=>{
      try{
        await call('/web/logout','POST',null,account.profile.id)
        setAccount(null);setGuest(guestList());setReady(true);return true
      }catch{
        setMessage('Logout failed. Reconnect and try again.');return false
      }
    })
  }
  const saved=account?account.saved:guest
  async function toggle(id){
    if(!ready||locked.current)return
    const remove=saved.includes(id)
    if(!account){
      const ids=remove?guest.filter(x=>x!==id):[...guest,id]
      try{localStorage.setItem(guestKey,JSON.stringify(ids));setGuest(ids);setMessage('')}
      catch{setMessage('Browser storage unavailable.')}
      return
    }
    await change(async()=>{
      try{setAccount(await call('/web/favourites/'+id, remove?'DELETE':'PUT',null,account.profile.id))}
      catch(e){
        if(e.status===401||e.status===409){
          setAccount(null);setReady(false);setMessage('Session changed. Refresh to reconnect.')
        }else setMessage('Could not confirm this change. Refresh and check Saved.')
      }
    })
  }
  async function visit(path,method){
    if(!account||!ready||locked.current)return false
    return change(async()=>{
      try{
        setAccount(await call('/web/visits/'+path,method,null,account.profile.id))
        return true
      }catch(e){
        if(e.status===401||e.status===409){
          setAccount(null);setReady(false);setMessage('Session changed. Refresh to reconnect.')
        }else setMessage(e.status===422?'Choose today or an earlier date.':'Could not confirm this change. Refresh and check your history.')
        return false
      }
    })
  }
  return {profile:account?.profile,visits:account?.visits,visit,login,logout,saved,toggle,ready,busy,message}
}
