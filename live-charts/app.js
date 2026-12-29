'use strict';
const L=LightweightCharts,API='https://api.hyperliquid.xyz/info',WSS='wss://api.hyperliquid.xyz/ws',DEX='xyz',BATCH=1500;
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const MIN=6e4,HR=36e5,DAY=864e5;
const TF={'1m':MIN,'3m':3*MIN,'5m':5*MIN,'15m':15*MIN,'30m':30*MIN,'1h':HR,'2h':2*HR,'4h':4*HR,'8h':8*HR,'12h':12*HR,'1d':DAY,'3d':3*DAY,'1w':7*DAY,'1M':30*DAY};
const TFN={'1m':'1 min','3m':'3 min','5m':'5 min','15m':'15 min','30m':'30 min','1h':'1 hour','2h':'2 hours','4h':'4 hours','8h':'8 hours','12h':'12 hours','1d':'1 day','3d':'3 days','1w':'1 week','1M':'1 month'};
const MAIN=['1m','5m','15m','1h','4h','1d'];
const NAMES={BTC:'Bitcoin',ETH:'Ethereum',SOL:'Solana',XRP:'XRP',DOGE:'Dogecoin',BNB:'BNB',HYPE:'Hyperliquid',ADA:'Cardano',AVAX:'Avalanche',LINK:'Chainlink',LTC:'Litecoin',BCH:'Bitcoin Cash',DOT:'Polkadot',SUI:'Sui',TRX:'Tron',TON:'Toncoin',NEAR:'Near',AAVE:'Aave',UNI:'Uniswap',ZEC:'Zcash',XMR:'Monero',XLM:'Stellar',
'xyz:SP500':'S&P 500 index','xyz:XYZ100':'US tech 100 index','xyz:JP225':'Japan 225 index','xyz:NIFTY':'Nifty 50 index','xyz:GOLD':'Gold','xyz:SILVER':'Silver','xyz:PLATINUM':'Platinum','xyz:PALLADIUM':'Palladium','xyz:COPPER':'Copper','xyz:CL':'WTI crude oil','xyz:BRENTOIL':'Brent crude oil','xyz:NATGAS':'Natural gas','xyz:EUR':'Euro / US dollar','xyz:JPY':'US dollar / yen','xyz:GBP':'Pound / US dollar',
'xyz:NVDA':'Nvidia','xyz:AAPL':'Apple','xyz:TSLA':'Tesla','xyz:MSFT':'Microsoft','xyz:GOOGL':'Alphabet','xyz:AMZN':'Amazon','xyz:META':'Meta','xyz:AMD':'AMD','xyz:INTC':'Intel','xyz:MU':'Micron','xyz:COIN':'Coinbase','xyz:MSTR':'Strategy','xyz:PLTR':'Palantir','xyz:NFLX':'Netflix','xyz:ORCL':'Oracle','xyz:TSM':'TSMC','xyz:HOOD':'Robinhood','xyz:CRCL':'Circle','xyz:RELIANCE':'Reliance','xyz:SKHX':'SK Hynix','xyz:SMSN':'Samsung','xyz:SNDK':'Sandisk','xyz:AVGO':'Broadcom','xyz:ASML':'ASML','xyz:ARM':'Arm','xyz:BABA':'Alibaba','xyz:COST':'Costco','xyz:LLY':'Eli Lilly','xyz:DELL':'Dell','xyz:SOXL':'Semiconductors 3x fund'};
const CATN={crypto:'Crypto',stocks:'Stocks',indices:'Indices',commodities:'Commodities',FX:'Currencies',preipo:'Pre-IPO'};
const INDS={ema:'EMA',sma:'SMA',bb:'Bollinger Bands (20, 2)',vwap:'VWAP (daily)',vol:'Volume',rsi:'RSI (14)',macd:'MACD (12, 26, 9)'};
const LINE=['#e8b71a','#b48cf2','#3fb6c9','#e07fb4','#8f9bb3'];
const TIP={t:'Tap the start of the line, then the end.',h:'Tap a price to mark a level.',f:'Tap the start of the move, then the end.',m:'Tap two points to measure the move between them.'};

/* ---------- saved state ---------- */
const DEF={panes:[{coin:'BTC',tf:'15m'},{coin:'xyz:SP500',tf:'15m'},{coin:'xyz:GOLD',tf:'15m'},{coin:'xyz:CL',tf:'15m'}],n:1,act:0,type:'candle',ind:{ema:true,vol:true},ema:'20, 50, 200',sma:'50',fav:['BTC','ETH','xyz:SP500','xyz:GOLD','xyz:CL'],cat:'all',sort:'v',theme:matchMedia('(prefers-color-scheme: light)').matches?'light':'dark',pal:'gr',scale:0,draw:{},alerts:[]};
let S=DEF;try{S={...DEF,...JSON.parse(localStorage.getItem('live-charts')||'{}')}}catch{}
const save=()=>{try{localStorage.setItem('live-charts',JSON.stringify(S))}catch{}};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);

