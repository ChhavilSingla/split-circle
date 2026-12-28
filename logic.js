const members=s=>[...new Set(s.split(',').map(n=>n.trim().toLowerCase()).filter(Boolean))].sort()
const paise=r=>Math.round(Number(r.amount)*100)
function contributions(r){
  return r.payers || [{name:r.payer,amount:r.amount}]
}
function shares(r){
  const names=members(r.people), cost=paise(r)
  return names.map((name,i)=>({name,value:r.exact ? r.exact[i] :
    Math.floor(cost/names.length)+(i<cost%names.length?1:0)}))
}
function checkBill(r){
  const cost=paise(r), paid=contributions(r), names=members(r.people)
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
  if(r.exact && (r.exact.length!==names.length||r.exact.some(v=>!Number.isSafeInteger(v)||v<0)||
    r.exact.reduce((a,b)=>a+b,0)!==cost))return 'Shares must match the bill.'
  return ''
}
function ledger(rows){
  const balance=new Map(),categories=new Map()
  const add=(name,value)=>balance.set(name,(balance.get(name)||0)+value)
  let total=0
  for(const r of rows){
    const cost=paise(r)
    for(const entry of contributions(r)) add(entry.name.trim().toLowerCase(),paise(entry))
    for(const {name,value} of shares(r)) add(name,-value)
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
  return {balance,categories,total,transfers}
}
if(typeof module!=='undefined') module.exports={ledger,checkBill,shares}

function categoryLabel(value,records){
  const label=value.trim().replace(/\s+/g,' ')
  return records.find(r=>!r.payment && r.category.toLowerCase()===label.toLowerCase())?.category || label
}
if(typeof module!=='undefined') module.exports.categoryLabel=categoryLabel
