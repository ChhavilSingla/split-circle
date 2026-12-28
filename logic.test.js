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
