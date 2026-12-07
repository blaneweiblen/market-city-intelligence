import {feeds,refreshFeeds} from './feeds.js?v=20261207-odds';
import {desks} from './desks.js';
import {weatherOdds,cashOdds} from './live-odds.js?v=20261207-odds';

const mount=document.querySelector('#main');
const chars={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const h=value=>String(value??'').replace(/[&<>"']/g,char=>chars[char]);
const format=new Intl.DateTimeFormat('en',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'});
const at=value=>Number.isFinite(Date.parse(value))?format.format(new Date(value))+' UTC':'—';
const pct=value=>Number.isFinite(value)?(100*value).toFixed(1)+'%':'—';
const valueOf=row=>row.desk==='Weather'?row.series?.[0]?.value:row.series?.at(-1)?.value;
const number=(n,unit)=>Number.isFinite(n)?new Intl.NumberFormat('en',{maximumFractionDigits:2}).format(n)+(unit==='°F'?'':' ')+unit:'—';
const external=(url,label)=>'<a class="out" href="'+h(url)+'" target="_blank" rel="noopener noreferrer">'+h(label)+'</a>';
const pill=(value,kind='')=>'<span class="tag '+kind+'">'+h(value)+'</span>';
const section=(label,title,body)=>'<section class="panel"><header class="panel-heading"><div><div class="eyebrow">'+label+'</div><h2>'+title+'</h2></div></header>'+body+'</section>';
const heading=(label,title,detail)=>'<header class="pageheading"><div class="eyebrow">'+label+'</div><h1>'+title+'</h1><p>'+detail+'</p></header>';
const summary=(title,body)=>'<div class="empty"><span aria-hidden="true">◎</span><div><strong>'+title+'</strong><p>'+body+'</p></div></div>';
const board=()=>location.hash.slice(1)||'overview';
const titles={overview:'Overview',markets:'Markets',picks:'Research picks',lab:'Research lab',sources:'Sources'};
let sources=feeds.map(row=>({...row,status:'Loading'}));
let chartId='nyc';
let seen=null, weatherReadings=[], weatherChecked=0, marketRows=[];

function plotCard(id) {
  const row=sources.find(source=>source.id===id);
  const choices=sources.map(source=>'<option value="'+h(source.id)+'" '+(source.id===id?'selected':'')+'>'+h(source.title)+'</option>').join('');
  return '<div class="chart-top"><div><span class="chart-name">'+h(row.provider)+'</span><div class="chart-value">'+h(number(valueOf(row),row.unit))+'</div><span class="chart-detail">'+
    h(row.detail??row.status)+'</span></div><label><span class="sr-only">Choose source</span><select id="chart-select">'+choices+'</select></label></div>'+
    '<div class="plot"><canvas id="source-chart" role="img" aria-label="'+h(row.title)+' trend"></canvas></div>'+
    '<div class="chart-footer"><span>'+h(at(row.at))+'</span>'+external(row.source,'Source documentation')+'</div>';
}
function deskCards() {
  return '<div id="desk-results" class="source-grid">'+desks.map(row=>'<article class="source-card desk-card" data-name="'+h(row.name.toLowerCase())+'">'+
    '<h3>'+h(row.name)+'</h3><p>'+h(row.focus)+'</p><div class="sources-links">'+external(row.market,'Open Kalshi')+external(row.href,row.source)+'</div></article>').join('')+'</div>';
}
function currentCards() {
  return '<div class="source-grid">'+sources.map(row=>'<article class="source-card"><div class="pick-head"><span class="eyebrow">'+h(row.desk)+'</span>'+
    pill(row.status,row.status==='Fresh'?'good':row.status==='Loading'?'':'warn')+'</div><h3>'+h(row.title)+'</h3><strong>'+h(number(valueOf(row),row.unit))+
    '</strong><p>'+h(row.provider)+'</p><p>'+h(at(row.at))+'</p><div class="sources-links">'+external(row.source,'Documentation')+'</div></article>').join('')+'</div>';
}
function marketView() {
  return heading('EXCHANGE DIRECTORY','Market explorer','Browse live listings on Kalshi and find the independent sources used to research each category.')+
    section('OFFICIAL MARKET LOOKUP','Inspect a contract',
      '<form id="market-form" class="filters"><label><span>Kalshi market ticker</span><input id="ticker" type="search" maxlength="100" placeholder="Enter an exact ticker" required></label>'+
      '<button class="button" type="submit">Find official data</button></form><div id="market-link" class="market-result">'+external('https://kalshi.com/','Browse all categories on Kalshi')+'</div>')+
    section('COVERAGE','Research desks','<div class="filters"><label><span>Filter desks</span><input id="filter-desks" type="search" placeholder="Weather, sports, energy…"></label></div>'+deskCards());
}
const currentMarkets=()=>marketRows.filter(row=>Date.parse(row.expiresAt)>Date.now());
const cents=value=>number(value*100,'¢');
function marketPicks() {
  const active=currentMarkets();
  return active.length?'<div class="pick-grid">'+active.map(row=>'<article class="pick"><div class="pick-head">'+
    pill(row.tier,row.tier==='Independently validated'?'good':'warn')+pill(row.side)+'</div><h3>'+h(row.title)+'</h3><div class="pick-meta">'+
    h(row.category)+' · '+h(row.ticker)+' · quote '+h(at(row.quoteAt))+'</div><dl class="pick-stats"><div><dt>Quoted ask</dt><dd>'+h(cents(row.price))+
    '</dd></div><div><dt>Independent fair odds</dt><dd>'+pct(row.fair)+'</dd></div><div><dt>Conservative stressed edge</dt><dd>'+h(cents(row.stressEdge))+
    '</dd></div></dl><p class="pick-meta">Estimated fee '+h(cents(row.fee))+' · '+h(row.depth)+' displayed · model range '+pct(row.low)+'–'+pct(row.high)+
    '</p><div class="sources-links">'+external(row.marketUrl,'Official market')+row.sources.map(source=>external(source.url,source.label)).join('')+'</div></article>').join('')+'</div>':
    summary('No market-specific picks are available','Live quote display on this site requires redistribution rights. Use Market Explorer to view live prices on Kalshi.')+
    '<div class="market-result"><a class="button accent" href="#markets">Explore official markets</a></div>';
}
function picksView() {
  return heading('MARKET-SPECIFIC RESEARCH','Research picks','Paper research with an exact contract match, price, source and stated uncertainty.')+
    section('CURRENT STATUS','Kalshi recommendations',marketPicks())+
    section('EVIDENCE TIERS','How ideas are classified','<dl class="provenance levels"><div><dt>Exploratory</dt><dd>Mapped idea with timestamped evidence and prospective validation pending.</dd></div><div><dt>High probability</dt><dd>High estimated outcome probability. Expected value depends on the executable price.</dd></div><div><dt>Potential positive EV</dt><dd>Price and fees fit inside a conservative probability bound under stated assumptions.</dd></div><div><dt>Independently validated</dt><dd>Separate forecast and later-quote economic cohorts meet prespecified criteria.</dd></div></dl>');
}
function liveWeather() {
  return weatherReadings.length?'<div class="source-grid">'+weatherReadings.map(row=>'<article class="source-card"><h3>'+h(row.city)+'</h3><p>'+
    'Hourly model maximum reaches '+h(row.threshold)+'°F on '+h(row.target)+' · '+h(row.timezone)+'</p><strong>'+pct(row.probability)+'</strong><p>'+
    row.members+' NOAA GFS ensemble members</p></article>').join('')+'</div>':
    summary('Weather ensemble pending','The current ensemble calculation becomes available when the publisher returns complete paths.');
}
function liveEconomics() {
  const cash=cashOdds(sources.find(row=>row.id==='cash'));
  return cash?'<div class="lab-body"><p>Estimated chance that the next published Treasury operating opening cash balance exceeds the most recent '+h(number(cash.strike,'B USD'))+
    ' reading.</p><div class="lab-stats"><span>Model estimate <strong>'+pct(cash.probability)+'</strong></span><span>Last dated record <strong>'+h(at(cash.asOf))+
    '</strong></span><span>Prequential errors <strong>'+cash.residualCount+'</strong></span></div><p>Exploratory estimate from published Treasury history. No verified contract mapping or point-in-time revision archive.</p></div>':
    summary('Treasury history pending','The model needs a sufficient series of dated releases.');
}
function researchView() {
  const study=sources.find(x=>x.id==='seismic')?.study;
  const background='<div class="lab-body"><p>Market City compares independent forecasts against a market midpoint and an external baseline. The paper protocol evaluates later quoted depth, fees, adverse price moves and capital carry on separate dates.</p><p>Source contributions are measured on matched outcomes. Historical archive results and prospective paper evidence carry different labels.</p></div>';
  return heading('METHODS & EVIDENCE','Research laboratory','Forecast scoring, source provenance and paper economics.')+
    section('ATMOSPHERIC MODELS','Weather threshold probabilities',liveWeather()+
      '<div class="lab-body"><p>Each model trajectory is evaluated over its complete hourly window. The resulting member frequency is uncalibrated and concerns a forecast grid point.</p>'+
      external('https://open-meteo.com/en/docs/ensemble-api','NOAA GFS ensemble via Open-Meteo')+'</div>')+
    section('MACRO FORECASTS','Treasury cash balance model',liveEconomics())+
    section('FRAMEWORK','Testing for incremental value',background)+
    section('OPEN-DATA MODEL','Global seismic occurrence',study?'<div class="lab-body"><p>Chance of at least one M5.5+ earthquake worldwide during the next UTC calendar day, starting '+h(at(study.starts))+'.</p>'+
      '<div class="lab-stats"><span>Recency-weighted model <strong>'+pct(study.estimate)+'</strong></span><span>Equal-weight control <strong>'+pct(study.baseline)+'</strong></span><span>Catalog timestamp <strong>'+h(at(study.at))+'</strong></span></div>'+
      '<p>Exploratory independent forecast. Contract matching and prospective economic qualification are pending.</p>'+external('https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php','USGS catalog documentation')+'</div>':
      summary('Waiting for the USGS catalog','The model becomes available after the source returns a valid snapshot.'))+
    section('RESEARCH LINEAGE','Decisions carried forward','<div class="lab-body"><p><strong>MIDAS</strong> distinguishes listing coverage, exact settlement-source parity and executable liquidity.</p><p><strong>OMNISCIENCE and ORACLE</strong> separate native settlement forecasts, incremental forecasting value, and after-cost results.</p><p><strong>DARWIN and SINGULARITY</strong> distinguish exposed archive runs from fixed prospective experiments.</p></div>');
}
function sourcesView() {
  return heading('PROVENANCE','Data sources','Readings refresh from the original publishers while the page is open. Source timestamps describe the evidence, and the status reflects each feed’s cadence.')+
    section('LIVE INDEPENDENT OBSERVATIONS','Source health',currentCards())+
    section('EXCHANGE ACCESS','Public endpoints and reuse','<div class="lab-body"><p>Series, events, markets, REST order books, public trades and historical market records are documented as public access. A signed connection is required for live exchange WebSockets. Account, orders and private execution endpoints require authorization.</p><p>The developer agreement restricts collection and redistribution separately from API authentication. The public site links directly to the exchange where viewers can consult the original records.</p><div class="sources-links">'+
    external('https://docs.kalshi.com/getting_started/quick_start_market_data','Market API documentation')+external('https://docs.kalshi.com/getting_started/historical_data','Historical market data')+
    external('https://kalshi-public-docs.s3.amazonaws.com/Kalshi-Developer-Agreement.pdf','Developer Agreement')+'</div></div>');
}
function overview() {
  return '<section class="hero"><div class="hero-pattern" aria-hidden="true"></div><div class="hero-copy"><div class="eyebrow hero-kicker"><span></span> INDEPENDENT EVENT RESEARCH</div>'+
    '<h1>Market City<span>.</span><br>Intelligence</h1><p>Follow the evidence behind event markets. Explore official listings, independent sources, and prospective research.</p>'+
    '<div class="hero-actions"><a class="button accent" href="#markets">Explore markets</a><a class="button" href="#picks">Research picks</a></div></div></section>'+
    '<div class="metrics"><a class="metric" href="#markets"><div>Research desks</div><strong>'+desks.length+'</strong><small>Cross-category source guide</small></a>'+
    '<a class="metric" href="#sources"><div>Fresh independent feeds</div><strong>'+sources.filter(row=>row.status==='Fresh').length+'<small> / '+feeds.length+'</small></strong><small>Direct from source publishers</small></a>'+
    '<a class="metric" href="#picks"><div>Qualifying picks</div><strong>'+currentMarkets().length+'</strong><small>Licensed and within quote window</small></a>'+
    '<a class="metric" href="#lab"><div>Forecast evaluations</div><strong>3</strong><small>Independent research lanes</small></a></div>'+
    '<div class="dashgrid">'+section('SOURCE MONITOR','Independent indicators',plotCard(chartId))+
    section('MARKET ACCESS','Official listings','<div class="lab-body"><p>Open Kalshi for current prices, contract rules and settlement. The Market Explorer links market categories and supporting public sources.</p>'+
    '<div class="hero-actions"><a class="button" href="#markets">Open explorer</a>'+external('https://kalshi.com/','Open Kalshi')+'</div></div>')+'</div>';
}
function updateTop() {
  const healthy=sources.filter(row=>row.status==='Fresh').length;
  document.querySelector('#health').innerHTML='<span class="dot '+(healthy?'':'muted')+'"></span> '+(seen?healthy+' feeds fresh':'Loading feeds');
  document.querySelector('#tape').innerHTML=sources.filter(x=>x.desk!=='Science').map(row=>'<a href="#sources"><span class="tape-name">'+h(row.title)+'</span><strong>'+h(number(valueOf(row),row.unit))+'</strong></a>').join('');
}
function drawChart() {
  const canvas=document.querySelector('#source-chart');
  const data=sources.find(row=>row.id===chartId)?.series;
  if(!canvas||!data?.length) return;
  const width=canvas.clientWidth,height=canvas.clientHeight,scale=Math.min(2,devicePixelRatio);
  if(!width||!height) return;
  canvas.width=width*scale;canvas.height=height*scale;
  const c=canvas.getContext('2d');
  c.scale(scale,scale);
  const values=data.map(point=>point.value),lo=Math.min(...values),hi=Math.max(...values);
  const padding=Math.max(.01,(hi-lo)*.15);
  const px=i=>10+i*(width-56)/Math.max(1,data.length-1);
  const py=value=>12+(hi+padding-value)/(hi-lo+2*padding)*(height-30);
  c.font='11px Consolas,monospace';
  for(let i=0;i<5;i++){
    const y=12+i*(height-30)/4;
    c.strokeStyle='#2a333e';c.beginPath();c.moveTo(10,y);c.lineTo(width-45,y);c.stroke();
    c.fillStyle='#a2adbc';c.fillText((hi+padding-i*(hi-lo+2*padding)/4).toPrecision(4),width-41,y+4);
  }
  c.beginPath();
  values.forEach((point,i)=>i?c.lineTo(px(i),py(point)):c.moveTo(px(i),py(point)));
  c.strokeStyle='#72efbe';c.lineWidth=2;c.stroke();
}
function render() {
  const page=board(),views={overview,markets:marketView,picks:picksView,lab:researchView,sources:sourcesView};
  const links=document.querySelectorAll('.mast nav a');
  links.forEach(a=>a.toggleAttribute('aria-current',a.hash==='#'+page));
  document.title='Market City Intelligence · '+(titles[page]??titles.overview);
  mount.innerHTML=(Object.hasOwn(views,page)?views[page]:overview)();
  drawChart();
}
window.addEventListener('hashchange',()=>{render();mount.focus({preventScroll:true});window.scrollTo(0,0);});
window.addEventListener('resize',drawChart);
document.addEventListener('change',event=>{if(event.target.id==='chart-select'){chartId=event.target.value;render();document.querySelector('#chart-select')?.focus();}});
document.addEventListener('input',event=>{
  if(event.target.id==='filter-desks') for(const row of document.querySelectorAll('[data-name]')) row.hidden=!row.dataset.name.includes(event.target.value.trim().toLowerCase());
});
document.addEventListener('submit',event=>{
  if(event.target.id!=='market-form') return;
  event.preventDefault();
  const ticker=document.querySelector('#ticker').value.trim().toUpperCase();
  const target=document.querySelector('#market-link');
  if(!/^[A-Z0-9][A-Z0-9_.:-]{0,99}$/.test(ticker)){target.textContent='Enter a valid market ticker.';return;}
  const base='https://external-api.kalshi.com/trade-api/v2/';
  const contract=encodeURIComponent(ticker);
  target.innerHTML='<p><strong>'+h(ticker)+'</strong></p><div class="sources-links">'+
    external(base+'markets/'+contract,'Current market and status')+
    external(base+'markets/'+contract+'/orderbook','Current order book')+
    external(base+'markets/trades?'+new URLSearchParams({ticker,limit:'20'}),'Recent public trades')+
    external(base+'historical/markets/'+contract,'Historical market and result')+'</div>';
});
async function refreshWeather() {
  if(Date.now()-weatherChecked<60*60_000) return;
  weatherChecked=Date.now();
  try {
    weatherReadings=await weatherOdds();
    if(board()==='lab') render();
  }catch { weatherChecked=Date.now()-55*60_000; }
}
async function refreshMarketFeed() {
  try {
    const response=await fetch('./research-feed.json',{credentials:'omit',cache:'no-cache',signal:AbortSignal.timeout(5000)});
    if (!response.ok) return;
    const data=await response.json();
    if(data.schema===1&&Array.isArray(data.rows)) marketRows=data.rows;
    if(board()==='picks') render();
  } catch {
    // An expired snapshot is excluded even if the host is temporarily unavailable.
  }
}
async function refresh() {
  if(document.hidden) return;
  void refreshWeather();
  void refreshMarketFeed();
  sources=await refreshFeeds();
  seen=Date.now();
  updateTop();
  if(board()!=='markets'&&document.activeElement?.id!=='chart-select') render();
}
render();
void refresh();
setInterval(refresh,60_000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden) void refresh();});
