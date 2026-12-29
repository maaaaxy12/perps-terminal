function drawingTools(api,host,canvas){
 const ts=api.timeScale(),rail=document.createElement('div'),editor=document.createElement('div')
 rail.className='drawRail';editor.className='drawEditor';editor.hidden=true
 canvas.append(rail,editor);canvas.classList.add('analysis')
 const icons={
  Undo:'M8 4L2 9l6 5M2 9h10q6 0 6 7',Redo:'M12 4l6 5-6 5M18 9H8q-6 0-6 7',
  Hide:'M1 10Q10-3 19 10Q10 23 1 10M7 10a3 3 0 1 0 6 0a3 3 0 1 0-6 0'
 }
 const names={Trend:'Trend line',Retracement:'Fibonacci retracement',Extension:'Fibonacci extension',Long:'Long position',Short:'Short position',Horizontal:'Horizontal line',Vertical:'Vertical line',Hide:'Hide drawings',Magnet:'Snap to candle OHLC'}
 const buttons={},books=new Map(),hitCtx=document.createElement('canvas').getContext('2d')
 let tool='Crosshair',magnet=false,hidden=false,selected=null,drag=null,book,market,series,data=[],axis,refresh=()=>{},height=0,key
 const copy=structuredClone
 const save=()=>{
  try{localStorage.setItem('drawings.v1.'+market,JSON.stringify(book.items))}
  catch{rail.title='Storage unavailable · Changes are session only';rail.classList.add('unsaved')}
 }
 function commit(before){
  book.undo.push(before);if(book.undo.length>50)book.undo.shift()
  book.redo=[];save();sync()
 }
 function history(from,to){
  if(!book||!book[from].length)return
  book[to].push(book.items);book.items=book[from].pop();selected=null;save();sync()
 }
 function remove(){
  if(locked||!selected||selected.locked)return
  const before=copy(book.items)
  book.items.splice(book.items.indexOf(selected),1);selected=null;commit(before)
 }
 function choose(name){
  if(drag)cancel()
  if(name==='Undo'||name==='Redo')return name==='Undo'?history('undo','redo'):history('redo','undo')
  if(name==='Zoom'){
   const r=ts.getVisibleLogicalRange()
   if(r)ts.setVisibleLogicalRange({from:r.from+(r.to-r.from)*.15,to:r.to-(r.to-r.from)*.15})
   return
  }
  if(name==='Clear'){
   if(!book||locked)return
   const before=book.items
   book.items=before.filter(d=>d.locked);selected=null
   if(before.length!==book.items.length)commit(before)
   return
  }
  if(name==='Stay')stay=!stay
  else if(name==='Lock'){locked=!locked;selected=null}
  else if(name==='Magnet')magnet=!magnet
  else if(name==='Hide'){hidden=!hidden;selected=null;tool='Crosshair'}
  else{tool=name;hidden=false;selected=null}
  sync()
 }
 let stay=false,locked=false
 const marks={
  Crosshair:'M22 3v13m0 12v13M3 22h13m12 0h13',
  Trend:'M10 34 34 10M5 36a3 3 0 1 0 6 0a3 3 0 1 0-6 0M33 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  Retracement:'M4 6h35M4 16h31M4 26h35M9 36h30M35 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0M2 36a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  Pattern:'M8 36 13 8 32 10 38 31 19 19 8 36M13 8l6 11 13-9M8 36l24-26',
  Long:'M11 9h29M11 35h29M20 24h20M21 14v7h6M5 9a3 3 0 1 0 6 0a3 3 0 1 0-6 0M5 35a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  Brush:'M3 36c6-3 5-16 13-17 12-2 13 17 1 17H3Zm19-16 6-7c3-3 5 9 9 4l6-7',
  Text:'M11 13V9h22v4M22 9v28m-4 0h8',
  Smile:'M5 22a17 17 0 1 0 34 0a17 17 0 1 0-34 0M17 20v1m10-1v1M17 26q5 7 10 0',
  Ruler:'M3 32 32 3l9 9-29 29zM27 8l6 6m-11-1 3 3m-8 2 6 6m-11-1 3 3m-8 2 6 6',
  Zoom:'M6 20a13 13 0 1 0 26 0a13 13 0 1 0-26 0M19 14v12m-6-6h12m3 3 7 7',
  Magnet:'M10 37V19a12 12 0 0 1 24 0v18h-8V19a4 4 0 0 0-8 0v18zM10 30h8m8 0h8',
  Stay:'M5 32v-8L23 6q2-2 4 0l4 4q2 2 0 4L13 32zM6 24l7 7M24 30h13v10H24zM27 30v-4a4 4 0 0 1 8 0m-5 9v1',
  Lock:'M13 17h18q3 0 3 3v12q0 3-3 3H13q-3 0-3-3V20q0-3 3-3M15 17V12a7 7 0 0 1 14 0M22 24v4',
  Hide:'M5 19q14-22 29 0Q19 41 5 19ZM14 19a5 5 0 1 0 10 0a5 5 0 1 0-10 0M23 42q4-10 8-6t-8 6m8-7q3-8 5-1l4-4',
  Trash:'M8 11h28M12 11l2 26h16l2-26M17 11V9q0-4 4-4h2q4 0 4 4v2'
 }
 const groups={Trend:['Trend','Horizontal','Vertical','Ray'],Retracement:['Retracement','Extension'],Long:['Long','Short'],Brush:['Brush','Rectangle'],Trash:['Eraser','Clear']}
 Object.assign(names,{Pattern:'Five-point pattern',Smile:'Smiley',Zoom:'Zoom in',Stay:'Stay in drawing mode',Lock:'Lock all drawings',Trash:'Remove drawings',Clear:'Clear unlocked drawings'})
 const menu=document.createElement('div')
 menu.className='drawMenu';menu.hidden=true;canvas.append(menu)
 function dismiss(){menu.hidden=true;menu.owner?.setAttribute('aria-expanded','false')}
 function openGroup(b,list){
  const closing=menu.owner===b&&!menu.hidden
  dismiss()
  if(closing)return
  menu.owner=b;b.setAttribute('aria-expanded','true')
  menu.replaceChildren()
  for(const item of list){
   const action=document.createElement('button')
   action.textContent=names[item]||item
   action.onclick=()=>{dismiss();choose(item)}
   menu.append(action)
  }
  menu.hidden=false
  menu.style.top=Math.min(canvas.clientHeight-menu.offsetHeight-4,b.getBoundingClientRect().top-canvas.getBoundingClientRect().top)+'px'
 }
 document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!rail.contains(e.target))dismiss()})
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){dismiss();e.stopImmediatePropagation()}},true)
 for(const [name,path] of Object.entries(marks)){
  if(['Ruler','Magnet','Trash'].includes(name))rail.append(document.createElement('hr'))
  const b=buttons[name]=document.createElement('button')
  b.title=names[name]||name;b.setAttribute('aria-label',b.title)
  const dots=name==='Pattern'?[[8,36],[13,8],[32,10],[38,31],[19,19]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3"/>').join(''):''
  b.innerHTML='<svg viewBox="0 0 44 44"><path d="'+path+'"/>'+dots+'</svg>'
  if(groups[name])b.setAttribute('aria-expanded','false')
  b.onclick=()=>{if(groups[name])openGroup(b,groups[name]);else{dismiss();choose(name)}}
  rail.append(b)
 }
 for(const name of ['Undo','Redo']){
  const b=buttons[name]=document.createElement('button')
  b.title=name;b.className='drawHistory';b.setAttribute('aria-label',name)
  b.innerHTML='<svg viewBox="0 0 20 20"><path d="'+icons[name]+'"/></svg>'
  b.onclick=()=>choose(name)
  $('expand').before(b)
 }
 editor.innerHTML='<span></span><input aria-label="Drawing colour" type=color><select aria-label="Stroke width"><option value="1">1 px</option><option value="2">2 px</option><option value="3">3 px</option><option value="5">5 px</option></select><select aria-label="Stroke style"><option>Solid</option><option>Dashed</option><option>Dotted</option></select><button>Edit text</button><button>Lock</button><button>Delete</button><button aria-label="Close editor">×</button>'
 const [caption,color,weight,dash,edit,lock,del,close]=editor.children
 function change(fn){
  if(!selected)return
  const before=copy(book.items);fn(selected);commit(before)
 }
 color.onchange=()=>change(d=>d.color=color.value)
 weight.onchange=()=>change(d=>d.width=+weight.value)
 dash.onchange=()=>change(d=>d.dash=dash.value)
 lock.onclick=()=>change(d=>d.locked=!d.locked)
 del.onclick=remove;close.onclick=()=>choose('Crosshair')
 edit.onclick=()=>{const text=prompt('Annotation',selected.text)?.trim();if(text)change(d=>d.text=text.slice(0,120))}
 function sync(){
  for(const [name,b] of Object.entries(buttons))b.setAttribute('aria-pressed',String(name===tool||groups[name]?.includes(tool)||name==='Lock'&&locked||name==='Stay'&&stay||name==='Magnet'&&magnet||name==='Hide'&&hidden))
  buttons.Undo.disabled=!book?.undo.length;buttons.Redo.disabled=!book?.redo.length
  editor.hidden=!selected
  if(selected){
   caption.textContent=selected.type;color.value=selected.color;weight.value=selected.width;dash.value=selected.dash
   edit.hidden=selected.type!=='Text';lock.textContent=selected.locked?'Unlock':'Lock'
   for(const el of [color,weight,dash,edit,del])el.disabled=!!selected.locked
  }
  refresh()
 }
 // Lightweight Charts 5.0 rounds logical inputs. Interpolate for freehand strokes
 // and anchors that fall inside a larger candle after an interval change.
 function projection(){
  const origin=ts.logicalToCoordinate(0),spacing=ts.options().barSpacing
  return point=>({x:origin+axis.index(point.t)*spacing,y:series.priceToCoordinate(point.p)})
 }
 const renderer={draw(target){
  target.useMediaCoordinateSpace(({context,mediaSize})=>{
   height=mediaSize.height
   if(hidden||!data.length||!book.items.length)return
   const project=projection()
   for(const d of book.items)paintDrawing(context,d,project,mediaSize.width,height,d===selected)
  })
 }}
 const views=[{zOrder:()=>'top',renderer:()=>renderer}]
 const layer={attached(params){refresh=params.requestUpdate},paneViews:()=>views}
 function update(next,rows,interval){
  if(series!==next||key!==interval||market!==m.name){
   cancel();selected=null;tool='Crosshair';market=m.name;key=interval
   if(!books.has(market)){
    let items=[]
    try{
     const saved=JSON.parse(localStorage.getItem('drawings.v1.'+market))
     if(Array.isArray(saved))items=saved.filter(d=>d&&(marks[d.type]||Object.values(groups).flat().includes(d.type))&&Array.isArray(d.points)&&d.points.length&&d.points.every(p=>Number.isFinite(p?.p)&&Number.isFinite(p.t)))
    }catch{}
    books.set(market,{items,undo:[],redo:[]})
   }
   book=books.get(market)
   if(series!==next){series=next;series.attachPrimitive(layer)}
   sync()
  }
  data=rows;axis=timeAxis(rows,+$('interval').value*60000)
 }
 function point(pos,snap){
  let i=(pos.x-ts.logicalToCoordinate(0))/ts.options().barSpacing,p=series.coordinateToPrice(pos.y)
  const bar=data[Math.round(i)]
  if(snap&&magnet&&bar){
   i=Math.round(i);p=bar.values.reduce((a,b)=>Math.abs(a-p)<Math.abs(b-p)?a:b)
  }
  return {t:axis.at(i),p}
 }
 function cancel(){
  if(!drag)return
  book.items=drag.before;drag=selected=null;sync()
 }
 const position=e=>{const r=host.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
 function stop(e){e.preventDefault();e.stopImmediatePropagation()}
 const risk=d=>['Long','Short'].includes(d.type)
 function constrain(d,handle){
  const [a,b,c]=d.points,sign=d.type==='Long'?1:-1
  const gap=Math.abs(series.coordinateToPrice(0)-series.coordinateToPrice(3))
  b.p=a.p+sign*Math.max(gap,sign*(b.p-a.p))
  c.p=a.p-sign*Math.max(gap,sign*(a.p-c.p))
  if(handle===2)b.t=c.t
  else c.t=b.t
 }
 host.addEventListener('pointerdown',e=>{
  const pos=position(e)
  if(e.button!==0||hidden||!data.length||!$('unavailable').hidden||pos.x>=ts.width()||pos.y>=height||drag)return
  let handle=-1,d,creating=tool!=='Crosshair'&&tool!=='Eraser'
  if(!creating){
   const project=projection()
   for(let i=book.items.length-1;i>=0;i--){
    const item=book.items[i]
    handle=paintDrawing(hitCtx,item,project,ts.width(),height,item===selected,pos)
    if(handle!==-2){d=item;break}
   }
   if(locked)return
   selected=d;sync()
   if(!d)return
   stop(e)
   if(tool==='Eraser'){remove();return}
   if(d.locked)return
  }else stop(e)
  const before=copy(book.items),a=point(pos,creating)
  if(creating){
   d={type:tool,color:'#d6d6d6',width:tool==='Brush'?2:1,dash:'Solid',points:[a]}
   if(tool==='Text'){
    d.text=prompt('Annotation')?.trim().slice(0,120)
    if(!d.text)return
   }
   const single=['Horizontal','Vertical','Text','Smile'].includes(tool)
   if(!single&&tool!=='Brush')d.points.push({...a})
   if(tool==='Pattern')d.points.push({...a},{...a},{...a})
   if(risk(d)||tool==='Extension')d.points.push({...a})
   book.items.push(d)
   if(single){selected=stay||locked?null:d;if(!stay)tool='Crosshair';commit(before);return}
   handle=1
  }
  selected=d;editor.hidden=true
  drag={id:e.pointerId,before,creating,handle,start:point(pos,false),pos,original:copy(d.points)}
  host.setPointerCapture(e.pointerId)
  refresh()
 },true)
 host.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return
  stop(e)
  const pos=position(e),d=selected,{original,start,handle,creating}=drag
  const pt=point(pos,handle>=0)
  if(handle===-1){
   d.points=original.map(p=>({t:p.t+pt.t-start.t,p:p.p+pt.p-start.p}))
  }else if(creating&&d.type==='Pattern'){
   const a=original[0]
   d.points=[[0,0],[.2,1],[.5,.38],[.78,.94],[1,.12]].map(([u,v])=>({t:a.t+u*(pt.t-a.t),p:a.p+v*(pt.p-a.p)}))
  }else if(d.type==='Brush'){
   if(creating){
    const last=projection()(d.points.at(-1))
    if(Math.hypot(last.x-pos.x,last.y-pos.y)>2)d.points.push(pt)
   }else{
    const anchor=original[handle?0:original.length-1],end=original[handle]
    d.points=original.map((p,i)=>{
     const ratio=handle?i/(original.length-1):1-i/(original.length-1)
     const scale=(k)=>end[k]===anchor[k]?p[k]+ratio*(pt[k]-end[k]):anchor[k]+(p[k]-anchor[k])*(pt[k]-anchor[k])/(end[k]-anchor[k])
     return {t:scale('t'),p:scale('p')}
    })
   }
  }else{
   d.points[handle]=pt
   const a=d.points[0]
   if(creating&&d.type==='Extension')d.points[2]={t:pt.t+(pt.t-a.t)*.4,p:(a.p+pt.p)/2}
   if(risk(d)){
    if(creating){
     pt.p=a.p+(d.type==='Long'?1:-1)*Math.abs(pt.p-a.p)
     d.points[2]={t:pt.t,p:a.p-(pt.p-a.p)/2}
    }
    constrain(d,handle)
   }
  }
  refresh()
 },true)
 host.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return
  stop(e)
  const {before,creating,pos}=drag
  const end=position(e)
  if(creating&&(selected.points.length<2||selected.type!=='Brush'&&Math.hypot(end.x-pos.x,end.y-pos.y)<3))return cancel()
  drag=null
  if((stay||locked)&&creating)selected=null
  if(!stay||!creating)tool='Crosshair'
  if(JSON.stringify(before)!==JSON.stringify(book.items))commit(before)
  else sync()
 },true)
 host.addEventListener('lostpointercapture',cancel)
 host.addEventListener('pointercancel',cancel)
 document.addEventListener('keydown',e=>{
  if(!book||!data.length||!canvas.isConnected||!canvas.offsetWidth||document.querySelector('dialog[open]')||e.target.matches('input,select,textarea'))return
  if(e.key==='Escape'&&(drag||selected||tool!=='Crosshair'))choose('Crosshair')
  else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z')choose(e.shiftKey?'Redo':'Undo')
  else if(!drag&&selected&&['Backspace','Delete'].includes(e.key))remove()
  else return
  stop(e)
 },true)
 update.pause=()=>{
  if(!data.length)return
  cancel();selected=null;data=[];sync()
 }
 sync()
 return update
}
