const el=id=>document.getElementById(id)
const safe=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const day=(offset=0)=>{const d=new Date();d.setDate(d.getDate()+offset);return d.toLocaleDateString('sv-SE')}
const form=el('form'), key=document.title+'-1'
const activeKey=key+'-active'
let activeId=localStorage.getItem(activeKey)||'original'
let records=JSON.parse(localStorage.getItem(key)||'[]')
let rows=[], editing=null, queue=Promise.resolve()
function loadRecords(data,preferred=activeId){
  records=data
  const groups=groupEntries(data)
  activeId=groups.has(preferred)?preferred:([...groups.keys()].at(-1)||'original')
  rows=groups.get(activeId)?.items||[]
  render()
}
function clearView(){
  el('search').value=category=''
  editing=null
  expanded=false
}
function openGroup(id){
  clearView()
  loadRecords(records,id)
  if(cloudSession)cloudSession.select(activeId)
  else localStorage.setItem(activeKey,activeId)
  el('historyPanel').close()
  el('groupTitle').focus()
}
function drawHistory(){
  const term=el('findGroup').value.trim().toLowerCase()
  const list=[...groupEntries(records).values()].reverse().filter(g=>
    g.title.toLowerCase().includes(term)||g.items.some(r=>
      [r.title,r.category,r.payer,r.people].join(' ').toLowerCase().includes(term)))
  el('groups').innerHTML=list.map(g=>{
    const {net,payments}=activityTotals(g.items)
    const count=g.items.length
    return `<div class="historyRow"><button class="groupItem" data-group="${safe(g.id)}" aria-current="${g.id===activeId}">
      <span><strong>${safe(g.title)}</strong>${g.id===activeId?' · Open':''}<time>${safe(g.date)} · ${count} transaction${count===1?'':'s'}</time></span>
      <span>${money(net)}<time>${payments?money(payments)+' settled':'Net expenses'}</time></span></button>
      <button class="deleteGroup" data-delete-group="${safe(g.id)}" aria-label="Delete group ${safe(g.title)}">Delete</button></div>`
  }).join('')||'<p>No groups found.</p>'
}
el('findGroup').oninput=drawHistory
el('historyBtn').onclick=()=>{
  el('findGroup').value=''
  drawHistory()
  el('historyPanel').showModal()
}
el('groups').onclick=e=>{
  const deletion=e.target.closest('[data-delete-group]')
  if(deletion){
    const group=groupEntries(records).get(deletion.dataset.deleteGroup)
    if(!group)return
    const panel=el('deletePanel'),count=group.items.length
    el('deleteDescription').textContent='Delete “'+group.title+'” and '+count+' transaction'+(count===1?'':'s')+'? This cannot be undone.'
    panel.returnValue='cancel'
    panel.onclose=()=>{
      if(panel.returnValue!=='delete')return
      const next=removeGroup(records,group.id)
      let selected=activeId
      if(group.id===activeId){
        clearView()
        selected=[...groupEntries(next).keys()].at(-1)||'original'
      }
      el('findGroup').value=''
      persist(next,selected)
      el('findGroup').focus()
    }
    panel.showModal()
    return
  }
  const button=e.target.closest('[data-group]')
  if(button)openGroup(button.dataset.group)
}
el('newGroup').onclick=()=>{
  el('groupForm').reset()
  el('groupName').setCustomValidity('')
  el('newPanel').showModal()
}
el('groupName').oninput=e=>e.target.setCustomValidity('')
el('groupForm').onsubmit=e=>{
  e.preventDefault()
  const input=el('groupName'),title=input.value.trim().replace(/\s+/g,' ')
  if(!title||[...groupEntries(records).values()].some(g=>g.title.toLowerCase()===title.toLowerCase())){
    input.setCustomValidity('Give this group a unique name.')
    return input.reportValidity()
  }
  const group={kind:'group',id:crypto.randomUUID(),title,date:day()}
  el('newPanel').close()
  clearView()
  // Preserve the original workspace even if its last transaction is later removed.
  const existing=records.slice()
  if(activeId==='original'&&rows.length&&!records.some(r=>r.id==='original')){
    const {date}=groupEntries(records).get('original')
    existing.unshift({kind:'group',id:'original',title:'My expenses',date})
  }
  persist([...existing,group],group.id)
}
el('cancelGroup').onclick=()=>el('newPanel').close()
const backend=location.origin==='http://127.0.0.1:8080'
async function start(){
  if(backend){
    const r=await fetch('/api/state')
    if(!r.ok) throw Error()
    records=(await r.json())??records
  }
  if(backend){
    loadRecords(records)
    el('welcome').hidden=true
    document.querySelector('main').hidden=false
  }
  el('add').onclick=()=>openEditor()
  el('demo').onclick=()=>{rows=samples();save()}
  el('cancel').onclick=()=>el('modal').close()

}
let cloudSession=null
function save(){
  persist(replaceEntry(records,activeId,rows),activeId)
}
function persist(next,id){
  if(cloudSession)return cloudSession.commit(next,id)
  const body=JSON.stringify(next)
  try{
    if(!backend && JSON.stringify(JSON.parse(localStorage.getItem(key)||'[]'))!==JSON.stringify(records)){
      loadRecords(JSON.parse(localStorage.getItem(key)||'[]'))
      return alert('Another tab changed these entries. The latest version has loaded. Please try again.')
    }
    localStorage.setItem(key,body)
    localStorage.setItem(activeKey,id)
  }catch{
    loadRecords(records)
    return alert('Unable to save. Check available browser storage.')
  }
  loadRecords(next,id)
  if(backend) queue=queue.then(async()=>{
    const r=await fetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},body})
    if(!r.ok) throw Error()
    el('message').textContent=''
  }).catch(()=>el('message').textContent='Database save failed. Browser copy retained.')
}
function showCategory(){
  const custom=el('kind').value==='custom'
  el('customCategory').hidden=!custom
  form.elements.category.disabled=!custom
}
el('kind').onchange=()=>{
  showCategory()
  if(!el('customCategory').hidden)form.elements.category.focus()
}
function openEditor(row){
  editing=row
  form.reset()
  form.elements.date.value=day()
  if(row) for(const field of form.elements) if(field.name) field.value=row[field.name]
  const label=row?.category||''
  const preset=Array.from(el('kind').options).find(o=>o.value!=='custom'&&o.value.toLowerCase()===label.toLowerCase())
  el('kind').value=preset?.value??'custom'
  if(preset)form.elements.category.value=''
  showCategory()
  initBill(row)
  el('modal').showModal()
  el('modal').scrollTop=0
}
form.onsubmit=e=>{
  e.preventDefault()
  const data=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))
  data.category=categoryLabel(data.category??el('kind').value,rows)
  Object.assign(data,readBill())
  const error=!data.title?'Enter a description.':checkBill(data)
  if(error) return alert(error)
  if(editing){
    const index=rows.findIndex(r=>r.id===editing.id)
    if(index<0||JSON.stringify(rows[index])!==JSON.stringify(editing)){
      return alert('This entry changed on another device. Close and reopen it to see the latest version.')
    }
    rows[index]={...editing,...data}
  }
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
  el('demo').hidden=!!cloudSession||records.length>0
}
const money=n=>(n/100).toLocaleString('en-IN',{style:'currency',currency:'INR'})
const modes={equal:'Equal',exact:'Exact',percent:'Percentage',ratio:'Weighted',adjust:'Adjusted'}
function samples(){
  return [['Groceries','Anu','Anu, Dev, Sam','Food',850],['Metro','Dev','Dev, Sam','Travel',120],['Wi-Fi','Sam','Anu, Dev, Sam','Utilities',699]]
    .map(([title,payer,people,category,amount])=>({title,payer,people,category,amount,id:crypto.randomUUID(),date:day()}))
}
function paymentSummary(r){
  if(r.payment)return safe(r.payer)+' paid to '+safe(r.people)
  return contributions(r).map(x=>safe(x.name)+(paise(r)<0?' received ':' paid ')+money(paise(x))).join('<br>')+
    '<br><small>'+ modes[r.mode||(r.exact?'exact':'equal')]+' split · '+safe(r.people)+'</small>'
}
function render(){
  const groups=groupEntries(records)
  el('groupTitle').textContent=groups.get(activeId)?.title||'My expenses'
  el('historyBtn').textContent=groups.size?'History · '+groups.size:'History'
  if(el('historyPanel').open)drawHistory()
  const {balance,categories,total,transfers,accounts}=ledger(rows)
  stats([['Net expenses',money(total)],['People',balance.size],['Transfers left',transfers.length]])
  drawChart(categories,total)
  el('clear').hidden=!category
  el('clear').textContent=category+' ×' 
  el('insights').innerHTML=`<div class="grid"><aside><h2>Balances</h2>${balance.size?'<p>Select a name for bills and payments.</p>':''}${[...balance].map(([name,n])=>accountView(name,n,accounts.get(name),transfers)).join('')||'<p>Add shared expenses to begin.</p>'}</aside>
  <aside><h2>Settle up</h2>${transfers.map((t,i)=>`<div class="row"><span>${safe(t.from)} → ${safe(t.to)} · <b>${money(t.amount)}</b></span><button data-settle="${i}">Record payment</button></div>`).join('')||'<p>No transfers needed.</p>'}</aside>
  </div>`
  el('insights').onclick=e=>{
    if(e.target.dataset.settle!==undefined)settle(Number(e.target.dataset.settle))
  }
  expanded=false
  activity()
}
function accountView(name,n,account,transfers){
  const lines=[...account.items].reverse().sort(([a],[b])=>b.date.localeCompare(a.date))
  const pending=transfers.filter(t=>t.from===name||t.to===name).map(t=>
    '<div class="row"><span>'+(t.from===name?'Pay '+safe(t.to):'Collect from '+safe(t.from))+'</span><b>'+money(t.amount)+'</b></div>').join('')
  return `<details class="account"><summary><strong>${safe(name)}</strong><small class="${n<0?'late':''}">${n<0?'Owes':n?'Gets':'Settled'} ${money(Math.abs(n))}</small></summary>
    <div class="pair"><span>Paid after refunds <b>${money(account.paid)}</b></span><span>Share after refunds <b>${money(account.share)}</b></span></div>
    <div class="history">
    ${account.sent||account.received?`<div class="row">Payments sent <b>${money(account.sent)}</b></div><div class="row">Payments received <b>${money(account.received)}</b></div>`:''}
    ${pending}
    <div class="line"><b>Entry</b><b>Paid</b><b>Share</b></div>
    ${lines.map(([r,v])=>`<div class="line"><span>${r.payment?(v.sent?'Sent to '+safe(r.people):'From '+safe(r.payer)):safe(r.title)}<time>${safe(r.date)}</time></span>${r.payment?`<b class="payment">${money(v.sent||v.received)} payment</b>`:`<span>${money(v.paid)}</span><span>${money(v.share)}</span>`}</div>`).join('')}
    </div></details>`
}
let expanded=false
function activity(){
  const query=el('search').value.trim().toLowerCase()
  const matches=rows.filter(r=>(!category||(!r.payment&&r.category===category))&&[r.title,r.category,r.payer,r.people].join(' ').toLowerCase().includes(query))
    .reverse().sort((a,b)=>b.date.localeCompare(a.date))
  const totals=activityTotals(matches)
  el('recap').innerHTML=[['Expenses',totals.expenses],['Refunds',totals.refunds],['Net spend',totals.net],['Payments',totals.payments]]
    .map(([label,n])=>`<div>${label}<b>${money(n)}</b></div>`).join('')+
    `<p>Showing ${expanded?matches.length:Math.min(5,matches.length)} of ${matches.length} ${category||query?'matching ':''}entries · Payments excluded from spend</p>`
  el('more').hidden=matches.length<=5
  el('more').textContent=expanded?'Show latest 5':'Show all '+matches.length+' entries'
  el('list').innerHTML=matches.slice(0,expanded?matches.length:5).map(r=>`<details class="entry">
    <summary><span><strong>${safe(r.title)}</strong><time>${safe(r.date)} · ${safe(r.category)} · ${safe(r.payer)}${r.payment?' → '+safe(r.people):''}</time></span>
    <b>${money(paise(r))}</b></summary>
    <div class="breakdown">${paymentSummary(r)}
    ${r.payment?`<button data-remove="${r.id}">Undo payment</button>`:shares(r).map(s=>`<div class="row"><span>${safe(s.name)}</span><b>${money(s.value)}</b></div>`).join('')+actions(r)}</div>
    </details>`).join('')||'<p>No matching entries.</p>'
}
el('more').onclick=()=>{expanded=!expanded;activity()}
el('search').oninput=()=>{expanded=false;activity()}
function settle(index){
  const t=ledger(rows).transfers[index]
  if(t&&confirm('Record '+t.from+' paying '+money(t.amount)+' to '+t.to+'? This only updates your ledger.')){
    rows.push({title:'Settlement',date:day(),id:crypto.randomUUID(),payer:t.from,people:t.to,amount:t.amount/100,payment:true,category:'Payment'})
    save()
  }
}

