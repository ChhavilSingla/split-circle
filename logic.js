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
  const add=(name,value)=>balance.set(name,(balance.get(name)||0)+value)
  let total=0
  for(const r of rows){
    const cost=paise(r)
    for(const entry of contributions(r)) add(entry.name.trim().toLowerCase(),Math.sign(cost)*Math.abs(paise(entry)))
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
if(typeof module!=='undefined') module.exports={ledger,checkBill,shares,checkPayment,tripExample}

function categoryLabel(value,records){
  const label=value.trim().replace(/\s+/g,' ')
  return records.find(r=>!r.payment && r.category.toLowerCase()===label.toLowerCase())?.category || label
}
if(typeof module!=='undefined') module.exports.categoryLabel=categoryLabel

function tripExample(){
  const group='A, B, C, D, E'
  function bill(title,amount,payer,category,people=group,extra={}){
    return {title,amount,payer,category,people,...extra}
  }
  return [
    bill('Hotel',18000,'A','Stay'),
    bill('Airport cab',2400,'B','Travel','A,B,C,D'),
    bill('Dinner',4350,'C','Food',group,{mode:'exact',exact:[120000,85000,90000,60000,80000]}),
    bill('Scuba diving',10000,'D','Activities','A,C,D,E',{mode:'percent',parts:[3000,3000,2500,1500]}),
    bill('Snacks',1000,'E','Food','A,B,C'),
    bill('Scooter rental',3600,'A, B','Travel','A,B,C,E',{mode:'ratio',parts:[200,100,200,100],payers:[{name:'A',amount:2000},{name:'B',amount:1600}]}),
    bill('Hotel refund',-1500,'A','Stay',group,{payers:[{name:'A',amount:1500}]}),
    bill('Lunch',2600,'D','Food',group,{mode:'adjust',parts:[0,10000,0,0,0]}),
    bill('Settlement',2000,'C','Payment','A',{payment:true})
  ]
}
