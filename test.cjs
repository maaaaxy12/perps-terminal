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
 send(text){this.sent=JSON.parse(text);(this.messages??=[]).push(this.sent)}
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
 const poll=()=>timers.filter(t=>t.ms===4000||t.ms===2000).forEach(t=>t.fn())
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
 const exchanges=ws.messages
 ws.send=text=>exchanges.push(JSON.parse(text))
 env.fetch=async()=>({ok:true,json:async()=>[]})
 let paints=0
 env.chart=()=>paints++
 ws.onopen()
 assert.ok(exchanges.some(x=>x.subscription?.interval==='1m'))
 const t=clock-clock%60000
 a.bars['1m']=[{t,values:[12,13,11,13],n:4}]
 const bar={t,s:'BTC',i:'1m',o:12,h:16,l:11,c:15,n:5}
 const emit=data=>ws.onmessage({data:JSON.stringify({channel:'candle',data})})
 emit(bar)
 assert.equal(a.bars['1m'][0].values[3],15)
 assert.equal(paints,1)
 emit({...bar,s:'SOL'});emit({...bar,i:'3m'});emit({...bar,n:3,c:12});emit({...bar,c:90})
 assert.equal(paints,1)
 clock+=250
 emit([{...bar,c:16,n:6}])
 assert.match(env.feedLabel(),/250 ms/)
 const merged=env.mergeHistory(a.bars['1m'],[{t,n:4,values:[12,13,11,13]}],60000,720)
 assert.equal(merged[0].values[3],16)
 clock=t+60000
 emit({...bar,t:clock,n:1})
 assert.equal(a.bars['1m'].length,2)
 controls.interval.value='240'
 env.selectCandles()
 assert.equal(exchanges.at(-2).method,'unsubscribe')
 assert.equal(exchanges.at(-1).subscription.interval,'4h')
 controls.interval.value='525600'
 env.selectCandles()
 assert.equal(exchanges.at(-1).subscription.interval,'1d')
 const sol={name:'SOL',bars:{},pending:{}}
 controls.interval.value='1'
 env.m=sol
 env.selectCandles()
 assert.equal(exchanges.at(-1).subscription.coin,'SOL')
 const tick={...bar,s:'SOL',t:clock,n:9}
 emit(tick);emit({...tick,n:7,c:12});emit({...tick,n:10,h:10})
 assert.equal(sol.buffer['1m'].n,9)
 env.info=async()=>[{...tick,n:8,c:12}]
 await env.historyFor(sol,1)
 assert.equal(sol.bars['1m'][0].values[3],15)
 assert.equal(sol.buffer['1m'],undefined)
 emit({...tick,s:'BTC',n:12})
 assert.equal(sol.bars['1m'][0].n,9)
 env.connect()
 const resumed=sockets.at(-1)
 resumed.onopen()
 assert.ok(resumed.messages.some(x=>x.method==='subscribe'&&x.subscription.coin==='SOL'&&x.subscription.interval==='1m'))
 emit({...tick,n:13})
 assert.equal(sol.bars['1m'][0].n,9)
 resumed.onmessage({data:JSON.stringify({channel:'candle',data:{...tick,n:11}})})
 assert.equal(sol.bars['1m'][0].n,11)
 console.log('Market switching, buffered history and reconnect isolation passed')
 console.log('Candle routing, redraw, lag, rollover, snapshot races and interval switching passed')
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

const studies=require('./indicators.js'),timeAxis=require('./drawings.js')
const samples=Array.from({length:60},(_,i)=>({t:i*60000,values:[i+1,i+2,i,i+1],volume:i+1}))
const all=new Set(['MA','EMA','BB','Volume','VWAP','RSI','MACD','ATR','Stoch'])
const stats=studies(samples,all)
assert.equal(stats.MA[0][18],null)
assert.equal(stats.EMA[0][19],10.5)
assert.equal(stats.BB[1][19],10.5)
assert.equal(stats.BB[0][19],10.5+2*Math.sqrt(33.25))
assert.equal(stats.Volume[0][10],11)
assert.equal(stats.VWAP[0][19],2870/210)
assert.equal(stats.RSI[0][14],100)
assert.equal(stats.MACD[0][25],7)
assert.equal(stats.MACD[2][33],0)
assert.equal(stats.ATR[0][13],2)
assert.equal(stats.Stoch[0].at(-1),null)
const waves=samples.map((row,i)=>({...row,values:[1,4,1,i%2?4:1]}))
assert.ok(studies(waves,all).Stoch.every(a=>a.at(-1)>0&&a.at(-1)<100))
assert.equal(studies(daily,all).Volume[0][0],null)
assert.equal(calendarBars(samples,false)[0].volume,1830)
const coords=timeAxis([{t:0},{t:31},{t:59}],30)
for(const i of [-1,.5,1,1.5,2,3])assert.equal(coords.index(coords.at(i)),i)
console.log('Indicator warmup, volume, rolling calculations and drawing coordinates passed')
