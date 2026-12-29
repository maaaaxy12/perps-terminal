// The exchange feed and paper account are independent of the optional renderer.
;(()=>{
 const interval=$('interval'),canvas=plot.parentElement
 const markInterval=()=>{
  for(const b of $('quick').children){
   const active=b.dataset.minutes===interval.value
   b.classList.toggle('selected',active)
   b.setAttribute('aria-pressed',String(active))
  }
 }
 $('quick').onclick=e=>{
  if(!e.target.dataset.minutes)return
  interval.value=e.target.dataset.minutes
  interval.dispatchEvent(new Event('change'))
 }
 interval.addEventListener('change',markInterval)
 markInterval()
 $('expand').onclick=()=>{
  const large=$('screen').classList.toggle('large')
  $('expand').setAttribute('aria-pressed',String(large))
  $('expand').title=large?'Exit expanded view':'Expand chart'
  $('expand').setAttribute('aria-label',$('expand').title)
 }
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('screen').classList.contains('large'))$('expand').click()
 })
 if(window.frameElement?.hasAttribute('data-fallback-test'))return
 const script=document.createElement('script')
 script.src='https://cdn.jsdelivr.net/npm/lightweight-charts@5.0.8/dist/lightweight-charts.standalone.production.js'
 script.crossOrigin='anonymous'
 script.referrerPolicy='no-referrer'
 script.onload=()=>mount(window.LightweightCharts)
 document.head.append(script)

 function mount(L){
  if(!L?.createChart)return
  const host=document.createElement('div')
  host.id='interactive';host.tabIndex=0;host.setAttribute('aria-label','Interactive exchange chart')
  const nav=document.createElement('div'),empty=document.createElement('div')
  nav.id='navigation';empty.id='unavailable';empty.hidden=true
  canvas.append(host,nav,empty)
  let api
  function fallback(){
   window.drawMarket=null
   canvas.classList.remove('enhanced','analysis')
   canvas.style.minHeight=''
   for(const el of canvas.querySelectorAll('.drawRail,.drawEditor,.studyMenu,.drawMenu'))el.remove()
   $('studies')?.remove()
   document.querySelectorAll('.drawHistory').forEach(b=>b.remove())
   host.remove();nav.remove();empty.remove()
   show('engine','Standard chart')
   api?.remove()
   chart()
  }
  try{
   api=L.createChart(host,{
    autoSize:true,
    layout:{background:{type:'solid',color:'#000000'},textColor:'#aaa',fontSize:11,fontFamily:'Arial',attributionLogo:true},
    grid:{vertLines:{color:'#191919'},horzLines:{color:'#1c1c1c'}},
    rightPriceScale:{borderColor:'#282828',scaleMargins:{top:.16,bottom:.13},minimumWidth:82},
    timeScale:{timeVisible:true,secondsVisible:false,borderColor:'#282828',rightOffset:7,barSpacing:8,minBarSpacing:2,fixLeftEdge:true},
    crosshair:{mode:L.CrosshairMode.Normal,vertLine:{color:'#888',labelBackgroundColor:'#333'},horzLine:{color:'#888',labelBackgroundColor:'#333'}},
    handleScroll:{mouseWheel:true,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:true},
    handleScale:{mouseWheel:true,pinch:true,axisPressedMouseMove:true,axisDoubleClickReset:true},
    kineticScroll:{mouse:false,touch:true},
    localization:{locale:'en-US',priceFormatter:v=>v>0?fmt(v):String(+v.toPrecision(6))}
   })
   const ts=api.timeScale()
   let series,signature='',data=[],original=null,byTime=new Map(),hoverTime=null,day=false
   function status(){
    const bar=byTime.get(hoverTime)??data.at(-1)
    if(!bar)return
    const [o,h,l,c]=bar.values
    show('hover',m.name+'  ·  '+new Date(bar.t).toISOString().slice(0,16).replace('T',' ')+(bar.partial?'*':'')+' UTC     O '+fmt(o)+'    H '+fmt(h)+'    L '+fmt(l)+'    C '+fmt(c))
   }
   function rangeChanged(range){
    if(!range||!data.length)return
    const shown=data.slice(Math.max(0,Math.ceil(range.from)),Math.floor(range.to)+1)
    if(!shown.length)return
    show('high',fmt(Math.max(...shown.map(r=>r.values[1]))))
    show('low',fmt(Math.min(...shown.map(r=>r.values[2]))))
   }
   ts.subscribeVisibleLogicalRangeChange(rangeChanged)
   api.subscribeCrosshairMove(e=>{hoverTime=e.time;status()})
   const fit=()=>api.priceScale('right').applyOptions({autoScale:true})
   // Freeze the price transform on the first drag, not on a hover or click.
   let press=null
   host.addEventListener('pointerdown',e=>{
    press=e.button===0&&e.offsetX<ts.width()?{x:e.clientX,y:e.clientY}:null
   },true)
   host.addEventListener('pointermove',e=>{
    if(!press||!(e.buttons&1))return
    if(Math.abs(e.clientX-press.x)+Math.abs(e.clientY-press.y)<2)return
    press=null
    api.priceScale('right').applyOptions({autoScale:false})
   },true)
   host.addEventListener('pointerup',()=>{press=null})
   host.addEventListener('pointercancel',()=>{press=null})
   function reset(){
    fit();ts.applyOptions({barSpacing:8,rightOffset:7});ts.resetTimeScale()
    if(data.length<65)ts.fitContent()
   }
   function zoom(factor){
    const range=ts.getVisibleLogicalRange()
    if(!range)return
    const width=clamp((range.to-range.from)*factor,6,Math.max(10,data.length+8))
    ts.setVisibleLogicalRange({from:range.to-width,to:range.to})
   }
   function tool(label,title,fn){
    const b=document.createElement('button')
    b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;nav.append(b)
   }
   tool('−','Zoom out',()=>zoom(1.25))
   tool('+','Zoom in',()=>zoom(.8))
   tool('24h','Last 24 hours',()=>{
    day=true;interval.value='15';interval.dispatchEvent(new Event('change'))
   })
   tool('Fit','Fit visible prices',fit)
   tool('Latest →','Return to latest candle',()=>{fit();ts.scrollToRealTime()})
   tool('↺','Reset chart zoom',reset)
   host.addEventListener('dblclick',reset)
   host.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight')ts.scrollToPosition(ts.scrollPosition()+(e.key==='ArrowLeft'?-5:5),false)
    else if(e.key==='Home')ts.scrollToPosition(1-data.length+ts.width()/ts.options().barSpacing,false)
    else if(e.key==='End')ts.scrollToRealTime()
    else if(e.key==='+'||e.key==='=')zoom(.8)
    else if(e.key==='-')zoom(1.25)
    else if(e.key==='0')reset()
    else return
    e.preventDefault()
   })
   function point(r){
    const time=r.t/1000,[open,high,low,close]=r.values
    return candles?{time,open,high,low,close}:{time,value:close}
   }
   const updateTools=drawingTools(api,host,canvas)
   const updateStudies=studyPanel(api,L,canvas)
   function analysis(latest){
    updateTools(series,data,interval.value)
    updateStudies(data,latest)
   }
   function draw(prior){
    const key=intervals[+interval.value],source=['1Y','1M'].includes(key)?'1d':key
    const rows=m.bars[key],stamp=m.bars[source]?.at(-1)?.t
    if(key!=='15m')day=false
    if(!rows?.length||!stamp||Date.now()-stamp>periodMs(source)+30000){
     updateTools.pause()
     if(empty.hidden&&original){updateStudies([],false);original=null}
     empty.hidden=false;empty.textContent=m.pending[source]?'Loading exchange candles…':'Candles unavailable · Check connection or retry'
     show('high','—');show('low','—');show('hover','');return
    }
    empty.hidden=true
    const id=m.name+':'+key+':'+candles
    if(signature===id&&original===rows&&!day)return
    // Only a same-period stream replacement supplies the exact prior array.
    if(prior&&original===prior&&signature===id&&!day){
     const bar=rows.at(-1)
     if(data===prior)data=rows
     else data[data.length-1]=bar
     original=rows
     byTime.set(bar.t/1000,bar)
     series.update(point(bar))
     analysis(true)
     rangeChanged(ts.getVisibleLogicalRange());status()
     return
    }
    const changed=signature!==id
    const range=ts.getVisibleLogicalRange()
    const switching=signature.split(':').slice(0,2).join(':')===m.name+':'+key
    if(changed){
     // Keep the price pane alive even when the only studies are oscillators.
     const previousSeries=series
     if(previousSeries)updateStudies([],false)
     const precision=Math.min(12,Math.max(2,5-Math.floor(Math.log10(rows.at(-1).values[3]))))
     series=api.addSeries(candles?L.CandlestickSeries:L.AreaSeries,{
      priceFormat:{type:'price',precision,minMove:10**-precision},
      ...(candles?{upColor:'#efefef',downColor:'#686868',borderUpColor:'#efefef',borderDownColor:'#888',wickUpColor:'#ccc',wickDownColor:'#909090'}:
       {lineColor:'#eee',lineWidth:2,topColor:'#ffffff24',bottomColor:'#ffffff00'}),
      priceLineColor:'#999',priceLineWidth:1
     })
     if(previousSeries)api.removeSeries(previousSeries)
     ts.applyOptions({timeVisible:+interval.value<1440})
     hoverTime=null
    }
    const previous=data
    // A rolling REST window drops the oldest bar. Keep bars already shown
    // on the chart addressable by timestamp while the user is in history.
    if(changed||!previous.length||rows.at(-1).t<previous.at(-1).t||rows[0].t>previous.at(-1).t){
     data=rows
    }else{
     const offset=previous.findIndex(b=>b.t===rows[0].t)
     data=offset>0?previous.slice(0,offset).concat(rows):rows
    }
    original=rows;signature=id
    byTime=new Map(data.map(b=>[b.t/1000,b]))
    if(changed||!previous.length||rows.at(-1).t<previous.at(-1).t||rows[0].t>previous.at(-1).t){
     series.setData(rows.map(point))
     if(switching&&range)ts.setVisibleLogicalRange(range)
     else reset()
    }else{
     // Keep the user's viewport. Reconcile the forming candle and append new bars.
     const last=previous.at(-1).t
     for(let i=rows.length-1;i>=0;i--){
      if(rows[i].t<last){series.setData(data.map(point));break}
      if(rows[i].t===last){
       for(const b of rows.slice(i))series.update(point(b))
       break
      }
     }
    }
    analysis(false)
    if(day){day=false;fit();ts.setVisibleLogicalRange({from:Math.max(0,data.length-96),to:data.length-.5})}
    rangeChanged(ts.getVisibleLogicalRange());status()
   }
   window.drawMarket=prior=>{try{draw(prior)}catch(error){console.error(error);fallback()}}
   canvas.classList.add('enhanced')
   show('engine','TradingView Lightweight Charts™')
   chart()
  }catch(error){console.error(error);fallback()}
 }
})()
