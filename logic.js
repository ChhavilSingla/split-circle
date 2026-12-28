const members=s=>[...new Set(s.split(',').map(n=>n.trim().toLowerCase()).filter(Boolean))].sort()
const paise=r=>Math.round(Number(r.amount)*100)
function contributions(r){
  return r.payers || [{name:r.payer,amount:r.amount}]
}
// Distribute whole paise by largest remainder, breaking ties alphabetically.
function allocate(cost,weights){
  const sum=weights.reduce((s,w)=>s+BigInt(w),0n)
  const products=weights.map(w=>BigInt(cost)*BigInt(w))
  const values=products.map(x=>Number(x/sum))
  const order=products.map((x,i)=>({i,rem:x%sum}))
    .sort((a,b)=>a.rem===b.rem?a.i-b.i:a.rem>b.rem?-1:1)
  const extra=cost-values.reduce((a,b)=>a+b,0)
  for(let j=0;j<extra;j++)values[order[j].i]++
  return values
}
function shares(r){
  const names=members(r.people),cost=Math.abs(paise(r))
  const adjustment=r.mode==='adjust'?r.parts:names.map(()=>0)
  const weights=['percent','ratio'].includes(r.mode)?r.parts:names.map(()=>1)
  const values=r.exact||allocate(cost-adjustment.reduce((a,b)=>a+b,0),weights)
  return names.map((name,i)=>({name,value:(values[i]+adjustment[i])*Math.sign(paise(r))}))
}
function checkPayment(from,to,amount){
  if(!from.trim()||!to.trim()||from.includes(',')||to.includes(',')||from.trim().toLowerCase()===to.trim().toLowerCase())return 'Choose two different people.'
  if(!Number.isSafeInteger(amount)||amount<=0)return 'Enter a positive amount.'
  return ''
}
function checkBill(r){
  const cost=Math.abs(paise(r)), paid=contributions(r), names=members(r.people)
  if(!Number.isSafeInteger(cost)||cost<=0)return 'Enter the bill amount.'
  const unique=new Set()
  for(const entry of paid){
    const name=entry.name.trim().toLowerCase()
    if(!name||name.includes(','))return 'Use one name per payer.'
    if(unique.has(name))return 'Combine duplicate payer names.'
    unique.add(name)
    if(!Number.isSafeInteger(paise(entry))||paise(entry)<=0)return 'Each payer must contribute at least ₹0.01.'
  }
  if(paid.reduce((sum,x)=>sum+paise(x),0)!==cost)return 'Contributions must match the bill.'
  if(!names.length)return 'Enter the people sharing this bill.'
  if(['percent','ratio','adjust'].includes(r.mode)){
    const parts=r.parts
    if(!parts||parts.length!==names.length||!parts.every(Number.isSafeInteger))return 'Fill in every share.'
    const sum=parts.reduce((a,b)=>a+b,0)
    if(r.mode==='percent'&&(parts.some(x=>x<0)||sum!==10000))return 'Percentages must total 100%.'
    if(r.mode==='ratio'&&(parts.some(x=>x<0)||!parts.some(x=>x>0)))return 'Use non-negative weights with at least one positive share.'
    if(r.mode==='adjust'&&(sum>cost||shares(r).some(s=>s.value*Math.sign(paise(r))<0)))return 'Adjustments cannot exceed the bill or create negative shares.'
  }
  if(r.exact && (r.exact.length!==names.length||r.exact.some(v=>!Number.isSafeInteger(v)||v<0)||
    r.exact.reduce((a,b)=>a+b,0)!==cost))return 'Shares must match the bill.'
  return ''
}
function ledger(rows){
  const balance=new Map(),categories=new Map()
  const accounts=new Map()
  function add(name,field,value,row){
    if(!accounts.has(name))accounts.set(name,{paid:0,share:0,sent:0,received:0,items:new Map()})
    const account=accounts.get(name)
    account[field]+=value
    if(!account.items.has(row))account.items.set(row,{paid:0,share:0,sent:0,received:0})
    account.items.get(row)[field]+=value
    balance.set(name,account.paid-account.share+account.sent-account.received)
  }
  let total=0
  for(const r of rows){
    const cost=paise(r)
    for(const entry of contributions(r)) add(entry.name.trim().toLowerCase(),r.payment?'sent':'paid',Math.sign(cost)*Math.abs(paise(entry)),r)
    for(const {name,value} of shares(r)) add(name,r.payment?'received':'share',value,r)
    if(!r.payment){
      total+=cost
      categories.set(r.category,(categories.get(r.category)||0)+cost)
    }
  }
  const creditors=[],debtors=[],transfers=[]
  for(const [name,value] of balance) if(value) (value>0?creditors:debtors).push({name,left:Math.abs(value)})
  for(const from of debtors) while(from.left){
    const to=creditors.find(x=>x.left)
    const amount=Math.min(from.left,to.left)
    transfers.push({from:from.name,to:to.name,amount})
    from.left-=amount
    to.left-=amount
  }
  return {balance,categories,total,transfers,accounts}
}
if(typeof module!=='undefined') module.exports={ledger,checkBill,shares,checkPayment}

function categoryLabel(value,records){
  const label=value.trim().replace(/\s+/g,' ')
  return records.find(r=>!r.payment && r.category.toLowerCase()===label.toLowerCase())?.category || label
}
if(typeof module!=='undefined') module.exports.categoryLabel=categoryLabel

function activityTotals(rows){
  const totals={expenses:0,refunds:0,payments:0,net:0}
  for(const row of rows){
    const value=paise(row)
    if(row.payment)totals.payments+=value
    else if(value<0)totals.refunds-=value
    else totals.expenses+=value
  }
  totals.net=totals.expenses-totals.refunds
  return totals
}
if(typeof module!=='undefined')module.exports.activityTotals=activityTotals

// Untagged transactions belong to the original entry, including pre-history data.
function groupEntries(records){
  const groups=new Map()
  for(const r of records)if(r.kind==='group')groups.set(r.id,{...r,items:[]})
  for(const r of records){
    if(r.kind==='group')continue
    const id=r.groupId||'original'
    if(!groups.has(id))groups.set(id,{id,title:id==='original'?'My expenses':'Recovered entry',date:r.date,items:[]})
    const group=groups.get(id)
    group.items.push(r)
    if(!group.kind&&r.date<group.date)group.date=r.date
  }
  return groups
}
function replaceEntry(records,id,items){
  return records.filter(r=>r.kind==='group'||(r.groupId||'original')!==id)
    .concat(items.map(r=>id==='original'?r:{...r,groupId:id}))
}
if(typeof module!=='undefined')Object.assign(module.exports,{groupEntries,replaceEntry})

function removeGroup(records,id){
  return records.filter(r=>(r.kind==='group'?r.id:r.groupId||'original')!==id)
}
if(typeof module!=='undefined')module.exports.removeGroup=removeGroup
