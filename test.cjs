const assert = require('node:assert/strict')
const settle = require('./settlement.js')
let cases=0
for(const d of [-1,1]) for(const leverage of [1,2,5,10]){
 for(const reserve of [0,1,10000,1000000]){
  for(let p=1;p<=300;p++){
   const q={d,c:50000,n:leverage*50000,entry:150}
   const a=settle(q,p,reserve),b=settle({...q,d:-d},p,reserve)
   assert.equal(a.payout+b.payout,100000+a.use)
   assert.ok(a.payout>=0 && b.payout>=0 && a.use<=reserve)
   assert.equal(a.liquidate,b.liquidate)
   cases++
  }
 }
}
const q={d:1,c:50000,n:250000,entry:100}
assert.equal(settle(q,85,0).liquidate,true)
assert.equal(settle(q,85.01,0).liquidate,false)
assert.equal(settle(q,75,10000).payout,0)
assert.equal(settle(q,125,10000).clip,2500)
console.log(cases+' paired settlements and four boundary checks passed')

const {parseBook,fresh,parseBars}=require('./feed.js')
const now=Date.now()
for(const coin of ['BTC','SOL','HYPE']){
 const b={coin,time:now,levels:[[{px:'100'}],[{px:'102'}]]}
 assert.equal(parseBook(b,coin).p,101)
 assert.equal(parseBook(b,'OTHER'),undefined)
 assert.equal(parseBook(b,coin,now),undefined)
 assert.equal(parseBook({...b,time:now-11000},coin),undefined)
 assert.equal(parseBook({...b,time:now+5000},coin),undefined)
 assert.equal(parseBook({...b,levels:b.levels.slice().reverse()},coin),undefined)
 assert.equal(fresh(b,now+10000),false)
 const bar={s:coin,i:'1m',t:now,o:'1',h:'3',l:'1',c:'2'}
 assert.equal(parseBars([bar],coin,'1m').length,1)
 assert.equal(parseBars([bar],coin,'5m').length,0)
}
console.log('27 market data checks passed')
