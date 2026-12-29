// Only accept timestamped, two-sided books from the selected perpetual venue.
function fresh(a,now=Date.now()){
 return a.time>0 && now-a.time<10000 && a.time-now<=2000
}
function parseBook(book,name,previous=0,now=Date.now()){
 if(book?.coin!==name||!Number.isSafeInteger(book.time)||book.time<=previous||!fresh(book,now))return
 const bid=Number(book.levels?.[0]?.[0]?.px),ask=Number(book.levels?.[1]?.[0]?.px)
 if(!(bid>0&&ask>bid&&Number.isFinite(ask)))return
 return {bid,ask,p:(bid+ask)/2,time:book.time}
}
const intervals={1:'1m',3:'3m',5:'5m',15:'15m',30:'30m',60:'1h',120:'2h',240:'4h',480:'8h',720:'12h',1440:'1d',4320:'3d',10080:'1w',43200:'1M',525600:'1Y'}
function periodMs(key){return parseInt(key)*({m:1,h:60,d:1440,w:10080}[key.at(-1)]||1)*60000}
function calendarBars(days,yearly){
 const result=[]
 for(const day of days){
  const date=new Date(day.t),year=date.getUTCFullYear(),month=yearly?0:date.getUTCMonth()
  const t=Date.UTC(year,month,1)
  const next=yearly?Date.UTC(year+1,0,1):Date.UTC(year,month+1,1)
  const [o,h,l,c]=day.values
  let bar=result.at(-1)
  if(!bar||bar.t!==t){
   bar={t,values:[o,h,l,c],first:day.t,volume:0}
   result.push(bar)
  }
  bar.volume+=day.volume
  bar.values[1]=Math.max(bar.values[1],h)
  bar.values[2]=Math.min(bar.values[2],l)
  bar.values[3]=c
  bar.partial=bar.first!==t||day.t+86400000<next||next>Date.now()
 }
 return result
}
function parseBars(rows,name,interval,now=Date.now()){
 if(!Array.isArray(rows))return []
 const width=periodMs(interval)
 const bars=rows.filter(Boolean).map(r=>({t:r.t,volume:r.v==null?NaN:Number(r.v),n:Number(r.n??0),values:[+r.o,+r.h,+r.l,+r.c],name:r.s,interval:r.i}))
 .filter(b=>b.name===name&&b.interval===interval&&Number.isSafeInteger(b.t)&&b.t<=now+2000
  &&Number.isSafeInteger(b.n)&&b.n>=0&&b.values[1]>=Math.max(b.values[0],b.values[3])&&b.values[2]<=Math.min(b.values[0],b.values[3])
  &&b.values.every(x=>x>0&&Number.isFinite(x)))
 .sort((a,b)=>a.t-b.t)
 if(!bars.length||now-bars.at(-1).t>width+30000)return []
 let start=bars.length-1
 while(start>0&&bars[start].t-bars[start-1].t===width)start--
 return bars.slice(start)
}
if(typeof module!=='undefined')module.exports={fresh,parseBook,parseBars,calendarBars,periodMs}

