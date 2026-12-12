// Solana Liquidity Weather — pure analytics engine (unit-tested, no DOM).
export const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
export const median = a => { if (!a.length) return 0; const s=[...a].sort((x,y)=>x-y), m=s.length>>1; return s.length%2?s[m]:(s[m-1]+s[m])/2; };
export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

export function parsePools(payloads, feedNames){
  const byId=new Map();
  payloads.forEach((payload,fi)=>{
    const included=new Map((payload?.included||[]).map(x=>[x.type+':'+x.id,x]));
    for(const item of payload?.data||[]){
      const a=item.attributes||{}, rel=item.relationships||{};
      const dexId=rel.dex?.data?.id||'unknown';
      const dex=included.get('dex:'+dexId)?.attributes?.name||dexId;
      const baseId=rel.base_token?.data?.id||'';
      const base=included.get('token:'+baseId)?.attributes||{};
      const id=item.id||a.address; if(!id) continue;
      const prev=byId.get(id);
      const pool={
        id, address:a.address||'', name:a.name||base.symbol||'Unknown pool',
        symbol:base.symbol||(a.name||'').split('/')[0].trim()||'?',
        dex, reserve:num(a.reserve_in_usd), volume24:num(a.volume_usd?.h24),
        volume1:num(a.volume_usd?.h1), volume6:num(a.volume_usd?.h6),
        change24:num(a.price_change_percentage?.h24), change1:num(a.price_change_percentage?.h1),
        change6:num(a.price_change_percentage?.h6), change5m:num(a.price_change_percentage?.m5),
        price:num(a.base_token_price_usd), marketCap:num(a.market_cap_usd),
        fdv:num(a.fdv_usd), createdAt:a.pool_created_at||null,
        buys:num(a.transactions?.h24?.buys), sells:num(a.transactions?.h24?.sells),
        buys1:num(a.transactions?.h1?.buys), sells1:num(a.transactions?.h1?.sells),
        feeds: prev? [...new Set([...prev.feeds, feedNames[fi]])] : [feedNames[fi]]
      };
      byId.set(id,pool);
    }
  });
  return [...byId.values()].filter(p=>p.reserve>0||p.volume24>0);
}

export function ageHours(pool, now=Date.now()){
  if(!pool.createdAt) return null;
  const t=Date.parse(pool.createdAt); return Number.isFinite(t)? Math.max(0,(now-t)/3600000):null;
}

export function cohortProfile(pools, now=Date.now()){
  const defs=[
    ['<1h',0,1],['1–24h',1,24],['1–7d',24,168],['7–30d',168,720],['30d+',720,Infinity]
  ];
  const totalVol=pools.reduce((s,p)=>s+p.volume24,0)||1;
  return defs.map(([label,lo,hi])=>{
    const rows=pools.filter(p=>{const h=ageHours(p,now);return h!==null&&h>=lo&&h<hi;});
    return {label,count:rows.length,
      medianReserve:median(rows.map(p=>p.reserve)),
      deepShare:rows.length?rows.filter(p=>p.reserve>=10000).length/rows.length:0,
      volumeShare:rows.reduce((s,p)=>s+p.volume24,0)/totalVol};
  });
}

export function dexShare(pools){
  const total=pools.reduce((s,p)=>s+p.volume24,0)||1, map=new Map();
  for(const p of pools){const d=map.get(p.dex)||{dex:p.dex,volume:0,pools:0};d.volume+=p.volume24;d.pools++;map.set(p.dex,d);}
  return [...map.values()].map(d=>({...d,share:d.volume/total})).sort((a,b)=>b.volume-a.volume);
}

export function weatherReport(pools, now=Date.now()){
  const n=pools.length||1;
  const totalReserve=pools.reduce((s,p)=>s+p.reserve,0);
  const totalVolume=pools.reduce((s,p)=>s+p.volume24,0);
  const breadth=pools.filter(p=>p.change24>0).length/n;
  const medChange=median(pools.map(p=>p.change24));
  const turnover=totalReserve?totalVolume/totalReserve:0;
  const freshVol=pools.filter(p=>{const h=ageHours(p,now);return h!==null&&h<24;}).reduce((s,p)=>s+p.volume24,0);
  const freshShare=totalVolume?freshVol/totalVolume:0;
  const sorted=[...pools].sort((a,b)=>b.reserve-a.reserve);
  const top5Share=totalReserve?sorted.slice(0,5).reduce((s,p)=>s+p.reserve,0)/totalReserve:0;
  const buys=pools.reduce((s,p)=>s+p.buys,0), sells=pools.reduce((s,p)=>s+p.sells,0);
  const buyPressure=(buys+sells)?buys/(buys+sells):0.5;
  // Transparent 0-100 "weather score": breadth 30, median move 20, turnover 20, buy pressure 15, freshness balance 15.
  const parts={
    breadth:clamp(breadth,0,1)*30,
    momentum:clamp((medChange+20)/40,0,1)*20,
    turnover:clamp(turnover/1.5,0,1)*20,
    buyPressure:clamp(buyPressure,0,1)*15,
    freshness:(1-Math.abs(freshShare-0.35)/0.65)*15
  };
  const score=Math.round(Object.values(parts).reduce((s,v)=>s+v,0));
  const label=score>=75?'Heatwave':score>=60?'Sunny':score>=45?'Fair':score>=30?'Choppy':'Storm';
  const movers=[...pools].filter(p=>p.reserve>=5000).sort((a,b)=>b.change24-a.change24).slice(0,5);
  const losers=[...pools].filter(p=>p.reserve>=5000).sort((a,b)=>a.change24-b.change24).slice(0,5);
  const hottest=[...pools].sort((a,b)=>b.volume24-a.volume24).slice(0,5);
  return {score,label,parts,poolCount:pools.length,totalReserve,totalVolume,breadth,medChange,turnover,
    freshShare,top5Share,buyPressure,movers,losers,hottest,
    cohorts:cohortProfile(pools,now),dexes:dexShare(pools),generatedAt:new Date(now).toISOString()};
}

