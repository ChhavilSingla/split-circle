// Public Firebase Web App identifiers. Access is enforced by firestore.rules.
const firebaseConfig={
  apiKey:'AIzaSyDlrlUZyWYJ--42n1tzOW5mUC7Kfs1E01E',
  authDomain:'split-circle-31f38.firebaseapp.com',
  projectId:'split-circle-31f38',
  appId:'1:540168050232:web:5fe2b648621139c7acf8cd'
}

function entryDiff(before,after){
  const previous=new Map(before.map(row=>[row.id,JSON.stringify(row)]))
  const next=new Map(after.map(row=>[row.id,JSON.stringify(row)]))
  return [...new Set([...previous.keys(),...next.keys()])]
    .filter(id=>previous.get(id)!==next.get(id))
    .map(id=>({id,before:previous.get(id),after:next.get(id)}))
}

function accountScreen(config){
  const main=document.querySelector('main'),welcome=el('welcome'),profile=el('profile')
  const login=el('login'),change=el('changeAccount'),logout=el('logout'),copy=el('copyLocal')
  const status=el('syncStatus'),notice=el('authNotice'),guestButton=el('guest')
  const guest=()=>JSON.parse(localStorage.getItem(key)||'[]')
  const guestKey=key+'-guest'
  const footer=el('privacy').textContent
  let guestMode=localStorage.getItem(guestKey)==='yes'
  let auth,authSDK,db,dbSDK,unsubscribe=()=>{},loaded=false,pending=false
  function reset(){
    unsubscribe()
    unsubscribe=()=>{}
    cloudSession=null
    for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close()
    clearView()
    form.reset()
    el('paymentForm').reset()
    for(const id of ['payers','custom','preview','groups','message','profileNotice','deleteDescription','funded'])el(id).replaceChildren()
    el('groupForm').reset()
    el('findGroup').value=''
    el('deletePanel').onclose=null
    el('profileNotice').textContent=''
    for(const id of ['add','newGroup','direct','useBill'])el(id).disabled=false
    el('insights').inert=el('list').inert=false
    copy.hidden=true
    copy.onclick=null
    copy.disabled=logout.disabled=false
    loadRecords([],'original')
    main.hidden=true
    welcome.hidden=false
  }
  function show(user){
    reset()
    const name=user?.displayName||user?.email||'Guest'
    el('identity').textContent=el('profileName').textContent=name
    el('profileEmail').textContent=user?.email||''
    el('avatar').textContent=Array.from(name)[0].toUpperCase()
    el('profileInfo').textContent=user?'Online save · Groups and payments sync with this Google account. Guest records stay separate unless you copy them.':'Guest expenses are stored only on this device. Clearing browser or app data can erase them.'
    el('account').dataset.online=String(!!user)
    el('privacy').textContent=user?'Personal account · Your expenses sync across devices while online.':footer
    change.textContent=user?'Switch Google account':'Sign in with Google'
    logout.textContent=user?'Sign out':'Exit guest mode'
    if(!user&&!guestMode)return
    welcome.hidden=true
    main.hidden=false
    el('account').hidden=false
    if(!user){
      status.textContent='Local save only · No online backup'
      loadRecords(guest(),localStorage.getItem(activeKey)||'original')
      return
    }
    startSync(user)
  }
  function controls(){
    login.disabled=change.disabled=!loaded||pending
    guestButton.disabled=pending
    logout.disabled=pending
  }
  function error(message){
    notice.textContent=el('profileNotice').textContent=message
  }
  el('profileBtn').onclick=()=>profile.showModal()
  guestButton.onclick=()=>{
    guestMode=true
    localStorage.setItem(guestKey,'yes')
    show(null)
  }
  login.onclick=change.onclick=async()=>{
    if(!navigator.onLine)return error('Connect to the internet to sign in.')
    pending=true
    controls()
    error('')
    const provider=new authSDK.GoogleAuthProvider()
    provider.setCustomParameters({prompt:'select_account'})
    try{
      const result=await authSDK.signInWithPopup(auth,provider)
      if(auth.currentUser?.uid===result.user.uid){
        guestMode=false
        localStorage.removeItem(guestKey)
        if(!cloudSession)show(result.user)
        profile.close()
      }
    }catch(e){
      error(e.code==='auth/popup-blocked'?'Allow pop-ups for Split Circle and try again.':
        e.code==='auth/popup-closed-by-user'?'Sign-in cancelled.':'Google sign-in didn’t finish. Check your connection and try again.')
    }finally{pending=false;controls()}
  }
  logout.onclick=async()=>{
    pending=true
    controls()
    try{
      guestMode=false
      localStorage.removeItem(guestKey)
      if(auth)await authSDK.signOut(auth)
      show(null)
      error('')
    }catch{error('Sign-out failed. Please try again.')}
    finally{pending=false;controls()}
  }
  async function connect(){
    const base='https://www.gstatic.com/firebasejs/12.7.0/'
    const modules=await Promise.all(['app','auth','firestore'].map(name=>import(base+'firebase-'+name+'.js')))
    const app=modules[0].initializeApp(config)
    authSDK=modules[1]
    dbSDK=modules[2]
    auth=authSDK.getAuth(app)
    db=dbSDK.getFirestore(app)
    authSDK.onAuthStateChanged(auth,user=>{
      loaded=true
      controls()
      error('')
      if(user&&(!guestMode||pending)){
        guestMode=false
        localStorage.removeItem(guestKey)
        show(user)
      }else if(!guestMode)show(null)
    })
  }
  function retry(){
    if(!loaded)connect().catch(()=>error('Google is unavailable. Reopen online to sign in, or continue as guest.'))
  }
  controls()
  if(guestMode)show(null)
  retry()
  window.addEventListener('online',retry)
  function startSync(user){
    const entries=dbSDK.collection(db,'users',user.uid,'entries')
    let confirmed=[],ready=false,busy=false,selected=null
    const session={commit,select:id=>{selected=id}}
    cloudSession=session
    const active=()=>cloudSession===session && auth.currentUser?.uid===user.uid
    function draw(){
      loadRecords(confirmed,selected)
      if(confirmed.length&&!busy)selected=activeId
      copy.hidden=!ready||!guest().length
      copy.disabled=logout.disabled=change.disabled=busy||pending
      for(const id of ['add','newGroup','direct','useBill'])el(id).disabled=busy||!ready
      el('insights').inert=el('list').inert=busy||!ready
      status.textContent=busy?'Saving…':ready?'Online save · Synced':'Waiting for an online connection…'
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
        if(active()){
          selected=id
          if(profile.open)profile.close()
        }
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
  }
}

if(typeof module!=='undefined')module.exports={entryDiff}
else if(!backend)accountScreen(firebaseConfig)
