// Interpolate between real bar timestamps, including unequal calendar periods.
function timeAxis(rows,width){
 const last=rows.length-1
 function at(i){
  if(i<=0)return rows[0].t+i*width
  if(i>=last)return rows[last].t+(i-last)*width
  const n=Math.floor(i)
  return rows[n].t+(i-n)*(rows[n+1].t-rows[n].t)
 }
 function index(t){
  if(t<=rows[0].t)return (t-rows[0].t)/width
  if(t>=rows[last].t)return last+(t-rows[last].t)/width
  let lo=0,hi=last
  while(hi-lo>1){
   const mid=(lo+hi)>>1
   if(rows[mid].t<=t)lo=mid
   else hi=mid
  }
  return lo+(t-rows[lo].t)/(rows[hi].t-rows[lo].t)
 }
 return {at,index}
}
if(typeof module!=='undefined')module.exports=timeAxis

// Render and hit-test the same paths in CSS pixels on the price pane.
function paintDrawing(ctx,d,project,w,h,selected,hit){
 const points=d.points.map(project),[a,b,c]=points
 const x=a.x,y=a.y,X=b?.x,Y=b?.y
 const path=new Path2D(),labels=[]
 const line=(x,y,X,Y)=>{path.moveTo(x,y);path.lineTo(X,Y)}
 const label=(text,x,y)=>labels.push({text,x,y})
 const price=n=>Number(n.toPrecision(7)).toString()
 ctx.save()
 ctx.lineWidth=d.width;ctx.strokeStyle=ctx.fillStyle=d.color
 ctx.font=(d.type==='Text'?11+d.width*2:12)+'px Arial';ctx.lineJoin='round'
 function fill(x,y,w,h,opacity){
  ctx.globalAlpha=opacity;ctx.fillRect(x,y,w,h);ctx.globalAlpha=1
 }
 switch(d.type){
 case 'Horizontal':
  line(0,y,w,y);label(price(d.points[0].p),w-94,y-5);break
 case 'Vertical':
  line(x,0,x,h);label(new Date(d.points[0].t).toISOString().slice(0,16).replace('T',' '),x+5,18);break
 case 'Text':label(d.text,x,y);break
 case 'Smile':
  path.arc(x,y,15,0,2*Math.PI)
  line(x-5,y-3,x-5,y-1);line(x+5,y-3,x+5,y-1)
  path.moveTo(x-6,y+3);path.quadraticCurveTo(x,y+11,x+6,y+3)
  break
 case 'Pattern':
  points.forEach((p,i)=>label('XABCD'[i],p.x-4,p.y-9))
  line(x,y,points[2].x,points[2].y);line(X,Y,points[3].x,points[3].y)
  // Fall through to connect each vertex.
 case 'Brush':
  path.moveTo(x,y)
  for(const p of points)path.lineTo(p.x,p.y)
  break
 case 'Rectangle':
  path.rect(x,y,X-x,Y-y);fill(x,y,X-x,Y-y,.08);break
 case 'Ray':{
  const factor=1+(w+h)/Math.max(.01,Math.hypot(X-x,Y-y))
  line(x,y,x+(X-x)*factor,y+(Y-y)*factor);break
 }
 case 'Retracement':case 'Extension':{
  const extension=d.type==='Extension'
  const levels=extension?[0,.618,1,1.272,1.618,2,2.618]:[0,.236,.382,.5,.618,.786,1]
  line(x,y,X,Y)
  if(c)line(X,Y,c.x,c.y)
  const base=extension?(c||b):b,sign=extension?1:-1
  const p=d.points[2]?.p??d.points[1].p
  for(const level of levels){
   const yy=base.y+sign*(Y-y)*level
   const val=p+sign*(d.points[1].p-d.points[0].p)*level
   const left=Math.min(x,X,base.x),right=Math.max(x,X,base.x)
   line(left,yy,right,yy);label(level+'   '+price(val),Math.min(w-125,right+5),yy+4)
  }
  // Separate dense level labels and connect each to its own price line.
  labels.sort((a,b)=>a.y-b.y)
  const anchor=labels[Math.floor(labels.length/2)].y
  labels.forEach((l,i)=>{
   const offset=i-Math.floor(labels.length/2)
   const next=offset<0?Math.min(l.y,anchor+offset*16):Math.max(l.y,anchor+offset*16)
   line(l.x-5,l.y-4,l.x+6,next-4);l.y=next;l.x+=9
  })
  break
 }
 case 'Long':case 'Short':{
  const [entry,target,stop]=d.points.map(p=>p.p)
  const risk=Math.abs(entry-stop),reward=Math.abs(target-entry)
  path.rect(x,Y,X-x,c.y-Y);line(x,y,X,y)
  fill(x,y,X-x,Y-y,.16);fill(x,y,X-x,c.y-y,.055)
  label('Target  '+price(target),x+5,Y+(Y<y?-5:14))
  label(d.type+'  '+price(entry)+'   ·   R/R '+(risk?(reward/risk).toFixed(2):'—'),x+5,y-5)
  label('Stop  '+price(stop),x+5,c.y+(c.y<y?-5:14));break
 }
 case 'Ruler':{
  const change=d.points[1].p-d.points[0].p
  line(x,y,X,Y);line(x,y,X,y);line(X,y,X,Y)
  label(price(change)+'  ('+(100*change/d.points[0].p).toFixed(2)+'%)',Math.min(x,X),Math.min(y,Y)-6);break
 }
 default:line(x,y,X,Y)
 }
 let found=-2
 if(hit){
  ctx.lineWidth=12
  if(ctx.isPointInStroke(path,hit.x,hit.y))found=-1
 }else{
  ctx.setLineDash(d.dash==='Solid'?[]:d.dash==='Dashed'?[7,5]:[2,4])
  ctx.stroke(path)
 }
 for(const l of labels){
  const width=ctx.measureText(l.text).width
  if(hit){
   if(hit.x>=l.x&&hit.x<=l.x+width&&Math.abs(hit.y-l.y+4)<10)found=-1
  }else{
   ctx.fillStyle='#101010df';ctx.fillRect(l.x-2,l.y-12,width+4,15)
   ctx.fillStyle=d.color;ctx.fillText(l.text,l.x,l.y)
  }
 }
 if(selected){
  ctx.setLineDash([]);ctx.lineWidth=1.5;ctx.fillStyle='#101010'
  points.forEach((p,i)=>{
   if(d.type==='Brush'&&i&&i!==points.length-1)return
   if(hit){
    if(Math.hypot(p.x-hit.x,p.y-hit.y)<9)found=i
   }else{
    ctx.beginPath();ctx.arc(p.x,p.y,4,0,2*Math.PI);ctx.fill();ctx.stroke()
   }
  })
 }
 ctx.restore()
 return found
}
