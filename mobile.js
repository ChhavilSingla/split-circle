;(()=>{
  const install=document.getElementById('install')
  const help=document.getElementById('installHelp')
  const status=document.getElementById('offlineStatus')
  const welcomeInstall=document.getElementById('installWelcome')
  welcomeInstall.onclick=()=>install.click()
  let promptEvent
  const standalone=matchMedia('(display-mode: standalone)')
  const installed=()=>{welcomeInstall.hidden=install.hidden=standalone.matches||!!navigator.standalone}
  installed()
  standalone.addEventListener('change',installed)
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault()
    promptEvent=event
  })
  window.addEventListener('appinstalled',()=>{welcomeInstall.hidden=install.hidden=true;promptEvent=null})
  install.onclick=async()=>{
    if(!promptEvent)return help.showModal()
    const prompt=promptEvent
    promptEvent=null
    try{await prompt.prompt()}catch{help.showModal()}
  }
  if('serviceWorker' in navigator && location.protocol==='https:'){
    navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(async()=>{
      await navigator.serviceWorker.ready
      status.textContent='App ready offline'
    }).catch(()=>{status.textContent='Offline setup unavailable'})
  }
})()
