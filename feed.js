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

async function info(data){
 const res=await fetch('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(6500),cache:'no-store'})
 if(!res.ok)throw Error('Venue unavailable')
 return res.json()
}
async function historyFor(a,interval){
 const endTime=Date.now(),key=interval+'m'
 if(a.pending[key])return
 a.pending[key]=true
 try{
  const rows=await info({type:'candleSnapshot',req:{coin:a.name,interval:key,startTime:endTime-95*interval*60000,endTime}})
  a.bars[key]=parseBars(rows,a.name,key)
 }catch{a.bars[key]=[]}
 finally{a.pending[key]=false;schedule()}
}
function refreshHistory(){
 for(const a of list)historyFor(a,1)
 if(+$('interval').value!==1)historyFor(m,+$('interval').value)
}
let socket,retry,delay=1500
function subscribe(a){
 if(socket?.readyState===1)socket.send(JSON.stringify({method:'subscribe',subscription:{type:'l2Book',coin:a.name}}))
}
async function fallback(a){
 if(a.polling||fresh(a))return
 a.polling=true
 try{receive(a,await info({type:'l2Book',coin:a.name}))}catch{}finally{a.polling=false}
}
function connect(){
 clearTimeout(retry)
 const ws=new WebSocket('wss://api.hyperliquid.xyz/ws')
 socket=ws
 ws.onopen=()=>list.forEach(subscribe)
 ws.onmessage=e=>{
  if(ws!==socket)return
  let event
  try{event=JSON.parse(e.data)}catch{return}
  if(event.channel!=='l2Book')return
  const a=list.find(a=>a.name===event.data?.coin)
  if(a){receive(a,event.data);delay=1500}
 }
 ws.onclose=()=>{
  if(socket!==ws)return
  retry=setTimeout(connect,delay);delay=Math.min(30000,delay*2)
 }
 ws.onerror=()=>ws.close()
}
function startFeed(){
 refreshHistory();connect()
 setInterval(refreshHistory,20000)
 setInterval(()=>list.forEach(fallback),5000)
 setInterval(render,1000)
}
