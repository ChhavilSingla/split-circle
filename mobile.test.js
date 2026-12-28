const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const {entryDiff}=require('./cloud')
test('edits, removals and additions only touch changed entries',()=>{
  const a={id:'a',amount:50},b={id:'b',amount:5},c={id:'c'},d={id:'d'}
  const edited={...b,amount:30}
  assert.deepEqual(entryDiff([a,b,c],[a,edited,d]),[
    {id:'b',before:JSON.stringify(b),after:JSON.stringify(edited)},
    {id:'c',before:JSON.stringify(c),after:undefined},
    {id:'d',before:undefined,after:JSON.stringify(d)}
  ])
  assert.deepEqual(entryDiff([a,b],[b,a]),[])
})
test('standalone manifest and PNG sizes',()=>{
  const manifest=JSON.parse(fs.readFileSync('manifest.webmanifest'))
  assert.equal(manifest.display,'standalone')
  assert.equal(manifest.start_url,'./')
  for(const icon of manifest.icons){
    const png=fs.readFileSync(icon.src)
    assert.equal(icon.sizes,png.readUInt32BE(16)+'x'+png.readUInt32BE(20))
  }
})
test('offline shell covers subpath launch and excludes all private traffic',async()=>{
  const base='https://example.org/split-circle/'
  const events={},stored=new Set()
  const cache={addAll:files=>files.forEach(({url})=>{
    assert.ok(url.startsWith(base))
    assert.ok(fs.existsSync(url.slice(base.length).split('?')[0]||'index.html'))
    stored.add(url)
  }),match:url=>stored.has(url)?url:null}
  const self={location:{href:base+'sw.js'},addEventListener:(key,handler)=>events[key]=handler}
  vm.runInNewContext(fs.readFileSync('sw.js','utf8'),{self,Request,URL,Response,caches:{open:async()=>cache},fetch:async()=>{throw Error('offline')}})
  let result
  events.install({waitUntil:p=>result=p})
  await result
  const request=(url,mode='cors')=>{
    let response
    events.fetch({request:{url,mode,method:'GET'},respondWith:p=>response=p})
    return response
  }
  assert.equal(await request(base+'?launch=1','navigate'),base)
  const html=fs.readFileSync('index.html','utf8')
  for(const [,file] of html.matchAll(/(?:src|href)="((?:[\w.-]+|\.\/)[^":]*?)"/g)){
    const url=new URL(file,base).href
    assert.equal(await request(url),url)
  }
  assert.equal(request(base+'api/state'),undefined)
  assert.equal(request('https://firestore.googleapis.com/'),undefined)
  assert.equal(request('https://example.org/other/','navigate'),undefined)
})

const {groupEntries,replaceEntry,activityTotals,ledger}=require('./logic')
test('new entries isolate expenses, payments and balances from legacy data',()=>{
  const original=[
    {id:'a',date:'2026-12-21',title:'Dinner',payer:'A',people:'A,B',amount:600,category:'Food'},
    {id:'b',date:'2026-12-23',title:'Settlement',payer:'B',people:'A',amount:300,payment:true}
  ]
  const group={id:'trip',date:'2026-12-28',title:'Trip',kind:'group'}
  const records=original.concat(group)
  assert.equal(groupEntries(records).get('trip').items.length,0)
  const saved=replaceEntry(records,'trip',[{...original[0],id:'cab',amount:140}])
  const groups=groupEntries(JSON.parse(JSON.stringify(saved)))
  assert.deepEqual(groups.get('original').items,original)
  assert.deepEqual(ledger(groups.get('original').items).transfers,[])
  assert.equal(activityTotals(groups.get('trip').items).net,14000)
  assert.equal(ledger(groups.get('trip').items).balance.get('b'),-7000)
  const removed=groupEntries(replaceEntry(saved,'trip',[]))
  assert.equal(removed.get('trip').items.length,0)
  assert.deepEqual(removed.get('original').items,original)
})

test('deleting a group removes only its transactions, settlements and group record',()=>{
  const {removeGroup}=require('./logic')
  const legacy=[{id:'a'},{id:'b',payment:true}]
  const trip=[{id:'trip',kind:'group'},{id:'c',groupId:'trip'},{id:'d',payment:true,groupId:'trip'}]
  const empty={id:'empty',kind:'group'}
  const all=[...legacy,...trip,empty]
  assert.deepEqual(removeGroup(all,'trip'),[...legacy,empty])
  assert.deepEqual(removeGroup(all,'original'),[...trip,empty])
  assert.deepEqual(removeGroup(all,'empty'),[...legacy,...trip])
  assert.deepEqual(removeGroup(all,'unknown'),all)
  assert.deepEqual(removeGroup([...legacy,{kind:'group',id:'original'}],'original'),[])
})

test('welcome screen keeps the dashboard hidden and offers a local-only option',()=>{
  const html=fs.readFileSync('index.html','utf8')
  assert.match(html,/<main hidden>/)
  assert.match(html,/id="login"[^>]*>Sign in with Google/)
  assert.match(html,/id="guest">Continue as guest/)
  assert.match(html,/no online backup/)
  for(const id of ['profileBtn','profile','changeAccount','logout','copyLocal']){
    assert.equal(html.split('id="'+id+'"').length,2)
  }
})

test('syncing changes from a group preserves its independent identity',()=>{
  const old=[{id:'g',kind:'group',title:'Travel'},{id:'x',groupId:'g',amount:5}]
  const next=old.concat({id:'y',groupId:'g',amount:6})
  const [delta]=entryDiff(old,next)
  assert.equal(delta.id,'y')
  assert.equal(JSON.parse(delta.after).groupId,'g')
  assert.deepEqual(entryDiff(next,[]).map(x=>x.id),['g','x','y'])
})
