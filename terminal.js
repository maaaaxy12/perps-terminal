
const $=id=>document.getElementById(id), show=(id,v)=>{const el=$(id);if(el.textContent!==String(v))el.textContent=v}, usd=c=> (c/100).toLocaleString('en-US',{style:'currency',currency:'USD'}), fmt=v=>v>0?v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:Math.min(12,Math.max(2,5-Math.floor(Math.log10(v))))}):'—'
let list=[],m,balance=1000000
function log(t){if($('ledger').childElementCount>=500)$('ledger').lastElementChild.remove();let p=document.createElement('p');p.textContent=m.name+' / '+t;$('ledger').prepend(p)}
function add(name,r,cap){
 m={name,r,cap,time:0,p:0,bars:{},pending:{},used:0,clip:0}
 list.push(m);$('markets').add(new Option(name+' / USD',list.length-1));$('markets').selectedIndex=list.length-1
}
let queued
function schedule(){if(!queued)queued=requestAnimationFrame(()=>{queued=null;render()})}
function receive(a,book){
 const quote=parseBook(book,a.name,a.time)
 if(!quote)return
 Object.assign(a,quote)
 if(a.q&&settle(a.q,a.p,a.r).liquidate){
  const previous=m;m=a;settlePosition();show('note',a.name+' · '+$('note').textContent);m=previous;tab(2)
 }
 schedule()
}
function settlePosition(){
 if(!fresh(m))return
 let q=m.q,a=settle(q,m.p,m.r);closed.unshift([m.name,q.d===1?"Long":"Short",fmt(q.entry),fmt(m.p),usd(a.payout-q.c),a.liquidate?"Liquidation":"Manual"]);balance+=a.payout;m.r-=a.use;m.used+=a.use;m.clip+=a.clip;m.q=null
 let t=(a.liquidate?(a.raw<0?'Your position liquidated':'Counterparty liquidated'):'Closed')+' · returned '+usd(a.payout)+' · reserve used '+usd(a.use)+' · clipped '+usd(a.clip)
 log(t);show('note',t)
}
function preview(q){
 show('which',m.name+' · '+(m.q?'OPEN POSITION':'ORDER PREVIEW'))
 if(!q){show('scenarios','Enter a valid margin to compare outcomes.');return}
 $('scenarios').innerHTML='<table><tr><th>Move</th><th>Mark</th><th>Your P&L</th><th>Reserve used</th><th>Gains clipped</th><th>Liquidated side</th></tr>'+[-25,-5,-1,1,5,25].map(x=>{
 let price=m.p*(1+x/100),a=settle(q,price,m.r),pnl=a.payout-q.c
 return '<tr><td>'+(x>0?'+':'')+x+'%</td><td>'+fmt(price)+'</td><td class="'+(pnl<0?'loss':'mint')+'">'+usd(pnl)+'</td><td>'+usd(a.use)+'</td><td>'+usd(a.clip)+'</td><td>'+(a.liquidate?(a.raw<0?'You':'Counterparty'):'—')+'</td></tr>'
 }).join('')+'</table>'
}
function render(){
 show('cash',usd(balance));show('mark',fresh(m)?'$'+fmt(m.p):'—');$('gear').max=m.cap
 let q=m.q,c=Number($('margin').value)*100,k=Number($('gear').value)
 for(let id of ['side','margin','gear'])$(id).disabled=!!q
 if(q){$('margin').value=q.c/100;$('gear').value=q.n/q.c;$('side').value=q.d}
 show('size',usd(q?q.n:c*k));show('lev',$('gear').value+'×');show('trade',q?'Close position':'Open position')
 $('trade').disabled=!q&&(!Number.isInteger(c/100)||c<100||c>balance)
 preview(q||($('trade').disabled?null:{c,n:c*k,d:+$('side').value,entry:m.p}))
 show('reserve',usd(m.r));show('used',usd(m.used));show('clip',usd(m.clip))
 $('pos').innerHTML=q?'<p>Entry <b>'+fmt(q.entry)+'</b></p><p>Open P&L <b>'+usd(settle(q,m.p,m.r).raw)+'</b></p>':($('trade').disabled?'<p>Enter whole dollars within your balance.</p>':'<p>Entry price <b>'+fmt(m.p)+'</b></p>')
 show('maxlev',m.cap+'×')
 const valid=fresh(m)
 show('move',valid?'Mid':'')
 show('source',valid?(m.via||'Book')+' · Bid '+fmt(m.bid)+'   /   Ask '+fmt(m.ask):(m.problem||(m.time?'Stale prices':'Waiting for quotes'))+' · Trading paused')
 if($('candlestatus'))show('candlestatus',feedLabel())
 show('clock',m.time?'Book '+new Date(m.time).toISOString().slice(11,19)+' UTC':'')
 if(!valid){
  $('trade').disabled=true;show('pos','');show('scenarios','Waiting for a current quote.');show('trade','Waiting for price')
 }
 Array.from($('dir').children).forEach((b,i)=>{b.disabled=!!q;b.classList.toggle('on',i===$('side').selectedIndex);b.setAttribute('aria-pressed',String(i===$('side').selectedIndex))})
 if(!q&&valid)show('trade','Open '+($('side').value==1?'long':'short')+' position')
 account()
 chart()
}

