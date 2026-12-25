const el=id=>document.getElementById(id)
const safe=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const day=(offset=0)=>{const d=new Date();d.setDate(d.getDate()+offset);return d.toLocaleDateString('sv-SE')}
const form=el('form'), key=document.title+'-1'
let rows=JSON.parse(localStorage.getItem(key)||'[]'), editing=null, queue=Promise.resolve()
const backend=location.origin==='http://127.0.0.1:8080'
async function start(){
  if(backend){
    const r=await fetch('/api/state')
    if(!r.ok) throw Error()
    rows=(await r.json())??rows
  }
  render()
  el('add').onclick=()=>openEditor()
  el('demo').onclick=()=>{rows=samples();save()}
  el('cancel').onclick=()=>el('modal').close()
  el('export').onclick=()=>{
    const link=document.createElement('a')
    link.download=key+'.json'
    link.href=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}))
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
}
function save(){
  const body=JSON.stringify(rows)
  localStorage.setItem(key,body)
  render()
  if(backend) queue=queue.then(async()=>{
    const r=await fetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},body})
    if(!r.ok) throw Error()
    el('message').textContent=''
  }).catch(()=>el('message').textContent='Database save failed. Browser copy retained. Export before reloading.')
}
function openEditor(row){
  editing=row
  form.reset()
  form.elements.date.value=day()
  if(row) for(const field of form.elements) if(field.name) field.value=row[field.name]
  el('modal').showModal()
}
form.onsubmit=e=>{
  e.preventDefault()
  const data=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))
  const error=validate(data)
  if(error) return alert(error)
  if(editing) Object.assign(editing,data)
  else rows.push({...data,id:crypto.randomUUID()})
  el('modal').close()
  save()
}
document.addEventListener('click',e=>{
  const {edit,remove}=e.target.dataset
  if(edit) openEditor(rows.find(r=>r.id===edit))
  if(remove && confirm('Remove this entry?')){rows=rows.filter(r=>r.id!==remove);save()}
})
const actions=r=>`<div class="row"><button data-edit="${r.id}">Edit</button><button data-remove="${r.id}">Remove</button></div>`
const stats=items=>{
  el('stats').innerHTML=items.map(([label,value])=>`<div>${label}<b>${value}</b></div>`).join('')
  el('demo').hidden=rows.length>0
}
const money=n=>(n/100).toLocaleString('en-IN',{style:'currency',currency:'INR'})
function samples(){
  return [['Groceries','Anu','Anu, Dev, Sam','Food',850],['Metro','Dev','Dev, Sam','Travel',120],['Wi-Fi','Sam','Anu, Dev, Sam','Utilities',699]]
    .map(([title,payer,people,category,amount])=>({title,payer,people,category,amount,id:crypto.randomUUID(),date:day()}))
}
function validate(r){
  if(!r.title||!r.payer||r.payer.includes(',')||!members(r.people).length||!(paise(r)>0)) return 'Enter a title, one payer, a positive cost and at least one participant.'
}
function render(){
  const {balance,categories,total,transfers}=ledger(rows)
  stats([['Expenses',money(total)],['People',balance.size],['Transfers left',transfers.length]])
  drawChart(categories,total)
  el('clear').hidden=!category
  el('clear').textContent=category+' ×' 
  el('insights').innerHTML=`<div class="grid"><aside><h2>Balances</h2>${[...balance].map(([name,n])=>`<div class="row">${safe(name)} <small class="${n<0?'late':''}">${n<0?'Owes':n?'Gets':'Settled'} ${money(Math.abs(n))}</small></div>`).join('')||'<p>Add shared expenses to begin.</p>'}</aside>
  <aside><h2>Settle up</h2>${transfers.map(t=>`<p>${safe(t.from)} → ${safe(t.to)} <b>${money(t.amount)}</b></p>`).join('')||'<p>No transfers needed.</p>'}</aside>
  </div>`
  el('insights').querySelector('aside:last-child').insertAdjacentHTML('beforeend','<button id="payments" class="primary">Record settlement</button>')
  el('payments').disabled=!transfers.length
  el('payments').onclick=settle
  const matches=rows.filter(r=>(!category||r.category===category)&&[r.title,r.category,r.payer,r.people].join(' ').toLowerCase().includes(el('search').value.toLowerCase()))
  el('list').innerHTML=matches.sort((a,b)=>b.date.localeCompare(a.date)).map(r=>`<article><div class="row"><small style="--tag:${palette[r.category]||'#c5ccca'}">${safe(r.category)}</small>${safe(r.date)}</div>
  <h3>${safe(r.title)} · ${money(paise(r))}</h3><p>${safe(r.payer)} ${r.payment?'paid to':'paid for'} ${safe(r.people)}</p>
  ${r.payment?`<button data-remove="${r.id}">Undo payment</button>`:actions(r)}</article>`).join('')||'<p>No matching entries.</p>'
}
function settle(){
  const t=ledger(rows).transfers[0]
  if(t&&confirm('Record '+t.from+' paying '+money(t.amount)+' to '+t.to+'? This only updates your ledger.')){
    rows.push({title:'Settlement',date:day(),id:crypto.randomUUID(),payer:t.from,people:t.to,amount:t.amount/100,payment:true,category:'Payment'})
    save()
  }
}
el('search').oninput=render
const palette={Food:'#fb744e',Rent:'#72b5e5',Travel:'#9d8bdb',Utilities:'#f5c14e',Other:'#62b99a'}
let category=''
function drawChart(categories,total){
  if(!categories.has(category)) category=''
  let offset=0
  const slices=[],legend=[]
  for(const [name,value] of categories){
    const size=value/total*100
    const color=palette[name]
    slices.push(`<circle pathLength="100" cx="60" cy="60" r="48" fill="none" stroke="${color}" stroke-width="${category===name?21:15}" stroke-dasharray="${size} ${100-size}" stroke-dashoffset="${-offset}" data-cat="${name}" opacity="${category&&category!==name?.35:1}"><title>${name} · ${money(value)}</title></circle>`)
    legend.push(`<button data-cat="${name}" style="--tag:${color}" aria-pressed="${category===name}">${name}<b>${money(value)}</b></button>`)
    offset+=size
  }
  el('chart').innerHTML=`<div class="donut"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="48" fill="none" stroke="#eeeae2" stroke-width="15"/>${slices.join('')}</svg><b>${category?Math.round(categories.get(category)/total*100)+'%':categories.size+' types'}</b></div><div><h2>By category</h2>${legend.join('')||'<p>Add a bill to see your spending breakdown.</p>'}</div>`
}
el('chart').onclick=e=>{
  const name=e.target.closest('[data-cat]')?.dataset.cat
  if(name){category=category===name?'':name;render()}
}
el('clear').onclick=()=>{category='';render()}
start().catch(()=>el('message').textContent='Could not load records. Check the local server.')

