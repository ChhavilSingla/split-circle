const {ledger}=require('./logic')
const test=require('node:test'),assert=require('node:assert/strict')
const bill={amount:100,payer:'A',people:'A,b,c, B',category:'Food'}
test('duplicate names and remainder',()=>assert.equal(ledger([bill]).balance.get('a'),6666))
test('settling preserves spending',()=>{
  const payments=ledger([bill]).transfers.map(t=>({payer:t.from,people:t.to,amount:t.amount/100,payment:true}))
  const after=ledger([bill,...payments])
  assert.equal(after.total,10000)
  assert.deepEqual(after.transfers,[])
})
test('external payer',()=>assert.equal(ledger([{...bill,payer:'d'}]).balance.get('d'),10000))
test('zero sum across many costs',()=>assert.equal([...ledger(Array.from({length:100},(_,i)=>({...bill,amount:i+.01}))).balance.values()].reduce((a,b)=>a+b),0))
const {checkBill,shares}=require('./logic')
const trip={amount:3000,people:'A, B, C',payers:[{name:'A',amount:1800},{name:'B',amount:1200}],category:'Travel'}
test('two payers, three participants and one bill',()=>{
  assert.equal(checkBill(trip),'')
  const result=ledger([trip])
  assert.deepEqual([...result.balance],[['a',80000],['b',20000],['c',-100000]])
  assert.equal(result.total,300000)
  assert.equal(result.categories.get('Travel'),300000)
})
test('uneven shares and an external payer',()=>{
  const r={...trip,people:'C, B',exact:[40000,260000]}
  assert.equal(checkBill(r),'')
  assert.deepEqual([...ledger([r]).balance],[['a',180000],['b',80000],['c',-260000]])
})
test('duplicate payer names and invalid amounts rejected',()=>{
  for(const [name,amount] of [[' a ',1200],['b',1201],['b',1199],['b',0],['b',-1],['',1200]]){
    assert.ok(checkBill({...trip,payers:[trip.payers[0],{name,amount}]}))
  }
})
test('exact amounts must cover the entire expense',()=>{
  for(const exact of [[0,0,1],[300000],[NaN,0,0],[-1,1,300000]])assert.ok(checkBill({...trip,exact}))
})
test('mixed ledger with legacy bills settles without extra spending',()=>{
  const all=[trip,bill]
  const payments=ledger(all).transfers.map(t=>({payer:t.from,people:t.to,amount:t.amount/100,payment:true}))
  const after=ledger([...all,...payments])
  assert.deepEqual(after.transfers,[])
  assert.equal(after.total,310000)
})
test('odd paise remain balanced across 500 different bills',()=>{
  for(let i=1;i<=500;i++){
    const r={...trip,amount:(i+1)/100,payers:[{name:'a',amount:0.01},{name:'b',amount:i/100}]}
    assert.equal(checkBill(r),'')
    assert.equal(shares(r).reduce((n,s)=>n+s.value,0),i+1)
    assert.equal([...ledger([r]).balance.values()].reduce((a,b)=>a+b,0),0)
  }
})
test('custom categories survive saving and reuse existing capitalization',()=>{
  const {categoryLabel}=require('./logic')
  const label=categoryLabel('  Books  &   Stationery ',[])
  const saved=JSON.parse(JSON.stringify([{...bill,category:label}]))
  assert.equal(label,'Books & Stationery')
  assert.equal(categoryLabel('books & stationery',saved),label)
  assert.equal(ledger(saved).categories.get(label),10000)
  assert.equal(categoryLabel('food',[bill]),'Food')
})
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

const {checkPayment}=require('./logic')
const example=tripExample()
const amounts=[
  [360000,360000,360000,360000,360000],
  [60000,60000,60000,60000],
  [120000,85000,90000,60000,80000],
  [300000,300000,250000,150000],
  [33334,33333,33333],
  [120000,60000,120000,60000],
  [-30000,-30000,-30000,-30000,-30000],
  [50000,60000,50000,50000,50000]
]
amounts.forEach((expected,i)=>test(example[i].title+' per-person amounts',()=>{
  assert.equal(checkBill(example[i]),'')
  assert.deepEqual(shares(example[i]).map(s=>s.value),expected)
  assert.equal([...ledger([example[i]]).balance.values()].reduce((a,b)=>a+b),0)
}))
test('C to A payment changes balances but not net spending',()=>{
  const result=ledger(example),before=ledger(example.slice(0,-1))
  assert.equal(result.total,4045000)
  assert.equal(result.total,before.total)
  assert.equal(result.balance.get('a'),before.balance.get('a')-200000)
  assert.equal(result.balance.get('c'),before.balance.get('c')+200000)
  assert.deepEqual(Object.fromEntries(result.balance),{a:636666,b:-228333,c:-348333,d:510000,e:-570000})
  assert.equal(result.categories.get('Stay'),1650000)
})
test('invalid percentages, ratios, discounts and self payments rejected',()=>{
  assert.ok(checkBill({...example[3],parts:[1,2,3,4]}))
  assert.ok(checkBill({...example[5],parts:[0,0,0,0]}))
  assert.ok(checkBill({...example[7],parts:[-999999,0,0,0,0]}))
  assert.ok(checkPayment('A',' a ',10))
  assert.equal(checkPayment('C','A',200000),'')
})
test('weighted odd paise go to the largest remainder',()=>{
  assert.deepEqual(shares({...example[5],amount:0.02}).map(s=>s.value),[1,0,1,0])
})

test('trip recap separates refunds and payments',()=>{
  const {activityTotals}=require('./logic')
  assert.deepEqual(activityTotals(example),{expenses:4195000,refunds:150000,payments:200000,net:4045000})
  assert.equal(activityTotals(example.filter(r=>r.category==='Food')).net,795000)
})
test('personal statements reconcile through shared payments and refunds',()=>{
  const {balance,accounts}=ledger(example)
  for(const [name,a] of accounts){
    assert.equal(a.paid-a.share+a.sent-a.received,balance.get(name))
    for(const field of ['paid','share','sent','received'])
      assert.equal([...a.items.values()].reduce((n,x)=>n+x[field],0),a[field])
  }
  assert.equal(accounts.get('a').paid,1850000)
  assert.equal(accounts.get('a').received,200000)
  assert.equal(accounts.get('c').sent,200000)
  assert.equal(accounts.get('e').items.get(example[4]).share,0)
  assert.equal(accounts.get('b').items.get(example[5]).paid,160000)
})
