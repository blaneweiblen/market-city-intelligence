const finite=Number.isFinite;
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const sum=items=>items.reduce((a,b)=>a+b,0);
const mean=items=>sum(items)/items.length;
const clamp=(p,lo,hi)=>Math.max(lo,Math.min(hi,p));

export const engines=Object.freeze({
  weather:{id:'weather-trajectory-v1',title:'Weather ensemble trajectories'},
  sports:{id:'sports-possession-v1',title:'Sports score and player simulation'},
  crypto:{id:'crypto-fixing-v1',title:'Crypto arithmetic settlement'},
  economics:{id:'economics-vintage-v1',title:'Economic release forecasting'}
});
function check(condition,message) {
  if(!condition) throw new RangeError(message);
}
function rule(settle) {
  check(settle&&['gte','gt','lt','lte','range'].includes(settle.op)&&finite(settle.value),'Unsupported settlement comparator');
  if(settle.op==='range') check(finite(settle.upper)&&settle.upper>settle.value,'Invalid interval');
  const {op,value,upper}=settle;
  return x=>op==='gte'?x>=value:op==='gt'?x>value:op==='lt'?x<value:op==='lte'?x<=value:x>=value&&x<upper;
}
// Describes sampling sensitivity only. Correlated members and calibration error can make it optimistic.
function readout(p,n,extra={}) {
  const denom=1+3.8416/n,mid=(p+1.9208/n)/denom;
  const radius=1.96*Math.sqrt(p*(1-p)/n+.9604/n**2)/denom;
  return {probability:p,sampleLow:clamp(mid-radius,0,1),sampleHigh:clamp(mid+radius,0,1),...extra};
}
function ensemble(input,accept) {
  check(Array.isArray(input.windows)&&input.windows.length>0&&input.windows.length<=30,'Missing ensemble cycles');
  const reducers={max:values=>Math.max(...values),min:values=>Math.min(...values),mean,
    total:sum,last:values=>values.at(-1)};
  check(Object.hasOwn(reducers,input.stat),'Unsupported trajectory statistic');
  const reduce=reducers[input.stat];
  const estimates=input.windows.map(({paths,weights})=>{
    check(Array.isArray(paths)&&paths.length>=2&&paths.length<=1000&&Array.isArray(paths[0]),'Missing ensemble paths');
    const length=paths[0].length;
    check(length>0&&length<=400&&paths.every(path=>Array.isArray(path)&&path.length===length&&path.every(finite)),'Missing or misaligned ensemble observations');
    const w=weights??paths.map(()=>1);
    check(Array.isArray(w)&&w.length===paths.length&&w.every(weight=>finite(weight)&&weight>=0)&&sum(w)>0,'Invalid ensemble weights');
    const total=sum(w);
    const p=sum(paths.map((path,i)=>Number(accept(reduce(path)))*w[i]))/total;
    return {p,n:total**2/sum(w.map(v=>v*v))};
  });
  const latest=estimates.at(-1);
  return readout(latest.p,latest.n,{cycleLow:Math.min(...estimates.map(x=>x.p)),cycleHigh:Math.max(...estimates.map(x=>x.p)),effectiveMembers:latest.n});
}
function generator(seed) {
  let state=seed>>>0;
  return ()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)+.5)/4294967296;
}
const normal=rng=>Math.sqrt(-2*Math.log(rng()))*Math.cos(2*Math.PI*rng());
function poisson(lambda,rng) {
  // Poisson arrivals summed over bounded intensity blocks.
  let draws=0;
  for(let remaining=lambda;remaining>0;remaining-=24) {
    const limit=Math.exp(-Math.min(remaining,24));
    let product=rng();
    while(product>limit) { draws++;product*=rng(); }
  }
  return draws;
}
function sports(input,accept) {
  const {homeRate,awayRate,pace,remaining,paceSigma,target,seed=22,draws=8000}=input;
  check(['difference','total','player'].includes(target)&&[homeRate,awayRate,pace,remaining,paceSigma].every(finite)&&
    homeRate>=0&&homeRate<=5&&awayRate>=0&&awayRate<=5&&pace>0&&pace<=200&&remaining>=0&&remaining<=1&&
    paceSigma>=0&&paceSigma<=.6&&integer(draws,500,30000)&&integer(seed,0,2**32-1),'Invalid sports parameters');
  const {homeAlready=0,awayAlready=0,already=0,available,role,playerRate,nonPlay}=input;
  check([homeAlready,awayAlready,already].every(x=>finite(x)&&x>=0),'Invalid observed scores');
  if(target==='player') check([available,role,playerRate].every(finite)&&available>=0&&available<=1&&role>=0&&role<=1&&playerRate>=0&&playerRate<=5&&['no','void'].includes(nonPlay),'Missing player participation or settlement rule');
  const rng=generator(seed);
  let yes=0,valid=0,voids=0;
  for(let i=0;i<draws;i++) {
    const common=pace*remaining*Math.exp(paceSigma*normal(rng)-paceSigma**2/2);
    let value;
    if(target==='player'){
      if(rng()>=available) {
        if(nonPlay==='void'){voids++;continue;}
        valid++;
        continue;
      } else value=already+poisson(common*role*playerRate,rng);
    } else {
      const home=homeAlready+poisson(common*homeRate,rng),away=awayAlready+poisson(common*awayRate,rng);
      value=target==='total'?home+away:home-away;
    }
    yes+=Number(accept(value));
    valid++;
  }
  check(valid>0,'No valid simulations after voids');
  return readout(yes/valid,valid,{simulations:draws,voidProbability:voids/draws});
}
function cdf(x) {
  const z=Math.abs(x),t=1/(1+.2316419*z);
  const s=Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return x>=0?1-s:s;
}
function scaled(value) {
  check(finite(value)&&Math.abs(value)<1e9&&Number(value.toFixed(8))===value,'Fixing exceeds supported decimal precision');
  return BigInt(value.toFixed(8).replace('.',''));
}
function fixing(input,accept) {
  const {known,sampleCount,last,stepSigma,stepDrift=0,quantum,settle}=input;
  check(integer(sampleCount,1,10000)&&Array.isArray(known)&&known.length<=sampleCount&&known.every(x=>finite(x)&&x>=0)&&
    finite(last)&&last>=0&&finite(stepSigma)&&stepSigma>=0&&finite(stepDrift)&&
    (quantum===undefined||(finite(quantum)&&quantum>=1e-8&&quantum<=1)),'Invalid fixing observations or innovation scale');
  const n=sampleCount-known.length;
  const fixingMean=(sum(known)+n*last+stepDrift*n*(n+1)/2)/sampleCount;
  const variance=stepSigma**2*n*(n+1)*(2*n+1)/(6*sampleCount**2);
  if(quantum) check([settle.value,settle.upper].filter(x=>x!==undefined).every(x=>Math.abs(x/quantum-Math.round(x/quantum))<1e-6),'Strike is off the settlement grid');
  if(variance===0) {
    let observed=fixingMean;
    if(quantum&&n===0){
      const tick=scaled(quantum),size=BigInt(sampleCount)*tick;
      const total=known.reduce((value,item)=>value+scaled(item),0n);
      observed=Number(((2n*total+size)/(2n*size))*tick)/1e8;
    }else if(quantum) observed=Number((Math.floor(fixingMean/quantum+.5)*quantum).toFixed(8));
    return {probability:Number(accept(observed)),fixingMean,variance};
  }
  const half=(quantum??0)/2;
  const below=x=>cdf((x-fixingMean)/Math.sqrt(variance));
  const {op,value,upper}=settle;
  const probability=op==='range'?below(upper-half)-below(value-half):
    op==='gte'?1-below(value-half):op==='gt'?1-below(value+half):
      op==='lte'?below(value+half):below(value-half);
  return {probability:clamp(probability,0,1),fixingMean,variance};
}
function rollingFit(values,horizon) {
  const diffs=values.slice(1).map((x,i)=>x-values[i]);
  const drift=mean(diffs);
  const centered=diffs.map(x=>x-drift);
  const energy=sum(centered.slice(0,-1).map(x=>x*x));
  const lag=energy?clamp(sum(centered.slice(1).map((x,i)=>x*centered[i]))/(1.5*energy),-.8,.8):0;
  let level=values.at(-1),residual=centered.at(-1);
  for(let i=0;i<horizon;i++){residual*=lag;level+=drift+residual;}
  return level;
}
function economic(input,accept) {
  const {values,horizon=1,window=40}=input;
  check(Array.isArray(values)&&values.length>=28&&values.length<=1000&&values.every(finite)&&
    integer(horizon,1,4)&&integer(window,8,120),'Insufficient or invalid chronological release history');
  const errors=[];
  for(let cut=12;cut<=values.length-horizon;cut+=horizon){
    const train=values.slice(Math.max(0,cut-window),cut);
    errors.push(values[cut+horizon-1]-rollingFit(train,horizon));
  }
  check(errors.length>=6,'Insufficient prequential errors for this horizon');
  const center=rollingFit(values.slice(-window),horizon);
  const wins=errors.filter(error=>accept(center+error)).length;
  return readout((wins+.5)/(errors.length+1),errors.length,{center,residualCount:errors.length,horizon});
}

export function calculateOdds(input) {
  const accept=rule(input?.settle);
  let output;
  switch(input.engine){
    case 'weather':output=ensemble(input,accept);break;
    case 'sports':output=sports(input,accept);break;
    case 'crypto':output=fixing(input,accept);break;
    case 'economics':output=economic(input,accept);break;
    default:throw new RangeError('No probability engine supports this category');
  }
  check(finite(output.probability)&&output.probability>=0&&output.probability<=1,'Invalid model output');
  return {model:engines[input.engine].id,...output};
}