// Optional animation layer. The controls also work offline.
const still=matchMedia('(prefers-reduced-motion: reduce)')
function revealPanel(panel){
  panel.showModal()
  if(!still.matches && window.gsap){
    gsap.fromTo(panel,{y:20,scale:.97,opacity:0},{y:0,scale:1,opacity:1,duration:.34,ease:'power3.out',overwrite:true,clearProps:'transform,opacity'})
    gsap.fromTo(panel.querySelectorAll('.step'),{y:12,opacity:0},{y:0,opacity:1,stagger:.055,delay:.08,duration:.3,overwrite:true,clearProps:'transform,opacity'})
  }
}

let estimate=0
function previewBill(){
  const count=Number(el('size').value), tip=Number(el('tip').value)
  el('party').value=count
  el('rate').value=tip+'%'
  const valid=el('bill').checkValidity()
  estimate=valid?Math.round(Math.round(el('bill').valueAsNumber*100)*(100+tip)/100):0
  const base=Math.floor(estimate/count), extra=estimate%count
  el('useBill').disabled=!valid||estimate>999999900
  el('gross').textContent=valid?money(estimate):'—'
  el('share').textContent=valid?money(base)+(extra?' +':''):'—'
  el('breakdown').textContent=!valid?'Enter a positive bill with up to two decimal places.':
    extra?extra+' × '+money(base+1)+' and '+(count-extra)+' × '+money(base):count+' equal shares of '+money(base)
  if(estimate>999999900) el('breakdown').textContent+=' Total exceeds the expense limit.'
  const dots=el('dots')
  if(dots.childElementCount!==count){
    dots.innerHTML='<i></i>'.repeat(count)
    if(!still.matches&&window.gsap)gsap.from(dots.children,{scale:0,stagger:.018,duration:.25,ease:'back.out(2)'})
  }
  Array.from(dots.children).forEach((dot,i)=>dot.classList.toggle('extra',i<extra))
}
el('simulate').onclick=()=>{previewBill();revealPanel(el('calculator'))}
el('calculator').oninput=previewBill
el('exitCalc').onclick=()=>el('calculator').close()
el('useBill').onclick=()=>{
  el('calculator').close()
  openEditor()
  form.elements.amount.value=(estimate/100).toFixed(2)
  form.elements.people.placeholder='Enter '+el('size').value+' names, separated by commas'
}
