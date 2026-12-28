;(()=>{
  const install=document.getElementById('install')
  const help=document.getElementById('installHelp')
  const status=document.getElementById('offlineStatus')
  let promptEvent
  const standalone=matchMedia('(display-mode: standalone)')
  const installed=()=>{install.hidden=standalone.matches||!!navigator.standalone}
  installed()
  standalone.addEventListener('change',installed)
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault()
    promptEvent=event
  })
  window.addEventListener('appinstalled',()=>{install.hidden=true;promptEvent=null})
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
