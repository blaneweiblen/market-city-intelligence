import {calculateOdds} from './odds.js';

const cities=['New York City','Chicago','Miami'];
const source='https://ensemble-api.open-meteo.com/v1/ensemble';

export async function weatherOdds(request=fetch,thresholds=[40,40,80]) {
  const query=new URLSearchParams({
    latitude:'40.7128,41.8781,25.7617',longitude:'-74.0060,-87.6298,-80.1918',
    hourly:'temperature_2m',models:'gfs_seamless',forecast_days:'2',timezone:'auto',temperature_unit:'fahrenheit'
  });
  const response=await request(source+'?'+query,{credentials:'omit',signal:AbortSignal.timeout(10_000)});
  if(!response.ok) throw new Error('Ensemble source unavailable');
  const batch=await response.json();
  if(!Array.isArray(batch)||batch.length!==cities.length) throw new Error('Unexpected location response');
  return batch.map(({hourly,timezone},i)=>{
    const target=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,day:'2-digit',month:'2-digit',year:'numeric'})
      .format(new Date(Date.now()+24*60*60*1000));
    const dates=[...new Set(hourly.time.map(x=>x.slice(0,10)))];
    if(dates.length!==2||!dates.includes(target)) throw new Error('Forecast lacks next local day');
    const indices=hourly.time.flatMap((x,index)=>x.startsWith(target)?[index]:[]);
    if(indices.length<23||indices.length>25) throw new Error('Incomplete day');
    const paths=Object.entries(hourly).filter(([key])=>/^temperature_2m_member\d+$/.test(key))
      .map(([,values])=>indices.map(index=>values[index])).filter(path=>path.every(Number.isFinite));
    const threshold=thresholds[i];
    const output=calculateOdds({engine:'weather',settle:{op:'gte',value:threshold},windows:[{paths}],stat:'max'});
    return {city:cities[i],timezone,target,threshold,members:paths.length,...output};
  });
}
export function cashOdds(feed) {
  const values=feed?.series?.map(row=>row.value);
  if(!values||values.length<28) return null;
  const strike=values.at(-1);
  const output=calculateOdds({engine:'economics',settle:{op:'gt',value:strike},values,horizon:1});
  return {...output,strike,asOf:feed.at,releases:values.length};
}
