const minute=60_000;
const hour=60*minute;
const day=24*hour;
const nws='https://api.weather.gov';
const time=value=>new Date(value).toISOString();
const point=(at,value)=>({at,value});

const grids=new Map();
function weather(id,location,coordinates) {
  return {id,location,title:location+' hourly forecast',desk:'Weather',provider:'National Weather Service',source:'https://www.weather.gov/documentation/services-web-api',unit:'°F',cadence:15*minute,maxAge:8*hour,
    async read(get) {
      if (!grids.has(id)) {
        const forecast=(await get(nws+'/points/'+coordinates)).properties.forecastHourly;
        if (new URL(forecast).origin!==nws) throw Error('Unexpected forecast origin');
        grids.set(id,forecast);
      }
      const {properties}=await get(grids.get(id));
      const periods=properties.periods.filter(row=>row.temperatureUnit==='F'&&Date.parse(row.endTime)>Date.now()).slice(0,24);
      const first=periods[0];
      return {at:time(properties.updateTime??properties.generatedAt),detail:first.shortForecast,
        series:periods.map(row=>point(time(row.startTime),row.temperature)),
        precipitation:first.probabilityOfPrecipitation?.value??null};
    }};
}

const fiscal='https://api.fiscaldata.treasury.gov/services/api/fiscal_service';
function treasury(id,title,desk,source,path,field,scale,unit,filter='') {
  return {id,title,desk,provider:'U.S. Treasury Fiscal Data',source,unit,cadence:hour,maxAge:7*day,
    async read(get) {
      const params=new URLSearchParams({sort:'-record_date','page[size]':id==='cash'?'70':'20'});
      if (filter) params.set('filter',filter);
      const {data}=await get(fiscal+path+'?'+params);
      const items=data.filter(row=>row[field]&&row[field]!=='null').reverse();
      const series=items.map(row=>point(time(row.record_date),Number(row[field])/scale));
      return {at:series.at(-1)?.at,detail:'Treasury record date',series};
    }};
}

export const feeds=[
  weather('nyc','New York City','40.7128,-74.0060'),weather('chi','Chicago','41.8781,-87.6298'),
  weather('mia','Miami','25.7617,-80.1918'),
  treasury('debt','U.S. public debt','Economics','https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/',
    '/v2/accounting/od/debt_to_penny','tot_pub_debt_out_amt',1e12,'T USD'),
  treasury('cash','Treasury cash balance','Financial markets','https://fiscaldata.treasury.gov/datasets/daily-treasury-statement/operating-cash-balance',
    '/v1/accounting/dts/operating_cash_balance','open_today_bal',1000,'B USD','account_type:eq:Treasury General Account (TGA) Opening Balance'),
  {id:'kp',title:'Planetary K-index',desk:'Science',provider:'NOAA Space Weather Prediction Center',source:'https://www.spaceweather.gov/products/planetary-k-index',unit:'Kp',cadence:15*minute,maxAge:8*hour,
    async read(get) {
      const payload=await get('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json');
      const rows=Array.isArray(payload[0])?payload.slice(1).map(row=>({time_tag:row[0],Kp:row[1]})):payload;
      const series=rows.slice(-24).map(row=>point(time(row.time_tag.replace(' ','T').replace(/Z?$/,'Z')),Number(row.Kp??row.kp??row.estimated_kp)));
      return {at:series.at(-1)?.at,detail:'Estimated three-hour planetary index',series};
    }},
  {id:'seismic',title:'Global M4.5+ events',desk:'Science',provider:'U.S. Geological Survey',source:'https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php',unit:'events',cadence:10*minute,maxAge:30*minute,
    async read(get) {
      const payload=await get('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_month.geojson');
      const generated=payload.metadata.generated;
      const end=Math.floor(generated/day)*day;
      const observed=payload.features.filter(row=>row.properties.type==='earthquake').map(row=>row.properties);
      const series=Array.from({length:24},(_,i)=>{
        const begin=end-(24-i)*day;
        return point(time(begin),observed.filter(x=>x.time>=begin&&x.time<begin+day).length);
      });
      const trials=Array.from({length:24},(_,i)=>{
        const begin=end-(27-i)*day;
        return Number(observed.some(x=>x.mag>=5.5&&x.time>=begin&&x.time<begin+day));
      });
      const estimate=decayedOccurrence(trials,.9);
      const baseline=decayedOccurrence(trials,1);
      return {at:time(generated),detail:'Counts by completed UTC day',series,
        study:{at:time(generated),starts:time(end+day),ends:time(end+2*day),estimate,baseline}};
    }}
];

export function decayedOccurrence(outcomes,decay) {
  let hits=1,count=2,weight=1;
  for(let i=outcomes.length-1;i>=0;i--){
    hits+=outcomes[i]*weight;
    count+=weight;
    weight*=decay;
  }
  return hits/count;
}

const snapshots=new Map();
const attempts=new Map();

export async function refreshFeeds(now=Date.now(),request=fetch) {
  const batch=new Map();
  const get=url=>{
    if(!batch.has(url)) batch.set(url,(async()=>{
      const response=await request(url,{signal:AbortSignal.timeout(10_000),credentials:'omit'});
      if(!response.ok) throw Error('Source returned HTTP '+response.status);
      return response.json();
    })());
    return batch.get(url);
  };
  await Promise.all(feeds.map(async feed=>{
    const previous=attempts.get(feed.id);
    if(previous && now-previous.at<(previous.failed?2*minute:feed.cadence)) return;
    attempts.set(feed.id,{at:now,failed:false});
    try {
      const result=await feed.read(get);
      if(!Number.isFinite(Date.parse(result.at))||!result.series.length||result.series.some(x=>!Number.isFinite(x.value))) throw Error('Invalid source data');
      snapshots.set(feed.id,result);
    } catch {
      attempts.set(feed.id,{at:now,failed:true});
    }
  }));
  return feeds.map(({read,...feed})=>{
    const snapshot=snapshots.get(feed.id);
    const status=!snapshot?'Unavailable':attempts.get(feed.id)?.failed||now-Date.parse(snapshot.at)>feed.maxAge?'Delayed':'Fresh';
    return {...feed,...snapshot,status};
  });
}