const palette={Food:'#fb744e',Rent:'#72b5e5',Travel:'#9d8bdb',Utilities:'#f5c14e',Other:'#62b99a'}
function categoryColor(name){
  if(Object.hasOwn(palette,name))return palette[name]
  let hue=0
  for(const c of name.toLowerCase())hue=(hue*31+c.codePointAt(0))%360
  return 'hsl('+hue+' 62% 58%)'
}
let category=''
function drawChart(categories,total){
  if(!categories.has(category)) category=''
  const positive=[...categories.values()].reduce((n,v)=>n+Math.max(0,v),0)
  const percent=name=>{
    const amount=categories.get(name)
    if(amount<0)return 'Refund'
    const share=positive?amount/positive*100:0
    return share>0&&share<0.05?'<0.1%':Number(share.toFixed(1))+'%'
  }
  let offset=0
  const slices=[],legend=[]
  for(const [name,value] of categories){
    const size=positive?Math.max(0,value)/positive*100:0
    const color=categoryColor(name)
    if(size) slices.push(`<circle pathLength="100" cx="60" cy="60" r="48" fill="none" stroke="${color}" stroke-width="${category===name?21:15}" stroke-dasharray="${size} ${100-size}" stroke-dashoffset="${-offset}" data-cat="${safe(name)}" opacity="${category&&category!==name?.35:1}"> <title>${safe(name)} · ${safe(percent(name))} · ${money(value)}</title></circle>`)
    legend.push(`<button data-cat="${safe(name)}" aria-label="${safe(name)} ${money(value)} · ${safe(percent(name))}" style="--tag:${color}" aria-pressed="${category===name}">${safe(name)}<b>${money(value)}</b></button>`)
    offset+=size
  }
  el('chart').innerHTML=`<div class="donut"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="48" fill="none" stroke="#eeeae2" stroke-width="15"/>${slices.join('')}</svg><b></b></div><div><h2>By category</h2>${positive!==total?'<p>Ring shows positive category totals only.</p>':''}${legend.join('')||'<p>Add a bill to see your spending breakdown.</p>'}</div>`
  const chart=el('chart'), center=chart.querySelector('.donut b')
  function preview(target){
    const hovered=target?.closest?.('[data-cat]')?.dataset.cat
    const name=hovered||category
    center.textContent=name?percent(name):categories.size+' types'
    if(name){
      const caption=document.createElement('span')
      caption.textContent=name
      center.append(caption)
    }
    for(const item of chart.querySelectorAll('[data-cat]')){
      item.classList.toggle('previewing',item.dataset.cat===hovered)
    }
  }
  chart.onmouseover=chart.onfocusin=e=>preview(e.target)
  chart.onmouseout=chart.onfocusout=e=>preview(chart.contains(e.relatedTarget)?e.relatedTarget:null)
  preview(null)
}
el('chart').onclick=e=>{
  const name=e.target.closest('[data-cat]')?.dataset.cat
  if(name){category=category===name?'':name;render()}
}
el('clear').onclick=()=>{category='';render()}
start().catch(()=>el('authNotice').textContent='Could not load records. Check the local server.')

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
  refreshBill()
  form.elements.people.placeholder='Enter '+el('size').value+' names, separated by commas'
}

