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

const vm=require('node:vm')
const fs=require('node:fs')
const a={name:'BTC',time:0,bars:{},pending:{}}
const sockets=[],timers=[],controls={interval:{value:'1'},play:{}}
let calls=0,clock=100000000
class MockSocket{
 constructor(){sockets.push(this);this.readyState=1}
 send(text){this.sent=JSON.parse(text)}
 close(){this.readyState=3;this.onclose?.()}
}
const env={
 WebSocket:MockSocket,Date:{now:()=>clock},AbortSignal,JSON,
 window:{addEventListener(){}},document:{addEventListener(){}},
 $:id=>controls[id],list:[a],m:a,render(){},schedule(){},
 setTimeout,clearTimeout,setInterval:(fn,ms)=>timers.push({fn,ms}),
 fetch:async(url,opts)=>{
  const data=JSON.parse(opts.body)
  if(data.type==='candleSnapshot')return {ok:true,json:async()=>[]}
  calls++
  return {ok:true,json:async()=>({coin:'BTC',time:clock,levels:[[{px:10}],[{px:12}]]})}
 },
 receive:(asset,book)=>Object.assign(asset,parseBook(book,asset.name,asset.time,clock))
}
vm.createContext(env)
vm.runInContext(fs.readFileSync(__dirname+'/feed.js','utf8'),env)
async function recovery(){
 env.startFeed()
 const flush=()=>new Promise(resolve=>setImmediate(resolve))
 await flush()
 assert.equal(a.p,11)
 assert.equal(a.via,'Snapshot')
 const poll=timers.find(t=>t.ms===4000).fn
 clock+=4000;poll();await flush()
 assert.equal(calls,2)
 assert.equal(a.time,clock)
 const first=sockets[0]
 clock+=100
 first.onmessage({data:JSON.stringify({channel:'l2Book',data:{coin:'BTC',time:clock,levels:[[{px:'12'}],[{px:'14'}]]}})})
 assert.equal(a.via,'Stream')
 assert.equal(a.p,13)
 poll();await flush();assert.equal(calls,2)
 clock+=16000;poll();await flush()
 assert.equal(sockets.length,2)
 assert.equal(first.readyState,3)
 controls.play.onclick()
 assert.equal(sockets.length,3)
 env.fetch=async()=>{throw Error('HTTP unavailable')}
 const request=env.info({type:'candleSnapshot'})
 await flush()
 const ws=sockets.at(-1)
 ws.onmessage({data:JSON.stringify({channel:'post',data:{id:ws.sent.id,response:{type:'info',payload:{data:[1]}}}})})
 assert.deepEqual(Array.from(await request),[1])
 console.log('Polling, stream recovery, manual retry and socket fallback passed')
}
recovery().catch(e=>{console.error(e);process.exitCode=1})

const {calendarBars,periodMs}=require('./feed.js')
assert.equal(periodMs('8h'),28800000)
assert.equal(periodMs('1w'),604800000)
const daily=[
 {t:Date.UTC(2023,11,31),values:[10,20,5,12]},
 {t:Date.UTC(2024,0,1),values:[12,23,9,20]},
 {t:Date.UTC(2024,0,2),values:[20,21,6,7]},
 {t:Date.UTC(2024,1,1),values:[7,22,3,19]}
]
assert.deepEqual(calendarBars(daily,true).map(b=>b.values),[[10,20,5,12],[12,23,3,19]])
assert.deepEqual(calendarBars(daily,false)[1].values,[12,23,6,7])
assert.ok(calendarBars(daily,true)[0].partial)
console.log('Calendar rollups and duration checks passed')