/* ---------- markets and formatting ---------- */
const M=new Map();                       // coin -> {coin,sym,name,cat,sz,px,prev,vol,oi,fund}
const sym=c=>c.includes(':')?c.split(':')[1]:c;
function decimals(coin,p){const max=6-(M.get(coin)?.sz??0);if(!(p>0))return Math.max(0,Math.min(2,max));return Math.max(0,Math.min(max,4-Math.floor(Math.log10(p))))}
const fmt=(p,d)=>p==null||!isFinite(p)?'–':p.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const money=v=>!isFinite(v)?'–':'$'+Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(v);
const qty=v=>v>=1e4?Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(v):v>=100?v.toFixed(0):v>=1?v.toFixed(2):v.toFixed(4);
const pct=v=>!isFinite(v)?'–':(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(2)+'%';
const chg=m=>m.prev>0&&m.px>0?(m.px/m.prev-1)*100:NaN;
const tone=v=>v>0?'up':v<0?'dn':'';
const post=async q=>{const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(q),signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error(r.status===429?'Too many requests, wait a minute':'The data source answered '+r.status);return r.json()};

let cats=null;
async function loadMarkets(){
  const [a,b]=await Promise.allSettled([post({type:'metaAndAssetCtxs'}),post({type:'metaAndAssetCtxs',dex:DEX}),cats?0:post({type:'perpCategories'}).then(x=>cats=new Map(x))]);
  const before=M.size;
  for(const r of [a,b]){if(r.status!=='fulfilled')continue;const [meta,ctx]=r.value;
    meta.universe.forEach((u,i)=>{if(u.isDelisted){M.delete(u.name);return}const c=ctx[i],m=M.get(u.name)||{coin:u.name};
      Object.assign(m,{sym:sym(u.name),sz:u.szDecimals,cat:cats?.get(u.name)||(u.name.includes(':')?'stocks':'crypto'),name:NAMES[u.name]||'',px:+(c.midPx||c.markPx),prev:+c.prevDayPx,vol:+c.dayNtlVlm,oi:+c.openInterest*+c.markPx,fund:+c.funding});M.set(u.name,m)})}
  if(a.status==='rejected'&&b.status==='rejected')throw a.reason;
  if(M.size!==before)list();else paintList();
  stats();
}

/* ---------- live feed: one socket, shared subscriptions ---------- */
const subs=new Map();let ws=null,heard=0,polled=0,retry=1000,opened=false;
const send=o=>{if(ws?.readyState===1)ws.send(JSON.stringify(o))};
function listen(sub,cb){const k=JSON.stringify(sub);let e=subs.get(k);if(!e){subs.set(k,e={sub,cbs:new Set()});send({method:'subscribe',subscription:sub})}e.cbs.add(cb);
  return()=>{e.cbs.delete(cb);if(!e.cbs.size&&subs.get(k)===e){subs.delete(k);send({method:'unsubscribe',subscription:sub})}}}
function connect(){const me=ws=new WebSocket(WSS);heard=Date.now();
  me.onopen=()=>{for(const e of subs.values())send({method:'subscribe',subscription:e.sub});if(opened)panes.forEach(p=>p.load(true));opened=true};
  me.onmessage=ev=>{if(me!==ws)return;let m;try{m=JSON.parse(ev.data)}catch{return}heard=Date.now();retry=1000;const d=m.data;if(!d)return;
    if(m.channel==='allMids')return mids(d.mids);
    const coin=m.channel==='candle'?d.s:m.channel==='trades'?d[0]?.coin:d.coin;
    for(const e of subs.values())if(e.sub.type===m.channel&&e.sub.coin===coin&&(m.channel!=='candle'||e.sub.interval===d.i))for(const f of e.cbs)f(d)};
  me.onclose=()=>{if(me!==ws)return;ws=null;setTimeout(()=>{if(!ws)connect()},retry);retry=Math.min(retry*2,30000)}}
function drop(){const old=ws;ws=null;try{old?.close()}catch{}connect()}
const streaming=()=>ws?.readyState===1&&Date.now()-heard<12000;
setInterval(()=>{send({method:'ping'});if(ws&&Date.now()-heard>25000)drop()},10000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(Date.now()-heard>12000)drop();loadMarkets().catch(()=>{})});
addEventListener('online',drop);
// If streaming is blocked, ask for fresh numbers every few seconds instead.
let polling=false;
async function poll(){if(polling||document.hidden&&!S.alerts.length||streaming())return;polling=true;
  const act=panes[S.act],book=act?.coin;
  const jobs=[post({type:'allMids'}).then(mids),post({type:'allMids',dex:DEX}).then(mids),...panes.map(p=>p.refresh())];
  if(book)jobs.push(post({type:'l2Book',coin:book}).then(d=>{if(d&&panes[S.act]?.coin===book)drawBook(d)}),post({type:'recentTrades',coin:book}).then(d=>{if(panes[S.act]?.coin===book){trades=[];addTrades(d)}}));
  const r=await Promise.allSettled(jobs);if(r[0].status==='fulfilled')polled=Date.now();polling=false}
setInterval(poll,8000);
function status(){const s=$('status'),st=streaming(),ok=st||Date.now()-polled<20000,t=new Date().toLocaleTimeString([],{hour12:false});
  const cls=ok?'ok':M.size?'bad':'',txt=st?'Live, '+t:ok?'Live, refreshing every few seconds, '+t:M.size?'Connection lost, reconnecting. Prices may be out of date.':'Connecting';if(s.className!==cls)s.className=cls;s.firstChild?s.firstChild.data=txt:s.append(txt)}

const dirty=new Set();let midsAt=0;
function price(c,p){const m=M.get(c);if(!m||!(p>0)||p===m.px)return;checkAlerts(c,m.px,p);m.px=p;dirty.add(c)}
function mids(x){midsAt=Date.now();for(const c in x)price(c,+x[c])}
// The all-prices message can be many seconds apart, so top the list up when it goes quiet.
setInterval(()=>{if(document.hidden&&!S.alerts.length||!streaming()||Date.now()-midsAt<4000)return;midsAt=Date.now();post({type:'allMids'}).then(mids).catch(()=>{});post({type:'allMids',dex:DEX}).then(mids).catch(()=>{})},5000);
setInterval(()=>{if(dirty.size){for(const c of dirty)paintRow(c);if(dirty.has(panes[S.act]?.coin))stats();dirty.clear()}status();panes.forEach(p=>p.legend())},1000);