// Contributions are independent from the participants who owe shares.
const payerRows=()=>Array.from(el('payers').children)
const fixed=value=>(value/100).toFixed(2)
const cents=input=>Math.round(Number(input.value)*100)
let autoLast=true
function addPayer(name='',amount=''){
  const row=document.createElement('div')
  row.className='payerLine'
  row.innerHTML='<input aria-label="Payer name" placeholder="Name" required maxlength="140"><input type="number" aria-label="Paid amount in rupees" placeholder="₹ Paid" min=".01" step=".01" required inputmode="decimal"><button type="button" aria-label="Remove payer">×</button>'
  const [person,paid,remove]=row.children
  person.value=name
  paid.value=amount
  paid.oninput=()=>{if(row===el('payers').lastElementChild)autoLast=false}
  remove.onclick=()=>{
    row.remove()
    autoLast=true
    refreshBill()
  }
  el('payers').append(row)
  return person
}
function initBill(row){
  el('payers').replaceChildren()
  el('custom').replaceChildren()
  form.elements.people.placeholder='Anu, Dev, Sam'
  if(row) contributions(row).forEach(x=>addPayer(x.name,x.amount))
  else addPayer()
  autoLast=true
  el('mode').value=row?.mode||(row?.exact?'exact':'equal')
  refreshBill(row?.exact||row?.parts)
}
function readBill(){
  const payers=payerRows().map(line=>({name:line.children[0].value.trim(),amount:line.children[1].value}))
  const mode=el('mode').value
  const values=Array.from(el('custom').querySelectorAll('input'),x=>x.value===''?NaN:cents(x))
  return {amount:form.elements.amount.value,people:form.elements.people.value.trim(),payers,payer:payers.map(x=>x.name).join(', '),
    mode,exact:mode==='exact'?values:null,parts:['equal','exact'].includes(mode)?null:values}
}
function refreshBill(saved){
  const lines=payerRows(), cost=Math.abs(cents(form.elements.amount))
  const refund=Number(form.elements.amount.value)<0
  el('who').textContent=refund?'Who received the refund?':'Who paid?'
  el('another').textContent=refund?'＋ Add recipient':'＋ Add payer'
  el('include').textContent=refund?'Include all recipients':'Include all payers'
  lines.forEach(line=>{
    line.children[0].setAttribute('aria-label',refund?'Recipient name':'Payer name')
    line.children[1].setAttribute('aria-label',refund?'Received amount in rupees':'Paid amount in rupees')
    line.children[1].placeholder=refund?'₹ Received':'₹ Paid'
  })
  let left=cost
  lines.forEach((line,i)=>{
    const [,input,remove]=line.children
    remove.disabled=lines.length===1
    input.readOnly=lines.length===1
    if(i===lines.length-1&&(autoLast||lines.length===1))input.value=left>0?fixed(left):''
    left-=cents(input)
  })
  el('funded').textContent=!cost?'Enter a total to begin.':left>0?money(left)+' still to assign':left<0?money(-left)+' over the bill':money(cost)+' covered ✓'
  el('funded').className=left?'warning':''
  const names=members(form.elements.people.value)
  const custom=el('custom')
  const mode=el('mode').value
  const changed=custom.dataset.mode!==mode
  custom.dataset.mode=mode
  el('guide').textContent={
    equal:'Only the listed people share this amount.',
    exact:'Enter each person’s share in rupees.',
    percent:'Enter percentages totalling 100.',
    ratio:'Use weights such as 2, 1, 2, 1. A zero share excludes that person.',
    adjust:'Enter extras or discounts in ₹. The remainder is shared equally.'
  }[mode]
  const prior=Array.from(custom.querySelectorAll('input'))
  if(el('mode').value==='equal')custom.replaceChildren()
  else if(changed||names.length!==prior.length||names.some((n,i)=>prior[i].dataset.member!==n)){
    const old=new Map((changed?[]:prior).map(x=>[x.dataset.member,x.value]))
    custom.replaceChildren()
    names.forEach((name,i)=>{
      const label=document.createElement('label')
      label.textContent=name+' · '+({percent:'%',ratio:'shares'}[mode]||'₹')
      const field=document.createElement('input')
      Object.assign(field,{type:'number',min:'0',step:'0.01',required:true,inputMode:'decimal'})
      if(mode==='adjust')field.removeAttribute('min')
      field.max=mode==='percent'?'100':'9999999'
      field.dataset.member=name
      field.value=saved?fixed(saved[i]):old.get(name)??(mode==='adjust'?'0':mode==='ratio'?'1':'')
      label.append(field)
      custom.append(label)
    })
  }
  const bill=readBill(),error=checkBill(bill)
  const preview=el('preview')
  if(error){
    if(mode==='percent'&&error.startsWith('Percentages')){
      const sum=bill.parts.reduce((n,v)=>n+(v||0),0)
      preview.textContent=fixed(sum)+'% assigned · '+error
      return
    }
    const diff=cost-(bill.exact||[]).reduce((s,v)=>s+(v||0),0)
    preview.textContent=error==='Shares must match the bill.'&&diff?
      money(Math.abs(diff))+(diff>0?' left to split':' over the total'):error
    return
  }
  const {balance}=ledger([bill])
  const owed=new Map(shares(bill).map(s=>[s.name,s.value]))
  preview.innerHTML='<b>This bill only</b><div class="net"><span>Person</span><span>Share</span><span>Balance</span></div>'+
    Array.from(balance,([name,value])=>`<div class="net"><strong>${safe(name)}</strong><span>${money(owed.get(name)||0)}</span><span>${value===0?'Settled':(value>0?'Gets ':'Owes ')+money(Math.abs(value))}</span></div>`).join('')
}
el('another').onclick=()=>{
  const person=addPayer()
  autoLast=true
  refreshBill()
  person.focus()
}
el('even').onclick=()=>{
  const lines=payerRows(),cost=Math.abs(cents(form.elements.amount))
  lines.forEach((r,i)=>r.children[1].value=fixed(Math.floor(cost/lines.length)+(i<cost%lines.length?1:0)))
  autoLast=true
  refreshBill()
}
el('include').onclick=()=>{
  const field=form.elements.people
  field.value=members([field.value,...readBill().payers.map(x=>x.name)].join(',')).join(', ')
  refreshBill()
}
form.addEventListener('input',()=>refreshBill())
form.addEventListener('change',()=>refreshBill())

el('direct').onclick=()=>{
  const payment=el('paymentForm')
  payment.reset()
  payment.elements.when.value=day()
  el('transfer').showModal()
}
el('back').onclick=()=>el('transfer').close()
el('paymentForm').onsubmit=e=>{
  e.preventDefault()
  const fields=e.target.elements
  const payer=fields.sender.value.trim(),people=fields.recipient.value.trim()
  const error=checkPayment(payer,people,cents(fields.sum))
  if(error)return alert(error)
  rows.push({id:crypto.randomUUID(),date:fields.when.value,title:'Settlement',category:'Payment',
    amount:fields.sum.value,payer,people,payment:true})
  el('transfer').close()
  category=''
  el('search').value=''
  save()
}
