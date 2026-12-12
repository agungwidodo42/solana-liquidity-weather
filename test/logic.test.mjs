import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePools,weatherReport,reportText,threadText,cohortProfile} from '../logic.mjs';

const now=Date.parse('2026-12-12T12:00:00Z');
const payload={data:[
 {id:'solana_a',attributes:{address:'A',name:'AAA / SOL',reserve_in_usd:'100000',volume_usd:{h24:'50000'},price_change_percentage:{h24:'10',h1:'2'},fdv_usd:'900000',pool_created_at:'2026-12-12T06:00:00Z',transactions:{h24:{buys:80,sells:20}}},relationships:{dex:{data:{id:'raydium'}},base_token:{data:{id:'solana_aaa'}}}},
 {id:'solana_b',attributes:{address:'B',name:'BBB / SOL',reserve_in_usd:'20000',volume_usd:{h24:'40000'},price_change_percentage:{h24:'-5',h1:'-1'},fdv_usd:'300000',pool_created_at:'2026-11-01T00:00:00Z',transactions:{h24:{buys:30,sells:70}}},relationships:{dex:{data:{id:'orca'}},base_token:{data:{id:'solana_bbb'}}}}
],included:[{type:'dex',id:'raydium',attributes:{name:'Raydium'}},{type:'dex',id:'orca',attributes:{name:'Orca'}},{type:'token',id:'solana_aaa',attributes:{symbol:'AAA'}},{type:'token',id:'solana_bbb',attributes:{symbol:'BBB'}}]};

test('parsePools maps GeckoTerminal payload and dedupes feeds',()=>{
 const pools=parsePools([payload,payload],['trending','new']);
 assert.equal(pools.length,2); assert.equal(pools[0].dex,'Raydium'); assert.deepEqual(pools[0].feeds,['trending','new']);
});
test('weatherReport computes transparent score and signals',()=>{
 const r=weatherReport(parsePools([payload],['trending']),now);
 assert.equal(r.poolCount,2); assert.equal(r.breadth,0.5); assert.ok(r.score>=0&&r.score<=100);
 assert.ok(Math.abs(Object.values(r.parts).reduce((a,b)=>a+b,0)-r.score)<1);
 assert.equal(r.dexes[0].dex,'Raydium');
});
test('cohorts bucket by age',()=>{
 const c=cohortProfile(parsePools([payload],['x']),now);
 assert.equal(c[1].count,1); assert.equal(c[4].count,1); assert.equal(c[1].deepShare,1);
});
test('report and thread are grounded and attributed',()=>{
 const r=weatherReport(parsePools([payload],['x']),now);
 assert.match(reportText(r),/Data by CoinGecko/); assert.match(threadText(r),/^1\//);
});
import {insights,embedSnippet} from '../logic.mjs';
test('insights and embed are shareable and caveated',()=>{
 const r=weatherReport([{id:'a',name:'A/SOL',dex:'Raydium',reserve:100000,volume24:50000,change24:10,buys:60,sells:40,createdAt:new Date().toISOString(),feeds:['top']}]);
 assert.equal(insights(r).length,5); assert.match(embedSnippet(r,'https://example.com'),/Data by CoinGecko/);
});

import {windowProfile,dexComparison,filterPools,poolDetail,makeSnapshot,mergeSnapshot,scoreDelta} from '../logic.mjs';
const rich=[
 {id:'a',address:'AAA',name:'AAA / SOL',symbol:'AAA',dex:'Raydium',reserve:100000,volume24:90000,volume6:40000,volume1:10000,change24:12,change6:4,change1:1,change5m:0.2,price:1.5,buys:70,sells:30,createdAt:new Date(now-2*3600000).toISOString(),feeds:['trending','top']},
 {id:'b',address:'BBB',name:'BBB / SOL',symbol:'BBB',dex:'Raydium',reserve:10000,volume24:10000,volume6:8000,volume1:3000,change24:-8,change6:-3,change1:-1,change5m:-0.1,price:0.02,buys:20,sells:80,createdAt:new Date(now-72*3600000).toISOString(),feeds:['new']},
 {id:'c',address:'CCC',name:'CCC / USDC',symbol:'CCC',dex:'Orca',reserve:50000,volume24:20000,volume6:5000,volume1:1000,change24:3,change6:1,change1:0.5,change5m:0,price:2,buys:50,sells:50,createdAt:new Date(now-900*3600000).toISOString(),feeds:['top']}
];
test('windowProfile derives honest snapshot segments',()=>{
 const w=windowProfile(rich);
 assert.equal(w.hasWindows,true);
 assert.equal(w.volumeWindows[0].volume,14000);
 assert.equal(w.volumeWindows[1].volume,53000-14000);
 assert.ok(Math.abs(w.volumeWindows.reduce((s,x)=>s+x.share,0)-1)<1e-9);
 assert.equal(w.medianChange.length,4);
});
test('dexComparison deep metrics',()=>{
 const d=dexComparison(rich,now);
 assert.equal(d[0].dex,'Raydium'); assert.equal(d[0].pools,2);
 assert.ok(Math.abs(d[0].concentration-100000/110000)<1e-9);
 assert.equal(d[0].medianReserve,55000);
 assert.ok(d[0].share>d[1].share);
});
test('filterPools feed/search/dex/reserve/sort',()=>{
 assert.equal(filterPools(rich,{feed:'new'}).length,1);
 assert.equal(filterPools(rich,{query:'ccc'})[0].id,'c');
 assert.equal(filterPools(rich,{dex:'Raydium',minReserve:50000}).length,1);
 assert.equal(filterPools(rich,{sort:'losers'})[0].id,'b');
 assert.equal(filterPools(rich,{sort:'newest'})[0].id,'a');
});
test('poolDetail turnover, buy pressure, link',()=>{
 const d=poolDetail(rich[0],now);
 assert.equal(d.turnover,0.9); assert.equal(d.buyPressure,0.7);
 assert.match(d.url,/geckoterminal\.com\/solana\/pools\/AAA/);
 assert.equal(d.age,'2.0h');
});
test('snapshot history one per day + delta',()=>{
 const r=weatherReport(rich,now);
 let h=mergeSnapshot([],makeSnapshot({...r,score:40,label:'Fair'},now-86400000));
 h=mergeSnapshot(h,makeSnapshot(r,now));
 h=mergeSnapshot(h,makeSnapshot({...r,score:99},now)); // same day replaces
 assert.equal(h.length,2); assert.equal(h[1].score,99);
 assert.equal(scoreDelta(h).delta,59);
 assert.equal(scoreDelta([h[0]]),null);
});
