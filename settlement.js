// USD amounts in cents. The simulated counterparty posts the same margin.
function settle(q,p,reserve){
 let raw=q.d*Math.round(q.n*(p/q.entry-1)),loss=Math.abs(raw),gap=Math.max(0,loss-q.c),use=Math.min(gap,reserve),clip=gap-use
 return {raw,use,clip,payout:q.c+(raw<0?-Math.min(loss,q.c):loss-clip),liquidate:q.c-loss<=q.n*.05}
}

if(typeof module!=='undefined')module.exports=settle
