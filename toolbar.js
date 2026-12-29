function drawingTools(api,host,canvas){
 const ts=api.timeScale(),rail=document.createElement('div'),editor=document.createElement('div')
 rail.className='drawRail';editor.className='drawEditor';editor.hidden=true
 canvas.append(rail,editor);canvas.classList.add('analysis')
 const icons={
  Crosshair:'M10 1v6m0 6v6M1 10h6m6 0h6M7 10a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  Trend:'M4 16L16 4M2 15h3v3H2zM15 2h3v3h-3z',
  Horizontal:'M1 10h7m4 0h7M8 8h4v4H8z',Vertical:'M10 1v7m0 4v7M8 8h4v4H8z',
  Ray:'M3 17L18 2M2 15h3v3H2zM12 2h6v6',
  Retracement:'M2 3h16M2 8h12M2 12h9M2 17h6M2 17L18 3',
  Extension:'M2 16l5-8 4 5 7-11M11 2h7M11 6h7M11 10h7',
  Brush:'M2 16Q7 1 10 4T7 15Q4 20 13 12T17 16',
  Rectangle:'M2 4h16v12H2z',Text:'M4 6V3h12v3M10 3v14M7 17h6',
  Long:'M2 17h16M2 12h16M10 10V2M6 6l4-4 4 4',
  Short:'M2 3h16M2 8h16M10 10v8M6 14l4 4 4-4',
  Ruler:'M1 14L14 1l5 5L6 19zM5 10l3 3M9 6l2 2M13 2l3 3',
  Magnet:'M3 3h4v9a3 3 0 0 0 6 0V3h4v9a7 7 0 0 1-14 0M3 7h4m6 0h4',
  Eraser:'M2 12L12 2l6 6L8 18H7zM6 8l6 6M8 18h10',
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
  if(!book[from].length)return
  book[to].push(book.items);book.items=book[from].pop();selected=null;save();sync()
 }
 function remove(){
  if(!selected||selected.locked)return
  const before=copy(book.items)
  book.items.splice(book.items.indexOf(selected),1);selected=null;commit(before)
 }
 function choose(name){
  if(drag)cancel()
  if(name==='Undo'||name==='Redo')return name==='Undo'?history('undo','redo'):history('redo','undo')
  if(name==='Magnet')magnet=!magnet
  else if(name==='Hide'){hidden=!hidden;selected=null;tool='Crosshair'}
  else{tool=name;hidden=false;selected=null}
  sync()
 }
 for(const [name,path] of Object.entries(icons)){
  const b=buttons[name]=document.createElement('button')
  b.title=names[name]||name;b.setAttribute('aria-label',b.title)
  b.innerHTML='<svg viewBox="0 0 20 20"><path d="'+path+'"/></svg>'
  b.onclick=()=>choose(name);rail.append(b)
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
  for(const [name,b] of Object.entries(buttons))b.setAttribute('aria-pressed',String(name===tool||name==='Magnet'&&magnet||name==='Hide'&&hidden))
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
     if(Array.isArray(saved))items=saved.filter(d=>d&&icons[d.type]&&Array.isArray(d.points)&&d.points.length&&d.points.every(p=>Number.isFinite(p?.p)&&Number.isFinite(p.t)))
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
   const single=['Horizontal','Vertical','Text'].includes(tool)
   if(!single&&tool!=='Brush')d.points.push({...a})
   if(risk(d)||tool==='Extension')d.points.push({...a})
   book.items.push(d)
   if(single){selected=d;tool='Crosshair';commit(before);return}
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
  drag=null;tool='Crosshair'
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
 return update
}
