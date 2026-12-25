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