let socket,retry,delay=1500,lastMessage=0,sequence=0
const requests=new Map()
function throughSocket(payload){
 return new Promise((resolve,reject)=>{
  if(socket?.readyState!==1)return reject(Error('Socket offline'))
  const id=++sequence
  const timeout=setTimeout(()=>{requests.delete(id);reject(Error('Timeout'))},5000)
  requests.set(id,response=>{
   clearTimeout(timeout)
   const data=response?.payload?.data
   if(response?.type==='info'&&data!=null)resolve(data)
   else reject(Error('No data'))
  })
  socket.send(JSON.stringify({method:'post',id,request:{type:'info',payload}}))
 })
}
async function info(data){
 try{
  const res=await fetch('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(5500),cache:'no-store'})
  if(!res.ok)throw Error('HTTP '+res.status)
  return await res.json()
 }catch(error){
  if(socket?.readyState===1)return throughSocket(data)
  throw error
 }
}
// Only the visible chart needs a candle subscription. Calendar bars use daily trades.
let active=null,streamAt=0,previousAt=0,pingSent=0,rtt=null,lastPoll=0
function activeKey(){
 const k=intervals[+$('interval').value]
 return k==='1M'||k==='1Y'?'1d':k
}
function selectCandles(){
 const key=activeKey()
 if(!key||!m||socket?.readyState!==1)return
 if(active?.coin===m.name&&active.interval===key)return
 if(active)socket.send(JSON.stringify({method:'unsubscribe',subscription:active}))
 active={type:'candle',coin:m.name,interval:key}
 streamAt=previousAt=lastPoll=0
 socket.send(JSON.stringify({method:'subscribe',subscription:active}))
}
function feedLabel(){
 const now=Date.now(),age=now-streamAt,key=activeKey()
 const streaming=active?.coin===m.name&&active.interval===key&&age<5000&&streamAt
 const snapshot=m.received?.[key]
 const state=streaming?'Candles live · '+(age/1000).toFixed(1)+'s ago'+(previousAt&&streamAt-previousAt<5000?' · Δ '+(streamAt-previousAt)+' ms':''):
 snapshot?'Candle snapshot · '+Math.floor((now-snapshot)/1000)+'s ago':'Waiting for candles'
 return state+(rtt===null?'':' · '+rtt+' ms RTT')
}
function ping(){
 if(socket?.readyState!==1)return
 if(pingSent){rtt=null;return}
 pingSent=Date.now()
 socket.send(JSON.stringify({method:'ping'}))
}
function saveBars(a,key,rows){
 a.bars[key]=rows
 if(key==='1d'){
  a.bars['1M']=calendarBars(rows,false)
  a.bars['1Y']=calendarBars(rows,true)
 }
}
function mergeHistory(current, incoming, width, depth){
 // Retain stream updates that arrived while the HTTP request was in flight.
 const map=new Map(current.map(bar=>[bar.t,bar]))
 for(const bar of incoming){
  const old=map.get(bar.t)
  if(!old||old.n==null||old.n<bar.n)map.set(bar.t,bar)
 }
 const joined=Array.from(map.values()).sort((a,b)=>a.t-b.t)
 let start=joined.length-1
 while(start>0&&joined[start].t-joined[start-1].t===width)start--
 return joined.slice(start).slice(-depth)
}
function ingestCandle(row){
 if(!active||row?.s!==active.coin||row.i!==active.interval||row.s!==m.name||row.i!==activeKey())return
 const key=row.i,width=periodMs(key),now=Date.now()
 if(!Number.isSafeInteger(row.t)||row.t%width!==0||row.t>now+2000||row.t+width<=now)return
 const bar=parseBars([row],m.name,key,now)[0]
 if(!bar)return
 const rows=m.bars[key]||[],last=rows.at(-1)
 if(last&&(bar.t<last.t||bar.t===last.t&&bar.n<last.n))return
 if(last&&bar.t>last.t+width){
  if(now-lastPoll>=2000){lastPoll=now;historyFor(m,+$('interval').value)}
  return
 }
 previousAt=streamAt;streamAt=now
 // Cache the newest trade while the first history request is still pending.
 if(!last){
  const buffered=m.buffer?.[key]
  if(!buffered||bar.t>buffered.t||bar.t===buffered.t&&bar.n>buffered.n){
   ;(m.buffer??={})[key]=bar
  }
  return
 }
 if(last.t===bar.t&&last.n===bar.n&&last.values.every((v,i)=>v===bar.values[i]))return
 const next=last.t===bar.t?rows.slice(0,-1):rows.slice(1-(key==='1d'?4999:720))
 next.push(bar)
 saveBars(m,key,next)
 chart(last.t===bar.t?rows:null)
}

async function historyFor(a,interval){
 const endTime=Date.now(),requested=intervals[interval]
 const key=['1Y','1M'].includes(requested)?'1d':requested
 if(!key)return
 if(a===m)selectCandles()
 const width=periodMs(key), prior=a.bars[key]||[]
 const depth=key==='1d'?4999:720
 const startTime=prior.length?Math.max(endTime-depth*width,prior.at(-1).t-width):endTime-depth*width
 if(a.pending[key])return
 a.pending[key]=true
 try{
  const rows=await info({type:'candleSnapshot',req:{coin:a.name,interval:key,startTime,endTime}})
  const bars=parseBars(rows,a.name,key)
  if(bars.length){
   const pending=a.buffer?.[key]
   if(pending&&pending.t<=bars.at(-1).t+width){
    if(pending.t>bars.at(-1).t)bars.push(pending)
    else if(pending.t===bars.at(-1).t&&pending.n>=bars.at(-1).n)bars[bars.length-1]=pending
    delete a.buffer[key]
   }
   saveBars(a,key,mergeHistory(a.bars[key]||[],bars,width,depth))
   ;(a.received??={})[key]=Date.now()
  }
 }catch{/* Keep the previous snapshot. The chart independently checks its age. */}
 finally{a.pending[key]=false;schedule()}
}
function refreshHistory(){
 for(const a of list)historyFor(a,1)
 if(+$('interval').value!==1)historyFor(m,+$('interval').value)
}
function subscribe(a){
 if(socket?.readyState===1)socket.send(JSON.stringify({method:'subscribe',subscription:{type:'l2Book',coin:a.name}}))
}
function accept(a,book,source){
 const previous=a.time
 receive(a,book)
 if(a.time>previous){a.via=source;a.problem='';return true}
 if(!fresh(a))a.problem=book?.time?'Outdated quote · Check clock':'Invalid quote'
 return false
}
async function fallback(a){
 if(a.polling||(fresh(a)&&Date.now()-a.time<1500))return
 a.polling=true
 try{accept(a,await info({type:'l2Book',coin:a.name}),'Snapshot')}
 catch(e){a.problem=e.message.startsWith('HTTP')?e.message:'Exchange unreachable'}
 finally{a.polling=false;schedule()}
}
function reconnect(){
 clearTimeout(retry)
 retry=setTimeout(connect,delay)
 delay=Math.min(30000,delay*2)
}
function connect(){
 clearTimeout(retry)
 active=null;streamAt=previousAt=pingSent=0;rtt=null
 const old=socket
 socket=null
 if(old)old.close()
 lastMessage=Date.now()
 let ws
 try{ws=new WebSocket('wss://api.hyperliquid.xyz/ws')}catch{reconnect();return}
 socket=ws
 ws.onopen=()=>{
  if(socket!==ws)return
  list.forEach(subscribe)
  selectCandles()
  ping()
  historyFor(m,+$('interval').value)
 }
 ws.onmessage=e=>{
  if(ws!==socket)return
  let event
  try{event=JSON.parse(e.data)}catch{return}
  if(event?.channel==='pong'){
   if(pingSent){rtt=Math.max(0,Date.now()-pingSent);pingSent=0}
   return
  }
  if(event?.channel==='candle'){
   for(const row of Array.isArray(event.data)?event.data:[event.data])ingestCandle(row)
   return
  }
  if(event?.channel==='post'){
   const id=event.data?.id
   requests.get(id)?.(event.data.response)
   requests.delete(id)
   return
  }
  if(event?.channel!=='l2Book')return
  const a=list.find(a=>a.name===event.data?.coin)
  if(a&&accept(a,event.data,'Stream')){lastMessage=Date.now();delay=1500}
 }
 ws.onclose=()=>{if(socket===ws){socket=null;active=null;rtt=null;streamAt=0;reconnect()}}
 ws.onerror=()=>ws.close()
}
function resumeFeed(){
 connect()
 list.forEach(fallback)
 refreshHistory()
}
function startFeed(){
 resumeFeed()
 $('play').onclick=resumeFeed
 window.addEventListener('online',resumeFeed)
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden){render();if(!socket||Date.now()-lastMessage>10000)resumeFeed()}
 })
 setInterval(()=>{
  // Keep background watchlist history current without polling the active stream.
  for(const a of list)if(a!==m||activeKey()!=='1m')historyFor(a,1)
 },20000)
 setInterval(()=>{
  const now=Date.now()
  if((!streamAt||now-streamAt>5000||!m.bars[activeKey()])&&now-lastPoll>=2000){
   lastPoll=now
   historyFor(m,+$('interval').value)
  }
 },2000)
 setInterval(()=>{
  if(pingSent&&Date.now()-pingSent>10000){pingSent=0;rtt=null}
  ping()
 },15000)
 setInterval(()=>{
  if(socket&&Date.now()-lastMessage>15000)connect()
  list.filter(a=>a!==m).forEach(fallback)
 },4000)
 setInterval(()=>fallback(m),2000)
 setInterval(render,1000)
}