/* ---------- market list ---------- */
const rowEl=new Map();
function list(){
  const q=$('q').value.trim().toLowerCase(),box=$('rows'),top=box.scrollTop;
  const v=[...M.values()].filter(m=>q?(m.sym+' '+m.name).toLowerCase().includes(q):S.cat==='all'||(S.cat==='fav'?S.fav.includes(m.coin):m.cat===S.cat));
  v.sort(q?(a,b)=>(b.sym.toLowerCase()===q)-(a.sym.toLowerCase()===q)||b.vol-a.vol:S.sort==='n'?(a,b)=>a.sym.localeCompare(b.sym):S.sort==='c'?(a,b)=>(chg(b)||0)-(chg(a)||0):(a,b)=>b.vol-a.vol);
  rowEl.clear();box.replaceChildren(...v.map(m=>{const r=el('div','r'),st=el('button','star','★'),go=el('button','go2'),px=el('span'),ch=el('i');
    st.setAttribute('aria-label','Favourite '+m.sym);st.onclick=()=>{S.fav=S.fav.includes(m.coin)?S.fav.filter(c=>c!==m.coin):[...S.fav,m.coin];save();S.cat==='fav'?list():paintRow(m.coin)};
    go.append(el('b','',m.sym),px,el('small','',m.name||CATN[m.cat]||m.cat),ch);go.onclick=()=>pick(m.coin);r.append(st,go);rowEl.set(m.coin,{r,st,px,ch});return r}));
  if(!v.length)box.append(el('p','none',!M.size?'Loading markets':q?'No market matches “'+$('q').value.trim()+'”.':'Nothing here yet. Tap a star to add a favourite.'));
  box.scrollTop=top;paintList();
  for(const b of $('cats').children)b.setAttribute('aria-pressed',b.dataset.v===S.cat);for(const b of document.querySelectorAll('.lh button'))b.setAttribute('aria-pressed',b.dataset.s===S.sort)}
function paintRow(c){const e=rowEl.get(c),m=M.get(c);if(!e||!m)return;const v=chg(m);e.px.textContent=fmt(m.px,decimals(c,m.px));e.ch.textContent=pct(v);e.ch.className=tone(v);e.r.classList.toggle('on',panes[S.act]?.coin===c);e.st.setAttribute('aria-pressed',S.fav.includes(c))}
const paintList=()=>{for(const c of rowEl.keys())paintRow(c)};
function pick(c){$('list').classList.remove('show');panes[S.act].set(c);focusPane(S.act)}

/* ---------- indicator maths (null until enough candles) ---------- */
const smooth=(a,n,k)=>{const o=[];let e=null,s=0,c=0;for(const v of a){if(v==null){o.push(null);continue}c++;if(c<=n){s+=v;e=c===n?s/n:null}else e+=(v-e)*k;o.push(e)}return o};
const ema=(a,n)=>smooth(a,n,2/(n+1));
const sma=(a,n)=>{let s=0;return a.map((v,i)=>{s+=v;if(i>=n)s-=a[i-n];return i>=n-1?s/n:null})};
function rsi(c,n=14){const g=[],l=[];for(let i=1;i<c.length;i++){const d=c[i]-c[i-1];g.push(Math.max(d,0));l.push(Math.max(-d,0))}const G=smooth(g,n,1/n),D=smooth(l,n,1/n);return[null,...G.map((x,i)=>x==null?null:x+D[i]===0?50:100*x/(x+D[i]))]}
function macd(c){const a=ema(c,12),b=ema(c,26),m=a.map((x,i)=>x==null||b[i]==null?null:x-b[i]),s=ema(m,9);return{m,s,h:m.map((x,i)=>s[i]==null?null:x-s[i])}}
function boll(c,n=20){const mid=sma(c,n);const sd=mid.map((m,i)=>m==null?null:Math.sqrt(c.slice(i-n+1,i+1).reduce((s,v)=>s+(v-m)**2,0)/n));return{mid,up:mid.map((m,i)=>m==null?null:m+2*sd[i]),lo:mid.map((m,i)=>m==null?null:m-2*sd[i])}}
function vwap(b){let day=-1,pv=0,v=0;return b.map(x=>{const d=Math.floor(x.t/DAY);if(d!==day){day=d;pv=v=0}pv+=(x.h+x.l+x.c)/3*x.v;v+=x.v;return v?pv/v:x.c})}
function heikin(b){let o=null,c=null;return b.map(x=>{const nc=(x.o+x.h+x.l+x.c)/4,no=o==null?(x.o+x.c)/2:(o+c)/2;o=no;c=nc;return{...x,o:no,c:nc,h:Math.max(x.h,no,nc),l:Math.min(x.l,no,nc)}})}
const lens=s=>[...new Set(String(s).split(/[^0-9]+/).map(Number).filter(n=>n>=2&&n<=500))].slice(0,4);

