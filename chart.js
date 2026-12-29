let candles=true,pointer=null,hoverY=null,zoom=1
const plot=document.getElementById('plot')
const controls=document.createElement('div')
controls.style.cssText='position:absolute;bottom:38px;left:18px;display:flex;gap:3px;background:#101010;border:1px solid #303030;border-radius:5px'
for(const [label,title,factor] of [['−','Zoom out',0.8],['+','Zoom in',1.25],['↺','Reset chart zoom',0]]){
 const b=document.createElement('button')
 b.textContent=label;b.title=title;b.setAttribute('aria-label',title)
 b.style.cssText='width:29px;height:26px;padding:0;font-size:16px'
 b.onclick=()=>{zoom=factor?Math.max(.5,Math.min(3,zoom*factor)):1;chart()}
 controls.append(b)
}
plot.after(controls)
plot.addEventListener('mousemove',e=>{hoverY=e.offsetY})
plot.addEventListener('mouseleave',()=>{hoverY=null})
function chart(){
 const c=plot.getContext('2d'),d=devicePixelRatio||1
 const W=plot.clientWidth,H=plot.clientHeight
 if(!W||!H)return
 if(plot.width!==Math.round(W*d)||plot.height!==Math.round(H*d)){
  plot.width=Math.round(W*d);plot.height=Math.round(H*d)
 }
 c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,W,H)
 const key=$('interval').value+'m'
 const rows=(m.bars[key]||[]).slice(-Math.max(18,Math.round((W-150)/(11*zoom))))
 const n=rows.length
 if(n<2||Date.now()-rows.at(-1).t>parseInt(key)*60000+30000){
  controls.hidden=true;controls.style.visibility='hidden'
  show('high','—');show('low','—');show('hover','')
  c.fillStyle='#aaa';c.font='14px Arial';c.textAlign='center'
  c.fillText(m.pending[key]?'Loading Hyperliquid candles…':'No current candles · Check your connection or retry',W/2,H/2)
  return
 }
 controls.hidden=false;controls.style.visibility='visible'
 const bars=rows.map(r=>r.values),price=bars.at(-1)[3]
 const low=Math.min(...bars.map(b=>b[2])),high=Math.max(...bars.map(b=>b[1]))
 show('high',fmt(high));show('low',fmt(low))
 const pad=Math.max((high-low)*.115,high*.00004)
 const min=low-pad,max=high+pad,top=34,end=H-32
 c.font='12px Arial'
 const right=W-Math.max(90,Math.ceil(c.measureText(fmt(high)).width)+25)
 const dx=Math.min(36,(right-72)/(n-1)),left=right-51-(n-1)*dx
 const x=i=>left+i*dx,y=v=>top+(max-v)/(max-min)*(end-top)
 const snap=v=>(Math.floor(v*d)+.5)/d
 const line=(a,b,u,v,color,dash=[])=>{
  c.strokeStyle=color;c.lineWidth=1/d;c.setLineDash(dash);c.beginPath()
  c.moveTo(snap(a),snap(b));c.lineTo(snap(u),snap(v));c.stroke()
 }
 const text=(s,u,v,col='#999',align='left')=>{
  c.fillStyle=col;c.textAlign=align;c.fillText(s,Math.round(u),Math.round(v))
 }
 const time=i=>new Date(rows[i].t).toISOString().slice(11,16)
 const last=y(price),j=pointer===null?n-1:Math.max(0,Math.min(n-1,Math.round((pointer-left)/dx)))
 const cross=pointer!==null&&pointer<right&&hoverY>=top&&hoverY<end
 const target=(max-min)/Math.max(3,(end-top)/67)
 const power=10**Math.floor(Math.log10(target))
 const tick=power*[1,2,2.5,5,10].find(t=>t*power>=target)
 for(let i=Math.ceil(min/tick);i*tick<=max;i++){
  const pos=y(i*tick)
  line(0,pos,right,pos,'#202020')
  if(Math.abs(last-pos)>21&&(!cross||Math.abs(hoverY-pos)>21))text(fmt(i*tick),right+10,pos+4)
 }
 const stride=[1,2,3,5,10,15,20,30,60].find(k=>k*dx>=85)
 for(let i=0;i<n;i++){
  if(rows[i].t/(60000*parseInt(key))%stride)continue
  line(x(i),top,x(i),end,'#1c1c1c')
  if(!cross||Math.abs(x(i)-x(j))>55)text(time(i),x(i),H-11,'#999','center')
 }
 line(right,top,right,end,'#292929');line(0,end,right,end,'#292929')
 const tag=(v,s,bg,fg)=>{
  c.fillStyle=bg;c.fillRect(right+1,Math.round(v)-11,W-right,22)
  text(s,right+10,v+4,fg)
 }
 line(0,last,right,last,'#797979',[2,4])
 if(candles){
  // Use an odd physical width so the wick always bisects the body.
  const half=Math.max(1,Math.floor(dx*d*.33)),width=2*half+1
  c.save();c.setTransform(1,0,0,1,0,0)
  bars.forEach(([o,hi,lo,cl],i)=>{
   const center=Math.floor(x(i)*d),a=Math.round(y(hi)*d),b=Math.round(y(lo)*d)
   const start=Math.round(y(Math.max(o,cl))*d),stop=Math.round(y(Math.min(o,cl))*d)
   const rising=cl>o
   c.fillStyle=rising?'#efefef':'#aaa'
   c.fillRect(center,a,1,b-a+1)
   c.fillStyle=rising?'#fafafa':'#929292'
   c.fillRect(center-half,start,width,stop-start+1)
   if(rising&&stop-start>2)c.clearRect(center-half+1,start+1,width-2,stop-start-1)
  })
  c.restore()
 }else{
  c.beginPath();bars.forEach((b,i)=>c.lineTo(x(i),y(b[3])))
  c.setLineDash([]);c.strokeStyle='#eee';c.lineWidth=1.6;c.stroke()
  c.lineTo(x(n-1),end);c.lineTo(x(0),end)
  const g=c.createLinearGradient(0,top,0,end);g.addColorStop(0,'#ffffff25');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fill()
 }
 tag(last,fmt(price),'#eee','#090909')
 if(cross){
  line(x(j),top,x(j),end,'#888',[4,4]);line(0,hoverY,right,hoverY,'#888',[4,4])
  tag(hoverY,fmt(max-(hoverY-top)*(max-min)/(end-top)),'#444','#fff')
  c.fillStyle='#444';c.fillRect(x(j)-21,end+2,44,26);text(time(j),x(j),H-11,'white','center')
 }
 show('hover',time(j)+' UTC  '+bars[j].map((v,i)=>'OHLC'[i]+' '+fmt(v)).join('  '))
}
