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
const external=(url,label)=>typeof url==='string'&&url.startsWith('https://')?'<a class="out" href="'+h(url)+'" target="_blank" rel="noopener noreferrer">'+h(label)+'</a>':'';
const pill=(value,kind='')=>'<span class="tag '+kind+'">'+h(value)+'</span>';
const section=(label,title,body)=>'<section class="panel"><header class="panel-heading"><div><div class="eyebrow">'+label+'</div><h2>'+title+'</h2></div></header>'+body+'</section>';
const heading=(label,title,detail)=>'<header class="pageheading"><div class="eyebrow">'+label+'</div><h1>'+title+'</h1><p>'+detail+'</p></header>';
const summary=(title,body)=>'<div class="empty"><span aria-hidden="true">◎</span><div><strong>'+title+'</strong><p>'+body+'</p></div></div>';
const board=()=>({overview:'picks',markets:'odds'}[location.hash.slice(1)]??(location.hash.slice(1)||'picks'));
const titles={picks:'Top picks',categories:'Categories',odds:'Live odds',history:'Historical results',lab:'Advanced research',sources:'Sources'};
let sources=feeds.map(row=>({...row,status:'Loading'}));
let chartId='nyc';
let weatherReadings=[], weatherChecked=0, category='All', tier='All', feed=null, feedError=false, fetchingFeed=false;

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
const cents=value=>Number.isFinite(value)?new Intl.NumberFormat('en',{maximumFractionDigits:2}).format(value*100)+'¢':'—';
const currentMarkets=()=>feed?.rows?.filter(row=>Date.parse(row.expiresAt)>Date.now())??[];
const names=[...desks.map(row=>row.name),'Energy and commodities','World events','Mentions','Elections','Multivariate'];
function categoryFor(value) {
  const label=String(value??'');
  if(/prop/i.test(label)) return 'Sports player props';
  if(/sport/i.test(label)) return 'Sports game lines';
  if(/crypto/i.test(label)) return 'Cryptocurrency';
  if(/climate|weather/i.test(label)) return 'Weather';
  if(/econom/i.test(label)) return 'Economics';
  if(/politic/i.test(label)) return 'Politics';
  if(/financ/i.test(label)) return 'Financial markets';
  if(/multivariate|combo/i.test(label)) return 'Multivariate';
  if(/world|international/i.test(label)) return 'World events';
  if(/compan/i.test(label)) return 'Business';
  if(/energy|commodit/i.test(label)) return 'Energy';
  return label||'Other markets';
}
function timeLeft(stamp) {
  const minutes=Math.max(0,Math.floor((Date.parse(stamp)-Date.now())/60000));
  if(!Number.isFinite(minutes)) return '';
  if(minutes<1) return 'Under 1 minute left';
  if(minutes<60) return minutes+'m left';
  if(minutes<1440) return Math.floor(minutes/60)+'h '+minutes%60+'m left';
  return Math.floor(minutes/1440)+'d '+Math.floor(minutes%1440/60)+'h left';
}
function statusLine() {
  const timestamp=feed?.generatedAt;
  const state=!feed?'Checking feed':feedError?'Feed refresh failed':feed.coverage?.state==='connected'?'Market feed connected':'Market feed unavailable';
  const fresh=feed?.coverage?.state==='connected'&&!feedError&&Date.now()-Date.parse(timestamp)<360000;
  return '<div class="pick-status"><span class="dot '+(fresh?'':'muted')+'"></span><strong>'+h(state)+'</strong>'+
    (timestamp?'<span>Last update '+h(at(timestamp))+'</span>':'')+'</div>';
}
function filterChoices() {
  const options=['All',...new Set([...names,...currentMarkets().map(row=>categoryFor(row.category))])];
  const quick=['All','Sports game lines','Sports player props','Cryptocurrency','Weather','Economics'];
  return '<div class="pick-filters"><div class="quick-filters" aria-label="Popular categories">'+quick.map(item=>
    '<button type="button" class="filter-chip" data-choose="'+h(item)+'" aria-pressed="'+(item===category)+'">'+h(item==='Sports game lines'?'Sports':item==='Sports player props'?'Player props':item==='Cryptocurrency'?'Crypto':item)+'</button>').join('')+
    '</div><div class="filter-selects"><label>Category<select id="pick-category">'+options.map(item=>'<option'+(category===item?' selected':'')+'>'+h(item)+'</option>').join('')+
    '</select></label><label>Evidence<select id="pick-tier">'+['All','Independently validated','Exploratory'].map(item=>
      '<option'+(tier===item?' selected':'')+'>'+h(item)+'</option>').join('')+'</select></label></div></div>';
}
function marketPicks() {
  const active=currentMarkets().filter(row=>(category==='All'||categoryFor(row.category)===category)&&(tier==='All'||row.tier===tier));
  if(!active.length){
    const available=feed?.coverage?.state==='connected';
    const text=!feed?'Checking for current research ideas.':!available?
      'The site is waiting for a market-data source cleared for public display. You can still browse official markets and prices.':
      feedError?'The latest refresh failed and older quotes have expired.':'No fresh ideas meet the evidence and pricing criteria for this view.';
    return '<div class="picks-empty"><div class="empty-mark" aria-hidden="true">◎</div><h2>'+(feed?'No qualifying picks'+(category==='All'?'':' in '+h(category)):'Checking for picks')+
      '</h2><p>'+text+'</p><a class="button accent" href="#odds">See live odds</a></div>';
  }
  return '<div class="pick-grid public-picks">'+active.map(row=>'<article class="pick public-pick"><div class="pick-head">'+
    pill(row.tier,row.tier==='Independently validated'?'good':'warn')+'<span class="pick-countdown" data-close="'+h(row.closeAt)+'">'+h(timeLeft(row.closeAt))+
    '</span></div><div class="pick-identity"><h2>'+h(row.title)+'</h2><span class="side '+(row.side==='YES'?'yes':'no')+'">'+h(row.side)+'</span></div>'+
    '<p class="pick-meta">'+h(categoryFor(row.category))+' · '+h(row.ticker)+'</p><dl class="pick-stats public-stats"><div><dt>Current ask</dt><dd>'+cents(row.price)+
    '</dd></div><div><dt>Our odds</dt><dd>'+pct(row.fair)+'</dd></div><div><dt>After-fee edge</dt><dd>'+cents(row.edge)+
    '</dd></div><div><dt>Max entry</dt><dd>'+cents(row.maxPrice)+'</dd></div></dl>'+
    '<p class="pick-why">'+h(row.explanation)+'</p><p class="pick-meta">Confidence: '+h(row.confidence)+' · '+h(row.evidenceCount)+
    ' evidence groups · '+h(row.depth)+' shown at '+h(at(row.quoteAt))+'</p><details><summary>Source evidence</summary><div class="sources-links">'+
    row.sources.map(source=>external(source.url,source.label)).join('')+'</div></details>'+
    '<a class="button accent inspect-market" href="'+h(row.marketUrl?.startsWith('https://kalshi.com/')?row.marketUrl:'https://kalshi.com/')+'" target="_blank" rel="noopener noreferrer">Inspect market</a></article>').join('')+'</div>';
}
function picksView() {
  return '<div class="picks-wrap">'+heading('MARKET CITY INTELLIGENCE','Top picks','Independent odds and the price we’d consider. Paper research only.')+
    statusLine()+filterChoices()+'<div id="pick-list">'+marketPicks()+'</div></div>';
}
function categoriesView() {
  return heading('MARKET BROWSER','Categories','Find research ideas by market type.')+
    '<div class="source-grid category-grid">'+[...new Set([...names,...currentMarkets().map(row=>categoryFor(row.category))])].map(name=>'<button class="source-card category-button" type="button" data-category-page="'+h(name)+
    '"><strong>'+h(name)+'</strong><small>'+currentMarkets().filter(row=>categoryFor(row.category)===name).length+' current ideas</small></button>').join('')+'</div>';
}
function historyView() {
  const records=feed?.history??[];
  const totals=feed?.summary;
  const aggregate=totals?.settled?'<div class="metrics history-metrics"><div class="metric"><div>Settled</div><strong>'+h(totals.settled)+
    '</strong></div><div class="metric"><div>Wins</div><strong>'+h(totals.wins)+'</strong></div><div class="metric"><div>Losses</div><strong>'+
    h(totals.losses??totals.settled-totals.wins)+'</strong></div><div class="metric"><div>Paper net</div><strong>$'+h(totals.net.toFixed(2))+'</strong></div></div>':'';
  return heading('PAPER RESEARCH','Historical results','Official outcomes and hypothetical after-fee results for recorded picks.')+aggregate+
    section('SETTLED MARKET PICKS','Results',records.length?'<div class="source-grid">'+records.map(row=>'<article class="source-card"><h3>'+
      h(row.title)+'</h3><p>Suggested '+h(row.side)+' · Settled '+h(row.result)+' · '+h(at(row.settledAt))+'</p><strong>'+
      h((row.net<0?'−$':'$')+Math.abs(row.net).toFixed(2))+'</strong></article>').join('')+'</div>':
      summary('No settled public records','Recorded results will include losing as well as winning ideas.'));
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
  const page=board(),views={picks:picksView,categories:categoriesView,odds:marketView,history:historyView,lab:researchView,sources:sourcesView};
  const links=document.querySelectorAll('.mast nav a');
  links.forEach(a=>a.toggleAttribute('aria-current',a.hash==='#'+page));
  document.title='Market City Intelligence · '+(titles[page]??titles.picks);
  mount.innerHTML=(Object.hasOwn(views,page)?views[page]:picksView)();
  drawChart();
}
window.addEventListener('hashchange',()=>{render();mount.focus({preventScroll:true});window.scrollTo(0,0);});
window.addEventListener('resize',drawChart);
document.addEventListener('change',event=>{
  const id=event.target.id;
  if(id==='chart-select') chartId=event.target.value;
  else if(id==='pick-category') category=event.target.value;
  else if(id==='pick-tier') tier=event.target.value;
  else return;
  render();
  document.getElementById(id)?.focus();
});
document.addEventListener('click',event=>{
  const choice=event.target.closest('[data-choose],[data-category-page]');
  if(!choice) return;
  category=choice.dataset.choose??choice.dataset.categoryPage;
  if(choice.dataset.categoryPage) location.hash='#picks';
  else {render();document.querySelector('[aria-pressed="true"]')?.focus();}
});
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
const relay='https://api.github.com/repos/blaneweiblen/market-city-intelligence/contents/research-feed.json?ref=feed-data';
async function refreshMarketFeed() {
  if(fetchingFeed||document.hidden) return;
  fetchingFeed=true;
  try {
    const response=await fetch(relay,{headers:{Accept:'application/vnd.github.raw+json'},credentials:'omit',cache:'no-cache',signal:AbortSignal.timeout(6000)});
    if(!response.ok) throw Error('Unavailable');
    const next=await response.json();
    if(next.schema!==1||!Array.isArray(next.rows)) throw Error('Unexpected format');
    feed=next;feedError=false;
  } catch {
    feedError=true;
  } finally {
    fetchingFeed=false;
    if(['picks','history','categories'].includes(board())) render();
  }
}
async function refreshAdvanced() {
  if(document.hidden||!['lab','sources'].includes(board())) return;
  if(board()==='lab') void refreshWeather();
  sources=await refreshFeeds();
  if(['lab','sources'].includes(board())) render();
}
window.addEventListener('hashchange',()=>void refreshAdvanced());
render();
void refreshMarketFeed();
void refreshAdvanced();
setInterval(refreshMarketFeed,90000);
setInterval(refreshAdvanced,60000);
setInterval(()=>{
  const pickList=document.querySelector('#pick-list');
  if(pickList&&pickList.querySelectorAll('.public-pick').length!==currentMarkets().filter(row=>
    (category==='All'||categoryFor(row.category)===category)&&(tier==='All'||row.tier===tier)).length) pickList.innerHTML=marketPicks();
  for(const node of document.querySelectorAll('[data-close]')) node.textContent=timeLeft(node.dataset.close);
},10000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden) void refreshAdvanced();});