const closed=[]
function table(head,rows,empty){
 if(!rows.length)return '<p>'+empty+'</p>'
 return '<table><thead><tr>'+head.split('|').map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
}
function pair(a){return '<button data-id="'+list.indexOf(a)+'">'+a.name+' / USD</button>'}
function spark(a){
 const v=(a.bars["1m"]||[]).slice(-48).map(b=>b.values[3]);if(v.length<2)return "—";const lo=Math.min(...v),hi=Math.max(...v)
 return '<svg width="110" height="26"><polyline points="'+v.map((p,i)=>i*2.3+','+(23-20*(p-lo)/(hi-lo||1))).join(' ')+'" fill="none" stroke="#bbb" stroke-width="1.35"/></svg>'
}
// Keep focused controls mounted when only numeric quote cells change.
function updateRows(id,head,rows,empty){
 const container=$(id),old=container.lastRows
 if(!old||old.length!==rows.length){
  container.innerHTML=table(head,rows,empty)
 }else{
  const body=container.querySelector('tbody')
  rows.forEach((row,i)=>row.forEach((cell,j)=>{
   if(cell!==old[i][j])body.rows[i].cells[j].innerHTML=cell
  }))
 }
 container.lastRows=rows
}
function account(){
 const open=list.filter(a=>a.q)
 let locked=0,pnl=0
 const rows=open.map(a=>{
  const q=a.q,value=settle(q,a.p,a.r).raw
  locked+=q.c;pnl+=value
  return [pair(a),q.d===1?'Long':'Short',usd(q.c),fmt(q.entry),fresh(a)?fmt(a.p):"Stale",fresh(a)?usd(value):"—",'<button data-close="'+list.indexOf(a)+'">Close</button>']
 })
 show('locked',usd(locked));show('pnl',usd(pnl));show('equity',usd(balance+locked+pnl))
 show('count',open.length);$('closeall').disabled=!open.length
 updateRows('positions','Market|Side|Margin|Entry|Mark|Open P&L|Action',rows,'No open positions. Open a paper trade using the order ticket.')
 if($('history').recordCount!==closed.length){
 $('history').recordCount=closed.length
 $('history').innerHTML=table('Market|Side|Entry|Exit|Realised P&L|Settlement',closed,'Closed positions will appear here.')
 }
 updateRows('quotes','Market|Mid price|1h change|1h high|1h low|Max leverage|Last 48 min',list.map(a=>{
 const bars=a.bars['1m']||[],ok=bars.length>=61&&Date.now()-bars.at(-1).t<90000
 const delta=ok?(bars.at(-1).values[3]/bars.at(-61).values[3]-1)*100:0
 return [pair(a),fresh(a)?'$'+fmt(a.p):a.time?'Stale':'Waiting',ok?(delta>=0?'+':'')+delta.toFixed(2)+'%':'—',ok?fmt(Math.max(...bars.slice(-60).map(b=>b.values[1]))):'—',ok?fmt(Math.min(...bars.slice(-60).map(b=>b.values[2]))):'—',a.cap+'×',ok?spark(a):'—']
 }))
 const d=+$('side').value,k=+$('gear').value
 if(open.some(a=>!fresh(a))){show('equity','—');show('pnl','—');$('closeall').disabled=true}
 show('liq',!fresh(m)?'—':fmt((m.q?.entry??m.p)*(1-d*(1/k-.05))))
 document.querySelectorAll('.field button').forEach(b=>b.disabled=!!m.q)
}
function tab(i){
 ;['quotes','positions','history','scenarios','ledger'].forEach((id,j)=>{
  $(id).hidden=i!==j;$('tabs').children[j].classList.toggle('on',i===j)
 })
 $('which').hidden=i!==3
 $('home').classList.toggle('active',i!==1&&i!==2)
 $('portfolio').classList.toggle('active',i===1||i===2)
}
$('tabs').onclick=e=>{if(e.target.tagName==='BUTTON')tab(Array.from($('tabs').children).indexOf(e.target))}
$('home').onclick=()=>tab(0)
$('portfolio').onclick=()=>tab(1)
$('rules').onclick=()=>$('info').showModal()
$('lower').onclick=e=>{
 const {id,close}=e.target.dataset
 if(id!==undefined){$('markets').selectedIndex=+id;$('markets').onchange()}
 if(close!==undefined&&fresh(list[+close])){const prev=m;m=list[+close];settlePosition();show('note',m.name+' · '+$('note').textContent);m=prev;render()}
}
$('closeall').onclick=()=>{
 const prev=m
 if(list.some(a=>a.q&&!fresh(a)))return
 for(const a of list)if(a.q){m=a;settlePosition()}
 m=prev;show('note','All positions closed.');render();tab(2)
}
document.querySelector('.field').onclick=e=>{
 if(e.target.tagName!=='BUTTON'||m.q)return
 const n=+$('margin').value
 $('margin').value=Math.min(Math.floor(balance/100),Math.max(1,Math.floor(e.target.textContent==='½'?n/2:e.target.textContent==='2×'?n*2:balance/100)))
 render()
}
$('interval').onchange=()=>{historyFor(m,+$('interval').value);chart()}
$('mode').onclick=()=>{candles=!candles;show('mode',candles?'Candles':'Line');chart()}
new ResizeObserver(()=>{if(m)chart()}).observe($('plot'))

