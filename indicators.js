// Null means the loaded candles do not yet support this measurement.
function studies(rows,enabled){
 const close=rows.map(b=>b.values[3]),result={}
 const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
 function rolling(a,n,fn=mean){
  return a.map((_,i)=>{
   if(i<n-1)return null
   const window=a.slice(i-n+1,i+1)
   return window.every(Number.isFinite)?fn(window):null
  })
 }
 function smooth(a,n,alpha=2/(n+1)){
  let count=0,sum=0,value=null
  return a.map(v=>{
   if(!Number.isFinite(v)){count=sum=0;return value=null}
   if(value!==null)return value+=alpha*(v-value)
   sum+=v
   return value=++count===n?sum/n:null
  })
 }
 if(enabled.has('MA'))result.MA=[rolling(close,20)]
 if(enabled.has('EMA'))result.EMA=[smooth(close,20)]
 if(enabled.has('BB')){
  const mid=rolling(close,20)
  const d=rolling(close,20,a=>{const m=mean(a);return 2*Math.sqrt(mean(a.map(x=>(x-m)**2)))})
  result.BB=[mid.map((v,i)=>v==null?null:v+d[i]),mid,mid.map((v,i)=>v==null?null:v-d[i])]
 }
 const volume=rows.map(b=>Number.isFinite(b.volume)&&b.volume>=0?b.volume:null)
 if(enabled.has('Volume'))result.Volume=[volume]
 if(enabled.has('VWAP')){
  const amount=rolling(volume,20)
  const total=rolling(rows.map(({values:[,h,l,c]},i)=>volume[i]==null?null:volume[i]*(h+l+c)/3),20)
  result.VWAP=[amount.map((v,i)=>v?total[i]/v:null)]
 }
 if(enabled.has('ATR'))result.ATR=[smooth(rows.map(({values:[,h,l]},i)=>i?Math.max(h,close[i-1])-Math.min(l,close[i-1]):h-l),14,1/14)]
 if(enabled.has('RSI')||enabled.has('Stoch')){
  const changes=close.map((v,i)=>i?v-close[i-1]:null)
  const avg=sign=>smooth(changes.map(x=>x==null?null:Math.max(0,x*sign)),14,1/14)
  const up=avg(1),down=avg(-1)
  const rsi=up.map((x,i)=>x==null?null:x+down[i]===0?50:100*x/(x+down[i]))
  if(enabled.has('RSI'))result.RSI=[rsi]
  if(enabled.has('Stoch')){
   const raw=rolling(rsi,14,a=>{
    const min=Math.min(...a),span=Math.max(...a)-min
    return span?100*(a.at(-1)-min)/span:null
   })
   const k=rolling(raw,3)
   result.Stoch=[k,rolling(k,3)]
  }
 }
 if(enabled.has('MACD')){
  const fast=smooth(close,12),slow=smooth(close,26)
  const line=slow.map((v,i)=>v==null?null:fast[i]-v),signal=smooth(line,9)
  result.MACD=[line,signal,signal.map((v,i)=>v==null?null:line[i]-v)]
 }
 return result
}
if(typeof module!=='undefined')module.exports=studies

function studyPanel(api,L,canvas){
 const labels={MA:'Moving average · 20',EMA:'Exponential MA · 20',BB:'Bollinger Bands · 20, 2σ',VWAP:'Rolling VWAP · 20',Volume:'Volume',RSI:'RSI · 14',MACD:'MACD · 12, 26, 9',Stoch:'Stochastic RSI · 14, 14, 3, 3',ATR:'ATR · 14'}
 const button=document.createElement('button'),menu=document.createElement('div')
 button.id='studies';menu.className='studyMenu';menu.hidden=true
 button.title='Indicators';button.setAttribute('aria-label','Indicators')
 $('mode').after(button);canvas.append(menu)
 const toggle=visible=>{menu.hidden=!visible;button.setAttribute('aria-expanded',String(visible))}
 button.onclick=()=>toggle(menu.hidden)
 document.addEventListener('pointerdown',e=>{if(e.target!==button&&!menu.contains(e.target))toggle(false)})
 document.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false)})
 const enabled=new Set(),lines=new Map(),readouts={}
 let rows=[]
 function title(){button.textContent='Indicators'+(enabled.size?' · '+enabled.size:'')+'  ⌄'}
 title()
 for(const [name,label] of Object.entries(labels)){
  const row=document.createElement('label'),check=document.createElement('input'),value=document.createElement('small')
  check.type='checkbox';check.value=name;readouts[name]=value
  row.append(check,label,value);menu.append(row)
  check.onchange=()=>{
   if(check.checked)enabled.add(name)
   else enabled.delete(name)
   title()
   for(const group of [...lines.values()].reverse())for(const s of group)api.removeSeries(s)
   lines.clear()
   update(rows,false)
   const panes=api.panes()
   panes.forEach((pane,i)=>pane.setStretchFactor(i?1:3))
   canvas.style.minHeight=(430+Math.max(0,panes.length-2)*73)+'px'
  }
 }
 function update(data,latest){
  rows=data
  if(!enabled.size)return
  const values=studies(data,enabled)
  let pane=0
  for(const [name,outputs] of Object.entries(values)){
   const overlay=['MA','EMA','BB','VWAP'].includes(name)
   const index=overlay?0:++pane
   if(!lines.has(name))lines.set(name,outputs.map((_,i)=>{
    const hist=name==='Volume'||name==='MACD'&&i===2
    const color=hist?'#636363':i?'#838383':({MA:'#ddd',EMA:'#999',VWAP:'#bababa',BB:'#777'}[name]||'#ddd')
    return api.addSeries(hist?L.HistogramSeries:L.LineSeries,{
     color,lineWidth:1,lineStyle:overlay?({MA:0,EMA:2,VWAP:3,BB:1}[name]):i?2:0,
     priceLineVisible:false,lastValueVisible:!overlay&&!i,title:!overlay&&!i?name:'',
     crosshairMarkerVisible:false,priceFormat:hist&&name==='Volume'?{type:'volume'}:{type:'custom',minMove:1e-8,formatter:v=>Number(v.toPrecision(6)).toString()}
    },index)
   }))
   readouts[name].textContent=outputs[0].at(-1)==null?'Insufficient data':Number(outputs[0].at(-1).toPrecision(6))
   outputs.forEach((values,i)=>{
    const series=lines.get(name)[i]
    const point=j=>values[j]==null?{time:data[j].t/1000}:{time:data[j].t/1000,value:values[j]}
    if(latest&&data.length)series.update(point(data.length-1))
    else series.setData(data.map((_,j)=>point(j)))
   })
  }
 }
 return update
}
