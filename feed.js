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
function parseBars(rows,name,interval,now=Date.now()){
 if(!Array.isArray(rows))return []
 const width=parseInt(interval)*60000
 const bars=rows.map(r=>({t:r.t,values:[+r.o,+r.h,+r.l,+r.c],name:r.s,interval:r.i}))
 .filter(b=>b.name===name&&b.interval===interval&&Number.isSafeInteger(b.t)&&b.t<=now+2000&&b.values.every(x=>x>0&&Number.isFinite(x)))
 .sort((a,b)=>a.t-b.t)
 if(!bars.length||now-bars.at(-1).t>width+30000)return []
 let start=bars.length-1
 while(start>0&&bars[start].t-bars[start-1].t===width)start--
 return bars.slice(start)
}
if(typeof module!=='undefined')module.exports={fresh,parseBook,parseBars}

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
async function historyFor(a,interval){
 const endTime=Date.now(),key=interval+'m'
 if(a.pending[key])return
 a.pending[key]=true
 try{
  const rows=await info({type:'candleSnapshot',req:{coin:a.name,interval:key,startTime:endTime-95*interval*60000,endTime}})
  const bars=parseBars(rows,a.name,key)
  if(bars.length>=2)a.bars[key]=bars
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
 if(a.polling||(fresh(a)&&Date.now()-a.time<3000))return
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
  if(!m.bars['1m'])refreshHistory()
 }
 ws.onmessage=e=>{
  if(ws!==socket)return
  let event
  try{event=JSON.parse(e.data)}catch{return}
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
 ws.onclose=()=>{if(socket===ws){socket=null;reconnect()}}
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
 setInterval(refreshHistory,20000)
 setInterval(()=>{
  if(socket&&Date.now()-lastMessage>15000)connect()
  list.forEach(fallback)
 },4000)
 setInterval(render,1000)
}