$('dir').onclick=e=>{if(!m.q&&e.target.tagName==='BUTTON'){$('side').selectedIndex=Array.from($('dir').children).indexOf(e.target);render()}}
$('trade').onclick=()=>{
 if(!fresh(m))return render()
 show('note','')
 tab(m.q?2:1)
 if(m.q)settlePosition()
 else{let c=+$('margin').value*100;if(!Number.isSafeInteger(c)||c%100||c<100||c>balance)return;m.q={c,n:c*+$('gear').value,d:+$('side').value,entry:m.p};balance-=c;log($('side').selectedOptions[0].text+' '+usd(m.q.n)+' at '+fmt(m.p))}
 render()
}
$('markets').onchange=()=>{m=list[$('markets').selectedIndex];historyFor(m,+$('interval').value);show('note','');render()}
$('side').onchange=$('gear').oninput=$('margin').oninput=render
$('create').onclick=()=>{$('modal').showModal()}
$('cancel').onclick=()=>$('modal').close()
$('reset').onclick=()=>{if(confirm('Clear all simulated markets and positions?'))location.reload()}

$('form').onsubmit=async e=>{
 e.preventDefault()
 const name=$('symbol').value.toUpperCase()
 if(list.some(a=>a.name===name))return alert('Already in your markets.')
 if(list.length>=10)return alert('Maximum ten markets per session.')
 const btn=$('form').querySelector('.primary')
 btn.disabled=true
 try{
  const book=await info({type:'l2Book',coin:name})
  if(!$('modal').open||name!==$('symbol').value.toUpperCase())return
  if(!parseBook(book,name))throw Error()
  add(name,+$('pool').value*100,+$('cap').value)
  subscribe(m);receive(m,book);refreshHistory();tab(0);$('modal').close();render()
 }catch{alert('No current book for this symbol. Check the symbol or connection.')}
 finally{btn.disabled=false}
}
add('HYPE',10000,10)
add('SOL',10000,10)
add('BTC',10000,10)
list.reverse()
$('markets').replaceChildren(...list.map(a=>new Option(a.name+' / USD')))
$('markets').selectedIndex=0
tab(0);render();startFeed()
