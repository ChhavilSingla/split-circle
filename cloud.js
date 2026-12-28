// Only public Web App configuration belongs here. Enable after deploying owner-only rules.
const firebaseConfig=null

function entryDiff(before,after){
  const previous=new Map(before.map(row=>[row.id,JSON.stringify(row)]))
  const next=new Map(after.map(row=>[row.id,JSON.stringify(row)]))
  return [...new Set([...previous.keys(),...next.keys()])]
    .filter(id=>previous.get(id)!==next.get(id))
    .map(id=>({id,before:previous.get(id),after:next.get(id)}))
}

async function connectAccount(config){
  const status=el('syncStatus'),login=el('login'),logout=el('logout'),copy=el('copyLocal')
  const guest=()=>JSON.parse(localStorage.getItem(key)||'[]')
  const footer=el('privacy').textContent
  el('account').hidden=false
  status.textContent='Connecting…'
  const base='https://www.gstatic.com/firebasejs/12.7.0/'
  const [sdk,authSDK,dbSDK]=await Promise.all(['app','auth','firestore'].map(name=>import(base+'firebase-'+name+'.js')))
  const app=sdk.initializeApp(config)
  const auth=authSDK.getAuth(app),db=dbSDK.getFirestore(app)
  let unsubscribe=()=>{}
  login.onclick=async()=>{
    login.disabled=true
    try{
      const provider=new authSDK.GoogleAuthProvider()
      provider.setCustomParameters({prompt:'select_account'})
      await authSDK.signInWithPopup(auth,provider)
    }catch{
      status.textContent='Sign-in did not finish. Allow pop-ups and try again.'
    }finally{login.disabled=false}
  }
  logout.onclick=()=>authSDK.signOut(auth).catch(()=>status.textContent='Could not sign out. Try again.')
  authSDK.onAuthStateChanged(auth,user=>{
    unsubscribe()
    unsubscribe=()=>{}
    for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close()
    editing=null
    form.reset()
    el('payers').replaceChildren()
    el('custom').replaceChildren()
    el('preview').replaceChildren()
    el('paymentForm').reset()
    el('search').value=category=''
    el('message').textContent=''
    login.disabled=false
    login.hidden=!!user
    logout.hidden=!user
    logout.disabled=false
    copy.hidden=true
    copy.onclick=null
    el('identity').textContent=user?user.email:'This device'
    el('privacy').textContent=user?'Personal account · Changes sync online across your signed-in devices.':footer
    cloudSession=null
    if(!user){
      status.textContent='Local only · Sign in to sync across devices.'
      loadRecords(guest(),localStorage.getItem(activeKey)||'original')
      return
    }
    const entries=dbSDK.collection(db,'users',user.uid,'entries')
    let confirmed=[],ready=false,busy=false,selected=null
    const session={commit,select:id=>{selected=id}}
    cloudSession=session
    const active=()=>cloudSession===session && auth.currentUser?.uid===user.uid
    function draw(){
      loadRecords(confirmed,selected)
      if(confirmed.length&&!busy)selected=activeId
      copy.hidden=!ready||!guest().length
      copy.disabled=logout.disabled=busy
      status.textContent=busy?'Saving…':ready?'Synced · '+rows.length+' entries':'Waiting for an online connection…'
    }
    draw()
    unsubscribe=dbSDK.onSnapshot(entries,{includeMetadataChanges:true},snapshot=>{
      if(!active()||snapshot.metadata.hasPendingWrites)return
      ready=!snapshot.metadata.fromCache
      try{
        confirmed=snapshot.docs.map(doc=>{
          const {created,payload}=doc.data()
          const row=JSON.parse(payload)
          if(row.id!==doc.id||!/^[a-zA-Z0-9_-]{1,100}$/.test(row.id)||
            (row.kind==='group'?
              typeof row.title!=='string'||typeof row.date!=='string':
              !['title','date','category','payer','people'].every(k=>typeof row[k]==='string')||
            (row.payment?(row.payers||row.mode||row.exact||checkPayment(row.payer,row.people,paise(row))):checkBill(row))))throw Error()
          return {row,created}
        }).sort((a,b)=>a.created-b.created||a.row.id.localeCompare(b.row.id)).map(item=>item.row)
        draw()
      }catch{
        ready=false
        status.textContent='Invalid entry. Sync paused.'
      }
    },()=>{
      if(!active())return
      ready=false
      status.textContent='Sync unavailable. Sign out and reconnect.'
    })
    async function commit(next,id=activeId){
      const diff=entryDiff(confirmed,next)
      if(!active()||!ready||busy||!navigator.onLine||diff.length>400){
        draw()
        alert('Not saved. Wait for sync and an internet connection. Copy up to 400 entries at once.')
        return
      }
      busy=true
      draw()
      try{
        await dbSDK.runTransaction(db,async tx=>{
          const refs=diff.map(change=>dbSDK.doc(entries,change.id))
          const docs=await Promise.all(refs.map(ref=>tx.get(ref)))
          if(!active())throw Error()
          diff.forEach(({before,after},i)=>{
            const existing=docs[i].data()
            if(existing?.payload!==before)throw Error()
            if(after===undefined)tx.delete(refs[i])
            else tx.set(refs[i],{payload:after,created:existing?.created??Date.now()+i})
          })
        })
        selected=id
      }catch{
        if(active())alert('Not saved. Check your connection and reopen the latest entry before retrying.')
      }finally{
        busy=false
        if(active())draw()
      }
    }
    copy.onclick=()=>{
      const existing=new Set(confirmed.map(r=>r.id))
      const additions=guest().filter(r=>!existing.has(r.id)).slice(0,400)
      if(!additions.length)return alert('All local entry IDs are already present.')
      if(confirm('Copy '+additions.length+' local entries to '+user.email+'? The originals will stay on this device.'))commit([...confirmed,...additions])
    }
  })
}

if(typeof module!=='undefined')module.exports={entryDiff}
else if(firebaseConfig&&!backend)connectAccount(firebaseConfig).catch(()=>{
  el('syncStatus').textContent='Local only · Reopen online to connect.'
})