export const fmtUsd=v=>v>=1e9?'$'+(v/1e9).toFixed(2)+'B':v>=1e6?'$'+(v/1e6).toFixed(1)+'M':v>=1e3?'$'+(v/1e3).toFixed(1)+'K':'$'+Math.round(v);
export const pct=(v,d=0)=>(v*100).toFixed(d)+'%';

export function reportText(r){
  const date=r.generatedAt.slice(0,10);
  const lines=[
    `Solana Liquidity Weather — ${date}: ${r.label} (${r.score}/100)`,
    `Across ${r.poolCount} live Solana pools (Data by CoinGecko): ${fmtUsd(r.totalReserve)} reserves, ${fmtUsd(r.totalVolume)} 24h volume, turnover ${r.turnover.toFixed(2)}x.`,
    `Breadth: ${pct(r.breadth)} of pools green in 24h; median move ${r.medChange>=0?'+':''}${r.medChange.toFixed(1)}%. Buy pressure ${pct(r.buyPressure)} of transactions.`,
    `Fresh pools (<24h) drive ${pct(r.freshShare)} of volume. Top 5 pools hold ${pct(r.top5Share)} of sampled reserves — ${r.top5Share>0.6?'liquidity is concentrated':'liquidity is reasonably spread'}.`,
    r.dexes[0]?`Busiest venue: ${r.dexes[0].dex} with ${pct(r.dexes[0].share)} of sampled volume.`:'',
    r.movers[0]?`Top mover (reserve ≥ $5K): ${r.movers[0].name} ${r.movers[0].change24>=0?'+':''}${r.movers[0].change24.toFixed(1)}% in 24h.`:'',
    'Method: transparent weather score from breadth, median momentum, turnover, buy pressure and freshness balance. Sampled pools, not the whole chain. Not financial advice.'
  ].filter(Boolean);
  return lines.join('\n');
}

export function threadText(r){
  const body=reportText(r).split('\n');
  return body.map((l,i)=>`${i+1}/${body.length} ${l}`).join('\n\n');
}

export function insights(r){
  const out=[];
  out.push({title:'Headline',text:`${r.label} liquidity: ${pct(r.breadth)} of sampled pools are green, but fresh pools drive ${pct(r.freshShare)} of volume.`});
  out.push({title:'Concentration risk',text:r.top5Share>0.6?`Top 5 pools hold ${pct(r.top5Share)} of reserves — headline liquidity depends on a few venues.`:`Top 5 pools hold ${pct(r.top5Share)} of reserves — liquidity is not dominated by a handful of pools.`});
  const young=r.cohorts[0].volumeShare+r.cohorts[1].volumeShare;
  out.push({title:'Age signal',text:young>0.5?`Pools under 24h drive ${pct(young)} of volume — today's story is new-pool churn, not established depth.`:`Pools under 24h drive only ${pct(young)} of volume — established pools carry today's activity.`});
  out.push({title:'What to watch',text:r.buyPressure>=0.55?'Buy pressure is above 55%; watch whether breadth follows or volume fades.':r.buyPressure<=0.45?'Sell pressure dominates transactions; watch reserve depth in the top venues.':'Buy/sell pressure is balanced; breadth and turnover decide the next regime.'});
  out.push({title:'Confidence',text:`Based on ${r.poolCount} sampled pools across trending/new/top feeds. Directional media signal, not whole-chain measurement.`});
  return out;
}
export function embedSnippet(r,url=''){return `<iframe src="${url}" title="Solana Liquidity Weather: ${r.label} ${r.score}/100" width="100%" height="720" loading="lazy" style="border:0;border-radius:16px"></iframe>\n<!-- ${r.label} ${r.score}/100 · Data by CoinGecko · ${r.generatedAt.slice(0,10)} -->`;}

// --- Deep-dive analytics (snapshot-honest: API windows, not invented history) ---

/** Aggregate volume/price windows present in the current API snapshot.
 *  h1/h6/h24 are cumulative windows ending now; segment values are derived
 *  by subtraction and labelled as such in the UI. */