/* ---------- a chart ---------- */
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const bar=c=>({t:c.t,o:+c.o,h:+c.h,l:+c.l,c:+c.c,v:+c.v});
let tool='',pending=null,picked=null,panes=[];
class Pane{
  constructor(i){this.i=i;const s=S.panes[i];this.coin=s.coin;this.tf=s.tf;this.rows=[];this.token=0;
    this.el=el('div','pane');this.box=el('div','c');this.leg=el('div','leg');this.msg=el('div','msg');this.jump=el('button','live','Latest');this.jump.hidden=true;this.jump.onclick=()=>this.chart.timeScale().scrollToRealTime();
    this.nm=el('div','nm');this.oh=el('div','oh');this.iv=el('div','iv');this.leg.append(this.nm,this.oh,this.iv);this.el.append(this.box,this.leg,this.msg,this.jump);$('grid').append(this.el);
    this.el.addEventListener('pointerdown',()=>focusPane(this.i),true);
    this.chart=L.createChart(this.box,{autoSize:true,layout:{attributionLogo:false,fontFamily:'Archivo,system-ui,sans-serif',background:{color:'transparent'}},crosshair:{mode:0},timeScale:{timeVisible:true,rightOffset:6,barSpacing:innerWidth<820?6:8}});
    this.chart.subscribeCrosshairMove(p=>{this.hover=p.logical!=null&&p.point&&this.rows[p.logical]?p.logical:null;this.legend();if(pending&&pending.pane===this&&p.point&&!p.paneIndex){pending.d.p[1]=this.point(p);this.redraw()}});
    this.chart.subscribeClick(p=>{if(p.point&&!p.paneIndex)this.click(p)});
    this.chart.timeScale().subscribeVisibleLogicalRangeChange(r=>{if(!r)return;this.jump.hidden=r.to>=this.rows.length-1;if(r.from<40)this.older()});
    this.build();this.load()}
  get daily(){return TF[this.tf]>=DAY}
  // The chart library labels times in UTC, so intraday candles are shifted to the viewer's clock.
  time(t){return(t-(this.daily?0:new Date().getTimezoneOffset()*MIN))/1000}
  set(coin,tf=this.tf){if(coin===this.coin&&tf===this.tf)return;const c=coin!==this.coin;this.coin=coin;this.tf=tf;S.panes[this.i]={coin,tf};save();if(c&&pending?.pane===this)pending=null;this.load()}
  theme(){const up=css('--up'),dn=css('--dn'),ln=css('--line'),mu=css('--mute');
    this.chart.applyOptions({layout:{textColor:mu,panes:{separatorColor:ln}},grid:{vertLines:{color:ln+'70'},horzLines:{color:ln+'70'}},rightPriceScale:{scaleMargins:{top:.16,bottom:.1},borderColor:ln,mode:+S.scale},timeScale:{borderColor:ln}});return{up,dn}}
  build(){ // recreate the main series and every indicator
    for(const s of this.all||[])this.chart.removeSeries(s);const{up,dn}=this.theme(),hi=S.theme==='light'?'#8a6500':css('--hi');this.all=[];this.lines=[];
    const add=(T,o,pane=0)=>{const s=this.chart.addSeries(T,{priceLineVisible:false,lastValueVisible:false,...o},pane);this.all.push(s);return s};
    const main={priceLineVisible:true,lastValueVisible:true},ca={...main,upColor:up,downColor:dn,wickUpColor:up,wickDownColor:dn,borderVisible:false};
    this.main=S.type==='line'?add(L.LineSeries,{...main,color:hi,lineWidth:2}):S.type==='area'?add(L.AreaSeries,{...main,lineColor:hi,topColor:hi+'55',bottomColor:hi+'00',lineWidth:2}):S.type==='bar'?add(L.BarSeries,ca):add(L.CandlestickSeries,ca);
    this.prim={paneViews:()=>[{zOrder:()=>'top',renderer:()=>({draw:t=>t.useMediaCoordinateSpace(s=>this.paint(s.context,s.mediaSize.width,s.mediaSize.height))})}],attached:p=>this.req=p.requestUpdate};this.main.attachPrimitive(this.prim);
    const line=(label,color,get,o={},pane=0)=>this.lines.push({label,color,get,s:add(L.LineSeries,{color,lineWidth:1,crosshairMarkerVisible:false,...o},pane)});
    const I=S.ind,C=b=>b.map(x=>x.c);let k=0,pane=1;
    if(I.vol){const s=add(L.HistogramSeries,{priceScaleId:'vol',priceFormat:{type:'volume'}});s.priceScale().applyOptions({scaleMargins:{top:.84,bottom:0}});this.lines.push({label:'Vol',s,get:b=>b.map(x=>x.v),tint:(b,i)=>(b[i].c>=b[i].o?up:dn)+'66',fmt:qty})}
    if(I.ema)for(const n of lens(S.ema))line('EMA '+n,LINE[k++%5],b=>ema(C(b),n));
    if(I.sma)for(const n of lens(S.sma))line('SMA '+n,LINE[k++%5],b=>sma(C(b),n),{lineStyle:2});
    if(I.bb){line('BB upper','#7f95c9',b=>boll(C(b)).up);line('BB mid','#7f95c9',b=>boll(C(b)).mid,{lineStyle:2});line('BB lower','#7f95c9',b=>boll(C(b)).lo)}
    if(I.vwap)line('VWAP','#de7a4a',b=>this.daily?b.map(()=>null):vwap(b),{lineWidth:2});
    if(I.rsi){line('RSI','#b48cf2',b=>rsi(C(b)),{lastValueVisible:true,lineWidth:2,priceFormat:{type:'price',precision:1,minMove:.1}},pane++);const s=this.lines.at(-1);s.fmt=v=>v.toFixed(1);for(const p of [30,70])s.s.createPriceLine({price:p,color:css('--mute'),lineWidth:1,lineStyle:2,axisLabelVisible:false,title:''})}
    if(I.macd){const s=add(L.HistogramSeries,{},pane);this.lines.push({label:'MACD hist',s,get:b=>macd(C(b)).h,tint:(b,i,v)=>(v[i]>=0?up:dn)+'99'});line('MACD','#3fb6c9',b=>macd(C(b)).m,{},pane);line('Signal','#e07fb4',b=>macd(C(b)).s,{},pane)}
    const P=this.chart.panes();P.forEach((p,i)=>p.setStretchFactor(i?1:4));this.scaleOf=null;this.full()}
  precision(){const p=this.rows.at(-1)?.c,d=decimals(this.coin,p);this.dec=d;const key=this.coin+d;if(this.scaleOf===key)return;this.scaleOf=key;const f={priceFormat:{type:'price',precision:d,minMove:1/10**d}};this.main.applyOptions(f);for(const l of this.lines)if(l.label!=='Vol'&&l.label!=='RSI')l.s.applyOptions(f)}
  shown(){return S.type==='ha'?heikin(this.rows):this.rows}
  dot(x){const time=this.time(x.t);return S.type==='line'||S.type==='area'?{time,value:x.c}:{time,open:x.o,high:x.h,low:x.l,close:x.c}}
  val(l,i){const v=l.v[i],time=this.time(this.rows[i].t);return v==null?{time}:{time,value:v,...(l.tint?{color:l.tint(this.rows,i,l.v)}:{})}}
  full(){this.precision();this.main.setData(this.shown().map(x=>this.dot(x)));for(const l of this.lines){l.v=l.get(this.rows);l.s.setData(this.rows.map((_,i)=>this.val(l,i)))}this.legend()}
  tail(){const n=this.rows.length-1;this.precision();this.main.update(this.dot(this.shown()[n]));for(const l of this.lines){l.v=l.get(this.rows);l.s.update(this.val(l,n))}}
  say(t,again){this.msg.replaceChildren();if(t){this.msg.append(el('span','',t));if(again){const b=el('button','','Try again');b.onclick=()=>this.load();this.msg.append(b)}}}
  fetch(from,to){return post({type:'candleSnapshot',req:{coin:this.coin,interval:this.tf,startTime:Math.max(0,Math.floor(from)),endTime:Math.ceil(to)}}).then(r=>Array.isArray(r)?r.map(bar):[])}
  async load(quiet){const id=++this.token,step=TF[this.tf];this.end=false;this.busy=true;this.off?.();
    if(!quiet){this.rows=[];this.full();this.say('Loading '+sym(this.coin))}toolbar();
    this.off=listen({type:'candle',coin:this.coin,interval:this.tf},d=>{if(id===this.token&&!this.busy)this.push(bar(d))});
    try{const r=await this.fetch(Date.now()-BATCH*step,Date.now()+step);if(id!==this.token)return;
      if(!r.length){this.rows=[];this.full();this.say('No trades for '+sym(this.coin)+' at this candle size yet.');return}
      const old=quiet?this.rows.filter(x=>x.t<r[0].t):[];this.rows=old.concat(r);this.say('');this.full();
      if(!quiet){const w=this.box.clientWidth-70,n=Math.round(w/(innerWidth<820?6:8));this.chart.priceScale('right').applyOptions({autoScale:true});this.chart.timeScale().setVisibleLogicalRange({from:r.length-n+6,to:r.length+6})}
    }catch(e){if(id===this.token&&!quiet)this.say('Could not load '+sym(this.coin)+'. '+(e.message||''),true)}
    finally{if(id===this.token)this.busy=false}}
  push(x){const n=this.rows.length,last=this.rows[n-1];if(!last){this.rows=[x];this.say('');return this.full()}
    if(x.t>=last.t){price(this.coin,x.c);if(x.t===last.t)this.rows[n-1]=x;else this.rows.push(x);this.tail()}
    else{const i=this.rows.findIndex(r=>r.t===x.t);if(i>=0){this.rows[i]=x;this.full()}}}
  async refresh(){if(this.busy||!this.rows.length)return;const id=this.token,r=await this.fetch(this.rows.at(-1).t,Date.now()+TF[this.tf]);if(id===this.token)r.forEach(x=>this.push(x))}
  async older(){if(this.busy||this.end||!this.rows.length)return;const id=this.token,first=this.rows[0].t;this.busy=true;
    try{const r=(await this.fetch(first-BATCH*TF[this.tf],first-1)).filter(x=>x.t<first);if(id!==this.token)return;if(!r.length)this.end=true;else{this.rows=r.concat(this.rows);this.full()}}catch{this.end=true;setTimeout(()=>this.end=false,15000)}finally{if(id===this.token)this.busy=false}}
  legend(){const m=M.get(this.coin),n=this.rows.length,i=this.hover!=null&&this.hover<n?this.hover:n-1,x=this.rows[i];const p=this.rows[i-1];
    const left=n?this.rows[n-1].t+TF[this.tf]-Date.now():0,cd=left>0&&left<DAY&&this.tf!=='1M'?new Date(left).toISOString().slice(left>=HR?11:14,19):'';
    this.nm.replaceChildren(el('b','',sym(this.coin)),el('span','mute',[m?.name,TFN[this.tf],cd&&'closes in '+cd].filter(Boolean).join(', ')));
    this.oh.replaceChildren();this.iv.replaceChildren();if(!x)return;const v=p?(x.c/p.c-1)*100:NaN,f=y=>fmt(y,this.dec);
    this.oh.append(el('span','','O '+f(x.o)+'  H '+f(x.h)+'  L '+f(x.l)+'  C '+f(x.c)+'  '),el('span',tone(v),pct(v)));
    for(const l of this.lines){const y=l.v?.[i];if(y==null||l.label==='MACD hist')continue;const s=el('span','',l.label+' '+(l.fmt||f)(y));if(l.color)s.style.color=S.theme==='light'?`color-mix(in srgb,${l.color} 62%,#000)`:l.color;this.iv.append(s)}}
  /* drawings are stored as real time + price, so they survive a change of candle size */
  redraw(){this.req?.()}
  point(p){const s=TF[this.tf],n=this.rows.length,i=Math.round(p.logical??this.chart.timeScale().coordinateToLogical(p.point.x)??n-1);return{t:i<0?this.rows[0].t+i*s:i<n?this.rows[i].t:this.rows[n-1].t+(i-n+1)*s,p:this.main.coordinateToPrice(p.point.y)}}
  xy(q){const b=this.rows,n=b.length,s=TF[this.tf];let i;if(q.t<=b[0].t)i=(q.t-b[0].t)/s;else if(q.t>=b[n-1].t)i=n-1+Math.floor((q.t-b[n-1].t)/s);else{let a=0,z=n-1;while(z-a>1){const m=(a+z)>>1;b[m].t<=q.t?a=m:z=m}i=a}
    const T=this.chart.timeScale(),r=T.logicalToCoordinate(0),w=T.options().barSpacing;return{x:(r??0)+i*w,y:this.main.priceToCoordinate(q.p)}}
  click(p){if(!this.rows.length)return;
    if(!tool){picked=null;for(const d of [...(S.draw[this.coin]||[])].reverse())if(this.near(d,p.point)){picked=d.id;break}panes.forEach(q=>q.redraw());return toolbar()}
    const q=this.point(p);if(q.p==null)return;
    if(tool==='h')return this.keep({id:uid(),k:'h',p:[q]});
    if(pending?.pane===this){pending.d.p[1]=q;const d=pending.d;pending=null;this.keep(d)}else{pending={pane:this,d:{id:uid(),k:tool,p:[q,q]}};this.redraw()}}
  keep(d){(S.draw[this.coin]??=[]).push(d);save();tool='';picked=d.id;toolbar();panes.forEach(q=>q.redraw())}
  near(d,c){const a=this.xy(d.p[0]);if(d.k==='h')return Math.abs(a.y-c.y)<9;const b=this.xy(d.p[1]);
    if(d.k!=='t'){const lo=Math.min(a.x,b.x),hi=Math.max(a.x,b.x);return c.x>=lo-6&&c.x<=hi+6&&c.y>=Math.min(a.y,b.y)-6&&c.y<=Math.max(a.y,b.y)+6}
    const dx=b.x-a.x,dy=b.y-a.y,u=Math.max(0,Math.min(1,((c.x-a.x)*dx+(c.y-a.y)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(a.x+u*dx-c.x,a.y+u*dy-c.y)<9}
  paint(g,W,H){if(!this.rows.length)return;const ink=css('--ink'),bg=css('--bg');g.save();g.font='12px Archivo,system-ui,sans-serif';g.textBaseline='bottom';
    const seg=(x1,y1,x2,y2)=>{g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()},D=(S.draw[this.coin]||[]).concat(pending?.pane===this?[pending.d]:[]);
    for(const d of D){const on=d.id===picked,a=this.xy(d.p[0]);g.strokeStyle=g.fillStyle=ink;g.lineWidth=on?2.5:1.5;g.setLineDash([]);if(a.y==null)continue;
      if(d.k==='h'){seg(0,a.y,W,a.y);g.textAlign='right';g.fillText(fmt(d.p[0].p,this.dec),W-6,a.y-3);continue}
      const b=this.xy(d.p[1]);if(b.y==null)continue;
      if(d.k==='t')seg(a.x,a.y,b.x,b.y);
      else if(d.k==='f'){g.textAlign='left';const x=Math.min(a.x,b.x),z=Math.max(a.x,b.x);g.setLineDash([3,3]);seg(a.x,a.y,b.x,b.y);g.setLineDash([]);for(const f of [0,.236,.382,.5,.618,.786,1]){const p=d.p[1].p+(d.p[0].p-d.p[1].p)*f,y=this.main.priceToCoordinate(p);if(y==null)continue;seg(x,y,z,y);g.fillText(f+'  '+fmt(p,this.dec),x+4,y-2)}}
      else{const up=d.p[1].p>=d.p[0].p,c=css(up?'--up':'--dn'),x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.abs(a.x-b.x),h=Math.abs(a.y-b.y);g.strokeStyle=c;g.fillStyle=c+'2e';g.fillRect(x,y,w,h);g.strokeRect(x,y,w,h);
        const ms=Math.abs(d.p[1].t-d.p[0].t),span=ms>=DAY?(ms/DAY).toFixed(1)+' days':ms>=HR?(ms/HR).toFixed(1)+' hours':Math.round(ms/MIN)+' min',t=pct((d.p[1].p/d.p[0].p-1)*100)+'  '+fmt(Math.abs(d.p[1].p-d.p[0].p),this.dec)+'  '+span,tw=g.measureText(t).width+14,tx=Math.max(2,Math.min(W-tw-2,x+w/2-tw/2)),ty=up?Math.max(24,y-4):Math.min(H-2,y+h+26);g.fillStyle=c;g.fillRect(tx,ty-21,tw,21);g.fillStyle=bg;g.textAlign='left';g.fillText(t,tx+7,ty-3)}
      if(on&&d.k!=='h'){g.fillStyle=ink;for(const q of [a,b]){g.beginPath();g.arc(q.x,q.y,4,0,7);g.fill()}}}
    g.strokeStyle=g.fillStyle=S.theme==='light'?'#8a6500':css('--hi');g.lineWidth=1;g.setLineDash([6,4]);g.textAlign='right';for(const a of S.alerts)if(a.coin===this.coin){const y=this.main.priceToCoordinate(a.p);if(y!=null){seg(0,y,W,y);g.fillText('Alert '+fmt(a.p,this.dec),W-6,y-3)}}
    g.restore()}
  destroy(){this.token++;this.off?.();this.chart.remove();this.el.remove()}
}

/* ---------- side panel ---------- */
let trades=[],sideOff=[];
function follow(){const c=panes[S.act].coin;if(follow.c===c)return;follow.c=c;sideOff.forEach(f=>f());trades=[];for(const i of ['asks','bids','trades','spread'])$(i).replaceChildren();
  sideOff=[listen({type:'l2Book',coin:c},drawBook),listen({type:'trades',coin:c},addTrades)];stats()}
function drawBook(d){const c=panes[S.act].coin;if(!d.levels||d.coin!==c)return;const [B,A]=d.levels,N=9,dec=decimals(c,+B[0]?.px||+A[0]?.px),side=x=>{let t=0;return x.slice(0,N).map(l=>({p:+l.px,s:+l.sz,t:t+=+l.sz}))},b=side(B),a=side(A),mx=Math.max(a.at(-1)?.t||0,b.at(-1)?.t||0)||1;
  const row=(l,k)=>{const r=el('div','ob');r.style.setProperty('--w',l.t/mx*100+'%');r.append(el('span',k,fmt(l.p,dec)),el('span','',qty(l.s)),el('span','',qty(l.t)));return r};
  $('asks').replaceChildren(...a.reverse().map(l=>row(l,'dn')));$('bids').replaceChildren(...b.map(l=>row(l,'up')));const lo=a.at(-1)?.p,hi=b[0]?.p;$('spread').textContent=lo&&hi?'Spread '+fmt(lo-hi,dec)+' ('+((lo-hi)/lo*100).toFixed(3)+'%)':''}
function addTrades(d){const c=panes[S.act].coin;if(!Array.isArray(d)||!d.length||d[0].coin!==c)return;trades=[...d,...trades].sort((a,b)=>b.time-a.time).slice(0,18);
  $('trades').replaceChildren(...trades.map(t=>{const r=el('div','tr');r.append(el('span',t.side==='B'?'up':'dn',fmt(+t.px,decimals(c,+t.px))),el('span','',qty(+t.sz)),el('span','mute',new Date(t.time).toLocaleTimeString([],{hour12:false})));return r}))}
function stats(){const c=panes[S.act]?.coin,m=M.get(c);if(!c)return;const box=$('stats');if(!m){box.replaceChildren(el('h2','',sym(c)));return}const v=chg(m),d=decimals(c,m.px),dl=el('dl');
  for(const[k,x]of[['Price 24 hours ago',fmt(m.prev,d)],['Traded in 24 hours',money(m.vol)],['Open interest',money(m.oi)],['Funding per hour',(m.fund*100).toFixed(4)+'%']])dl.append(el('dt','',k),el('dd','',x));
  box.replaceChildren(el('h2','',m.sym+(m.name?', '+m.name:'')),el('div','big',fmt(m.px,d)),el('div',tone(v),pct(v)+' in 24 hours'),dl);document.title=fmt(m.px,d)+' '+m.sym+' | Live Charts'}

/* ---------- alerts ---------- */
function checkAlerts(c,was,now){for(const a of S.alerts.filter(a=>a.coin===c))if(a.up?now>=a.p:now<=a.p){S.alerts=S.alerts.filter(x=>x!==a);save();const t=sym(c)+' reached '+fmt(a.p,decimals(c,a.p));toast(t);beep();try{if(window.Notification?.permission==='granted')new Notification('Live Charts',{body:t})}catch{}alertList();panes.forEach(p=>p.redraw())}}
function toast(t){const e=el('div','',t);$('toasts').append(e);setTimeout(()=>e.remove(),12000)}
let audio;function beep(){if(!audio)return;const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.frequency.value=740;g.gain.setValueAtTime(.2,t);g.gain.exponentialRampToValueAtTime(.001,t+.7);o.connect(g).connect(audio.destination);o.start();o.stop(t+.7)}
addEventListener('pointerdown',()=>{try{audio??=new AudioContext();audio.resume()}catch{}});
function alertList(){$('alertbtn').textContent=S.alerts.length?'Alerts ('+S.alerts.length+')':'Alerts';$('al').replaceChildren(...S.alerts.map(a=>{const r=el('div','ai'),b=el('button','','Remove');b.onclick=()=>{S.alerts=S.alerts.filter(x=>x!==a);save();alertList();panes.forEach(p=>p.redraw())};r.append(el('span','',sym(a.coin)+(a.up?' rises to ':' falls to ')+fmt(a.p,decimals(a.coin,a.p))),b);return r}))}
$('alertbtn').onclick=()=>{const c=panes[S.act].coin,p=M.get(c)?.px;$('ac').textContent=sym(c);$('ap').value=p?p.toFixed(decimals(c,p)):'';alertList();$('alerts').showModal();$('ap').select()};
$('af').onsubmit=e=>{e.preventDefault();const c=panes[S.act].coin,p=+$('ap').value,now=M.get(c)?.px;if(!(p>0)||!now)return;if(p===now){toast('That is the current price. Pick a higher or lower one.');return}S.alerts.push({id:uid(),coin:c,p,up:p>now});save();alertList();panes.forEach(q=>q.redraw());try{if(window.Notification?.permission==='default')Notification.requestPermission()}catch{}};

/* ---------- toolbar and layout ---------- */
function toolbar(){const p=panes[S.act];if(!p)return;const press=(id,v)=>{for(const b of $(id).children)b.setAttribute('aria-pressed',b.dataset.v===String(v))};
  press('tf',p.tf);$('tfmore').value=MAIN.includes(p.tf)?'':p.tf;press('layout',S.n);press('tools',tool);$('type').value=S.type;$('hint').hidden=!tool;$('hint').textContent=TIP[tool]||'';const d=S.draw[p.coin]||[];$('del').hidden=!d.some(x=>x.id===picked);$('clear').hidden=!d.length}
function focusPane(i){const ch=S.act!==i;S.act=i;if(ch)save();panes.forEach((p,j)=>p.el.classList.toggle('on',j===i));toolbar();follow();paintList();try{history.replaceState(null,'','#'+encodeURIComponent(panes[i].coin)+'/'+panes[i].tf)}catch{}}
function layout(n){S.n=n;S.act=Math.min(S.act,n-1);$('grid').className='n'+n;while(panes.length>n)panes.pop().destroy();while(panes.length<n)panes.push(new Pane(panes.length));save();focusPane(S.act)}
function look(){document.documentElement.dataset.theme=S.theme;document.documentElement.dataset.pal=S.pal}
const setTf=v=>{if(v){panes[S.act].set(panes[S.act].coin,v);focusPane(S.act)}};
for(const t of MAIN){const b=el('button','',t);b.dataset.v=t;b.setAttribute('aria-label',TFN[t]);b.onclick=()=>setTf(t);$('tf').append(b)}
$('tfmore').append(new Option('More',''),...Object.keys(TF).filter(t=>!MAIN.includes(t)).map(t=>new Option(TFN[t],t)));$('tfmore').onchange=e=>setTf(e.target.value);
$('type').onchange=e=>{S.type=e.target.value;save();panes.forEach(p=>p.build())};
for(const b of $('layout').children)b.onclick=()=>layout(+b.dataset.v);
for(const b of $('tools').children)b.onclick=()=>{tool=b.dataset.v;pending=null;picked=null;panes.forEach(p=>p.redraw());toolbar()};
function remove(all){const c=panes[S.act].coin;S.draw[c]=all?[]:(S.draw[c]||[]).filter(d=>d.id!==picked);picked=null;save();panes.forEach(p=>p.redraw());toolbar()}
$('del').onclick=()=>remove();$('clear').onclick=()=>{if(confirm('Remove every drawing on '+sym(panes[S.act].coin)+'?'))remove(true)};
for(const k in INDS){const l=el('label'),c=el('input');c.type='checkbox';c.checked=!!S.ind[k];c.onchange=()=>{S.ind={...S.ind,[k]:c.checked};save();panes.forEach(p=>p.build())};l.append(c,INDS[k]);if(k==='ema'||k==='sma'){const t=el('input');t.type='text';t.value=S[k];t.setAttribute('aria-label',INDS[k]+' lengths');t.onchange=()=>{t.value=S[k]=lens(t.value).join(', ')||DEF[k];save();panes.forEach(p=>p.build())};l.append(t)}$('ind').append(l)}
document.addEventListener('pointerdown',e=>{if(!$('indbox').contains(e.target))$('indbox').open=false});
for(const[k,v]of[['all','All'],['fav','Favourites'],...Object.entries(CATN)]){const b=el('button','',v);b.dataset.v=k;b.onclick=()=>{S.cat=k;$('q').value='';save();list();$('rows').scrollTop=0};$('cats').append(b)}
for(const b of document.querySelectorAll('.lh button'))b.onclick=()=>{S.sort=b.dataset.s;save();list()};
$('q').oninput=list;$('q').onkeydown=e=>{if(e.key==='Enter')$('rows').querySelector('.go2')?.click()};
$('openlist').onclick=()=>$('list').classList.add('show');$('closelist').onclick=()=>$('list').classList.remove('show');
for(const k of ['theme','pal','scale']){$(k).value=S[k];$(k).onchange=e=>{S[k]=e.target.value;save();look();panes.forEach(p=>p.build())}}
$('setbtn').onclick=()=>$('settings').showModal();for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close();
addEventListener('keydown',e=>{if(e.target.closest?.('input,select,dialog'))return;if(e.key==='/'){e.preventDefault();$('list').classList.add('show');$('q').focus()}else if(e.key==='Escape'){$('list').classList.remove('show');tool='';pending=picked=null;panes.forEach(p=>p.redraw());toolbar()}else if((e.key==='Delete'||e.key==='Backspace')&&picked)remove()});

/* ---------- start ---------- */
look();
{const[c,t]=location.hash.slice(1).split('/');let k='';try{k=decodeURIComponent(c||'')}catch{}if(k&&/^[\w:]+$/.test(k))S.panes[S.act]={coin:k,tf:Object.hasOwn(TF,t)?t:'15m'}}
listen({type:'allMids'},()=>{});listen({type:'allMids',dex:DEX},()=>{});
connect();list();layout(innerWidth<=820?1:S.n);alertList();
const refresh=()=>loadMarkets().then(()=>panes.forEach(p=>{p.scaleOf=null;p.precision()})).catch(()=>{if(!M.size)$('rows').replaceChildren(el('p','none','Could not load the market list. Trying again.'))});
refresh();setInterval(()=>{if(!document.hidden||!M.size)refresh()},30000);
