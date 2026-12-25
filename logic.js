const members=s=>[...new Set(s.split(',').map(n=>n.trim().toLowerCase()).filter(Boolean))].sort()
const paise=r=>Math.round(Number(r.amount)*100)
function ledger(rows){
  const balance=new Map(),categories=new Map()
  const add=(name,value)=>balance.set(name,(balance.get(name)||0)+value)
  let total=0
  for(const r of rows){
    const cost=paise(r), names=members(r.people)
    add(r.payer.trim().toLowerCase(),cost)
    names.forEach((name,i)=>add(name,-Math.floor(cost/names.length)-(i<cost%names.length?1:0)))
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
if(typeof module!=='undefined') module.exports={ledger}
