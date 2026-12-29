let candles=true,pointer=null,hoverY=null,drag=null,view=null,seriesId='',anchor=null
let spacing=11,scaleY=1,shiftY=0,fitDay=false
const plot=document.getElementById('plot')
plot.tabIndex=0
plot.style.touchAction='none'
plot.title=''
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
function resetView(){
 spacing=11;scaleY=1;shiftY=0;anchor=null;fitDay=false
}
function moveTo(index){
 if(!view)return
 const {all,span}=view
 const end=clamp(Math.round(index),Math.min(all.length,span)-1,all.length-1)
 anchor=end===all.length-1?null:all[end].t
}
function zoomBy(factor,at){
 if(!view)return
 const {all,end,dx,right}=view
 const distance=right-51-(at??right-51)
 const fixed=end-distance/dx
 fitDay=false
 spacing=clamp(dx*factor,Math.max(2.5,(right-72)/Math.max(1,all.length-1)),75)
 view.span=Math.floor((right-72)/spacing)+1
 moveTo(fixed+distance/spacing)
 chart()
}
const controls=document.createElement('div')
controls.style.cssText='position:absolute;bottom:38px;left:18px;display:flex;gap:3px;background:#101010;border:1px solid #303030;border-radius:5px'
function tool(label,title,action){
 const b=document.createElement('button')
 b.textContent=label;b.title=title;b.setAttribute('aria-label',title)
 b.style.cssText='height:27px;padding:0 8px;font-size:13px'
 b.onclick=action;controls.append(b);return b
}
tool('−','Zoom out',()=>zoomBy(.8))
tool('+','Zoom in',()=>zoomBy(1.25))
tool('24h','Last 24 hours',()=>{
 const el=$('interval');el.value='15';el.onchange()
 resetView();fitDay=true;chart()
})
tool('↺','Reset chart zoom',()=>{resetView();chart()})
const latest=tool('Latest →','Return to latest candle',()=>{anchor=null;shiftY=0;chart()})
plot.after(controls)
plot.addEventListener('wheel',e=>{
 if(!view||!e.deltaY)return
 e.preventDefault()
 const factor=Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-180,180)*.0025)
 if(e.offsetX>=view.right){scaleY=clamp(scaleY*factor,.15,8);chart()}
 else zoomBy(factor,e.offsetX)
},{passive:false})
plot.ondblclick=()=>{resetView();chart()}
plot.onpointerdown=e=>{
 if(!view||e.button!==0)return
 plot.setPointerCapture(e.pointerId)
 drag={x:e.clientX,y:e.clientY,end:view.end,base:shiftY,scale:scaleY,axis:e.offsetX>=view.right}
 plot.style.cursor='grabbing'
}
plot.onpointermove=e=>{
 if(!view)return
 if(drag){
  const dy=e.clientY-drag.y
  if(drag.axis)scaleY=clamp(drag.scale*Math.exp(-dy/140),.15,8)
  else{
   moveTo(drag.end-(e.clientX-drag.x)/view.dx)
   shiftY=clamp(drag.base+dy/plot.clientHeight,-.85,.85)
  }
  pointer=null
 }else{
  pointer=e.offsetX;hoverY=e.offsetY
  plot.style.cursor=pointer>=view.right?'ns-resize':'crosshair'
 }
 chart()
}
plot.onlostpointercapture=()=>{drag=null;plot.style.cursor='crosshair'}
plot.onpointerleave=()=>{pointer=hoverY=null;chart()}
plot.onkeydown=e=>{
 if(!view)return
 if(e.key==='ArrowLeft'||e.key==='ArrowRight')moveTo(view.end+(e.key==='ArrowLeft'?-5:5))
 else if(e.key==='Home')moveTo(0)
 else if(e.key==='End')anchor=null
 else if(e.key==='+'||e.key==='=')zoomBy(1.25)
 else if(e.key==='-')zoomBy(.8)
 else if(e.key==='0')resetView()
 else return
 e.preventDefault();chart()
}
function chart(){
 const c=plot.getContext('2d'),d=devicePixelRatio||1
 const W=plot.clientWidth,H=plot.clientHeight
 if(!W||!H)return
 if(plot.width!==Math.round(W*d)||plot.height!==Math.round(H*d)){
  plot.width=Math.round(W*d);plot.height=Math.round(H*d)
 }
 c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,W,H)
 const key=intervals[+$('interval').value],id=m.name+':'+key
 if(id!==seriesId){seriesId=id;resetView();drag=null;pointer=null}
 const calendar=key==='1M'||key==='1Y',source=calendar?'1d':key
 const all=m.bars[key]||[],stamp=m.bars[source]?.at(-1)?.t
 if(!all.length||!stamp||Date.now()-stamp>periodMs(source)+30000){
  view=null
  controls.hidden=true;controls.style.visibility='hidden'
  show('high','—');show('low','—');show('hover','')
  c.fillStyle='#aaa';c.font='14px Arial';c.textAlign='center'
  c.fillText(m.pending[source]?'Loading Hyperliquid candles…':'No current candles · Check your connection or retry',W/2,H/2)
  return
 }
 controls.hidden=false;controls.style.visibility='visible'
 const right=W-98
 const base=fitDay?(right-72)/95:spacing
 const dx=Math.max(base,Math.min(75,(right-72)/Math.max(1,all.length-1)))
 const span=Math.floor((right-72)/dx+.00001)+1
 const idx=anchor===null?all.length-1:all.findIndex(r=>r.t>=anchor)
 const stop=clamp(idx,Math.min(all.length,span)-1,all.length-1)
 if(stop===all.length-1)anchor=null
 latest.hidden=anchor===null
 const rows=all.slice(Math.max(0,stop-span+1),stop+1),n=rows.length
 view={all,end:stop,dx,right,span}
 const bars=rows.map(r=>r.values),price=bars.at(-1)[3]
 const low=Math.min(...bars.map(b=>b[2])),high=Math.max(...bars.map(b=>b[1]))
 show('high',fmt(high));show('low',fmt(low))
 const pad=Math.max((high-low)*.115,high*.00004)
 const range=(high-low+2*pad)/scaleY,mid=(low+high)/2+shiftY*range
 const min=mid-range/2,max=mid+range/2,top=34,end=H-32
 c.font='12px Arial'
 const left=right-51-(n-1)*dx
 const x=i=>left+i*dx,y=v=>top+(max-v)/(max-min)*(end-top)
 const snap=v=>(Math.floor(v*d)+.5)/d
 const line=(a,b,u,v,color,dash=[])=>{
  c.strokeStyle=color;c.lineWidth=1/d;c.setLineDash(dash);c.beginPath()
  c.moveTo(snap(a),snap(b));c.lineTo(snap(u),snap(v));c.stroke()
 }
 const text=(s,u,v,col='#999',align='left')=>{
  c.fillStyle=col;c.textAlign=align;c.fillText(s,Math.round(u),Math.round(v))
 }
 const time=(i,full=false)=>{
  const iso=new Date(rows[i].t).toISOString()
  if(key==='1Y')return iso.slice(0,4)
  if(key==='1M')return iso.slice(0,7)
  if(full)return iso.slice(0,16).replace('T',' ')
  return periodMs(key)>=86400000?iso.slice(0,10):periodMs(key)*n>86400000?iso.slice(5,16).replace('T',' '):iso.slice(11,16)
 }
 const last=y(price),j=pointer===null?n-1:Math.max(0,Math.min(n-1,Math.round((pointer-left)/dx)))
 const cross=pointer!==null&&pointer<right&&hoverY>=top&&hoverY<end
 const target=(max-min)/Math.max(3,(end-top)/67)
 const power=10**Math.floor(Math.log10(target))
 const tick=power*[1,2,2.5,5,10].find(t=>t*power>=target)
 for(let i=Math.ceil(min/tick);i*tick<=max;i++){
  if(i*tick<=0)continue
  const pos=y(i*tick)
  line(0,pos,right,pos,'#202020')
  if(Math.abs(last-pos)>21&&(!cross||Math.abs(hoverY-pos)>21))text(fmt(i*tick),right+10,pos+4)
 }
 const stride=Math.ceil(108/dx)
 for(let i=0;i<n;i++){
  if((n-1-i)%stride||x(i)<45)continue
  line(x(i),top,x(i),end,'#1c1c1c')
  if(!cross||Math.abs(x(i)-x(j))>55)text(time(i),x(i),H-11,'#999','center')
 }
 line(right,top,right,end,'#292929');line(0,end,right,end,'#292929')
 const tag=(v,s,bg,fg)=>{
  c.fillStyle=bg;c.fillRect(right+1,Math.round(v)-11,W-right,22)
  text(s,right+10,v+4,fg)
 }
 c.save();c.beginPath();c.rect(0,top,right,end-top);c.clip()
 line(0,last,right,last,'#797979',[2,4])
 if(candles){
  // Use an odd physical width so the wick always bisects the body.
  const half=Math.max(0,Math.floor(Math.min(42,dx)*d*.33)),width=2*half+1
  c.save();c.setTransform(1,0,0,1,0,0)
  bars.forEach(([o,hi,lo,cl],i)=>{
   const center=Math.floor(x(i)*d),a=Math.round(y(hi)*d),b=Math.round(y(lo)*d)
   const start=Math.round(y(Math.max(o,cl))*d),stop=Math.round(y(Math.min(o,cl))*d)
   const rising=cl>o
   c.fillStyle=rising?'#efefef':'#aaa'
   c.fillRect(center,a,1,b-a+1)
   c.fillStyle=rising?'#fafafa':'#929292'
   c.fillRect(center-half,start,width,stop-start+1)
   if(half&&rising&&stop-start>2)c.clearRect(center-half+1,start+1,width-2,stop-start-1)
  })
  c.restore()
 }else{
  c.beginPath();bars.forEach((b,i)=>c.lineTo(x(i),y(b[3])))
  c.setLineDash([]);c.strokeStyle='#eee';c.lineWidth=1.6;c.stroke()
  c.lineTo(x(n-1),end);c.lineTo(x(0),end)
  const g=c.createLinearGradient(0,top,0,end);g.addColorStop(0,'#ffffff25');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fill()
 }
 c.restore()
 if(last>top&&last<end)tag(last,fmt(price),'#eee','#090909')
 if(cross){
  line(x(j),top,x(j),end,'#888',[4,4]);line(0,hoverY,right,hoverY,'#888',[4,4])
  tag(hoverY,fmt(max-(hoverY-top)*(max-min)/(end-top)),'#444','#fff')
  c.fillStyle='#444';c.fillRect(Math.max(0,x(j)-42),end+2,86,26);text(time(j),x(j),H-11,'white','center')
 }
 show('hover',time(j,true)+(rows[j].partial?'*':'')+' UTC  '+bars[j].map((v,i)=>'OHLC'[i]+' '+fmt(v)).join('  '))
}
