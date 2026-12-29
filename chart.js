let candles=true,pointer=null
function chart(){
 const canvas=$('plot'),c=canvas.getContext('2d'),dpr=devicePixelRatio
 const W=canvas.clientWidth,H=canvas.clientHeight,w=W-115,h=H-85
 canvas.width=W*dpr;canvas.height=H*dpr;c.scale(dpr,dpr)
 const key=$('interval').value+'m',rows=(m.bars[key]||[]).slice(-90)
 const count=rows.length
 if(count<2||Date.now()-rows.at(-1).t>parseInt(key)*60000+30000){
  show('high','—');show('low','—');show('hover','')
  c.fillStyle='#aaa';c.font='14px Arial';c.textAlign='center'
  c.fillText(m.pending[key]?'Loading Hyperliquid candles…':'No current candles · Check your connection or retry',W/2,H/2)
  return
 }
 const dx=w/(count-1),bars=rows.map(r=>r.values)
 const low=Math.min(...bars.map(b=>b[2])),high=Math.max(...bars.map(b=>b[1])),y=v=>40+h*(high-v)/(high-low||1),x=i=>22+dx*i
 show('high',fmt(high));show('low',fmt(low))
 const line=(a,b,u,v,color,dash=[])=>{
  c.strokeStyle=color;c.setLineDash(dash);c.beginPath();c.moveTo(a,b);c.lineTo(u,v);c.stroke()
 }
 const text=(s,x,y,col='#999')=>{c.fillStyle=col;c.font='12px Arial';c.fillText(s,x,y)}
 const time=i=>new Date(rows[i].t).toISOString().slice(11,16)
 const price=bars.at(-1)[3],last=y(price)
 for(let i=0;i<=6;i++){
  const v=40+h*i/6,idx=Math.round(i*(count-1)/6),u=x(idx)
  line(0,v,W-78,v,'#242424',[3,4]);line(u,25,u,H-30,'#181818')
  if(Math.abs(last-v)>21)text(fmt(high-(high-low)*i/6),W-70,v+4)
  text(time(idx),u-14,H-10)
 }
 c.fillStyle='#151515';c.font='bold 72px Arial';c.fillText(m.name+' / USD',Math.max(20,(w-c.measureText(m.name+' / USD').width)/2),H*.5)
 if(candles){
  bars.forEach(([o,hi,lo,cl],i)=>{
   const col=cl>=o?'#f5f5f5':'#777'
   line(x(i),y(hi),x(i),y(lo),col)
   c.fillStyle=col;c.fillRect(x(i)-dx*.34,Math.min(y(o),y(cl)),dx*.68,Math.max(1,Math.abs(y(o)-y(cl))))
  })
 }else{
  c.beginPath();bars.forEach((b,i)=>c.lineTo(x(i),y(b[3])))
  c.strokeStyle='#eee';c.lineWidth=1.65;c.stroke();c.lineWidth=1
  c.lineTo(x(count-1),H-30);c.lineTo(x(0),H-30)
  const g=c.createLinearGradient(0,30,0,H-30);g.addColorStop(0,'#ffffff25');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fill()
 }
 line(0,last,W-78,last,'#999',[3,4])
 c.fillStyle='#eee';c.beginPath();c.arc(x(count-1),last,3.6,0,Math.PI*2);c.fill()
 c.fillRect(W-77,last-10,75,20);text(fmt(price),W-70,last+4,'#090909')
 const j=pointer===null?count-1:Math.max(0,Math.min(count-1,Math.round((pointer-22)/dx)))
 if(pointer!==null)line(x(j),24,x(j),H-30,'#888',[3,3])
 show('hover',time(j)+'   '+bars[j].map((v,i)=>'OHLC'[i]+' '+fmt(v)).join('   '))
}