export function windowProfile(pools){
  const sum=k=>pools.reduce((s,p)=>s+num(p[k]),0);
  const v1=sum('volume1'), v6=sum('volume6'), v24=sum('volume24');
  const seg=(label,volume)=>({label,volume:Math.max(0,volume),share:v24?Math.max(0,volume)/v24:0});
  return {
    volumeWindows:[seg('Last 1h',v1),seg('1–6h ago',v6-v1),seg('6–24h ago',v24-v6)],
    medianChange:[
      {label:'5m',value:median(pools.map(p=>num(p.change5m)))},
      {label:'1h',value:median(pools.map(p=>num(p.change1)))},
      {label:'6h',value:median(pools.map(p=>num(p.change6)))},
      {label:'24h',value:median(pools.map(p=>num(p.change24)))}
    ],
    hasWindows:v1>0||v6>0
  };
}

/** Per-DEX deep comparison from the sampled pools. */
export function dexComparison(pools, now=Date.now()){
  const totalVol=pools.reduce((s,p)=>s+p.volume24,0)||1;
  const totalRes=pools.reduce((s,p)=>s+p.reserve,0)||1;
  const map=new Map();
  for(const p of pools){ if(!map.has(p.dex))map.set(p.dex,[]); map.get(p.dex).push(p); }
  return [...map.entries()].map(([dex,rows])=>{
    const volume=rows.reduce((s,p)=>s+p.volume24,0);
    const reserve=rows.reduce((s,p)=>s+p.reserve,0);
    const buys=rows.reduce((s,p)=>s+p.buys,0), sells=rows.reduce((s,p)=>s+p.sells,0);
    const top=[...rows].sort((a,b)=>b.reserve-a.reserve)[0];
    const fresh=rows.filter(p=>{const h=ageHours(p,now);return h!==null&&h<24;});
    return {dex,pools:rows.length,volume,share:volume/totalVol,reserve,reserveShare:reserve/totalRes,
      medianReserve:median(rows.map(p=>p.reserve)),medianVolume:median(rows.map(p=>p.volume24)),
      turnover:reserve?volume/reserve:0,
      concentration:reserve&&top?top.reserve/reserve:0,topPool:top?top.name:'',
      greenShare:rows.filter(p=>p.change24>0).length/rows.length,
      buyPressure:(buys+sells)?buys/(buys+sells):0.5,
      freshShare:volume?fresh.reduce((s,p)=>s+p.volume24,0)/volume:0};
  }).sort((a,b)=>b.volume-a.volume);
}

export function filterPools(pools,{feed='all',query='',dex='all',minReserve=0,sort='volume'}={}){
  const q=query.trim().toLowerCase();
  let rows=pools.filter(p=>
    (feed==='all'||p.feeds.includes(feed)) &&
    (dex==='all'||p.dex===dex) &&
    p.reserve>=minReserve &&
    (!q||p.name.toLowerCase().includes(q)||p.symbol.toLowerCase().includes(q)||p.dex.toLowerCase().includes(q)||p.address.toLowerCase().includes(q)));
  const by={
    volume:(a,b)=>b.volume24-a.volume24,
    reserve:(a,b)=>b.reserve-a.reserve,
    change:(a,b)=>b.change24-a.change24,
    losers:(a,b)=>a.change24-b.change24,
    turnover:(a,b)=>(b.reserve?b.volume24/b.reserve:0)-(a.reserve?a.volume24/a.reserve:0),
    newest:(a,b)=>(Date.parse(b.createdAt||0)||0)-(Date.parse(a.createdAt||0)||0)
  };
  return rows.sort(by[sort]||by.volume);
}

export function ageLabel(pool,now=Date.now()){
  const h=ageHours(pool,now); if(h===null)return 'unknown';
  if(h<1)return Math.max(1,Math.round(h*60))+'m';
  if(h<24)return h.toFixed(1)+'h';
  if(h<24*30)return (h/24).toFixed(1)+'d';
  return (h/24/30).toFixed(1)+'mo';
}

export function poolDetail(pool,now=Date.now()){
  const tx=pool.buys+pool.sells;
  return {...pool,age:ageLabel(pool,now),
    turnover:pool.reserve?pool.volume24/pool.reserve:0,
    buyPressure:tx?pool.buys/tx:0.5,
    url:pool.address?`https://www.geckoterminal.com/solana/pools/${pool.address}`:''};
}

/** One snapshot per local day, kept in the visitor's browser only. */
export function makeSnapshot(report,now=Date.now()){
  const d=new Date(now);
  const day=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  return {day,at:new Date(now).toISOString(),score:report.score,label:report.label,
    poolCount:report.poolCount,totalReserve:report.totalReserve,totalVolume:report.totalVolume,
    breadth:report.breadth,topDex:report.dexes[0]?.dex||''};
}
export function mergeSnapshot(list,snap,cap=30){
  const rows=(Array.isArray(list)?list:[]).filter(s=>s&&s.day!==snap.day);
  rows.push(snap); rows.sort((a,b)=>a.day<b.day?-1:1);
  return rows.slice(-cap);
}
export function scoreDelta(list){
  if(!Array.isArray(list)||list.length<2)return null;
  const last=list[list.length-1], prev=list[list.length-2];
  return {delta:last.score-prev.score,from:prev,to:last};
}
