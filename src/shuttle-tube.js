const cleanText=(value,maxLength)=>String(value||'').trim().slice(0,maxLength);
const clamp=(value,min,max)=>Math.min(max,Math.max(min,Math.round(Number(value)||0)));
const validStatus=value=>['pending','active','finished','deleted'].includes(value)?value:'';

export function shuttleUnitPrice(tubePrice=0){
  return Math.max(0,Number(tubePrice)||0)/12;
}

export function shuttleShareCost(tubePrice=0,usedShuttles=0,playerCount=0){
  const players=Math.max(0,Math.round(Number(playerCount)||0));
  if(!players)return 0;
  return Math.max(0,Number(usedShuttles)||0)*shuttleUnitPrice(tubePrice)/players;
}

const DATE_KEY=/^\d{4}-\d{2}-\d{2}$/;

export function previousDateKey(date=''){
  const match=String(date||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!match)return '';
  const day=new Date(Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3])));
  day.setUTCDate(day.getUTCDate()-1);
  return day.toISOString().slice(0,10);
}

export function shuttleSessionKeys(eventId='',date=''){
  const day=DATE_KEY.test(date)?date:'';
  const dateKey=day?`date:${day}`:'';
  const previous=previousDateKey(day);
  const previousKey=previous?`date:${previous}`:'';
  const key=cleanText(eventId,180)||dateKey;
  return{key,aliases:[...new Set([key,dateKey,previousKey].filter(Boolean))]};
}

export function sessionShuttleUsage(tube,sessionKey='',aliases=[]){
  const stored=cleanText(tube?.sessionUsageKey,180);
  const keys=new Set([sessionKey,...(Array.isArray(aliases)?aliases:[])].map(key=>cleanText(key,180)).filter(Boolean));
  return stored&&keys.has(stored)?clamp(tube?.sessionUsedShuttles||0,0,100):0;
}

export function sessionShuttleTotals(tubes=[],sessionKey='',aliases=[]){
  return normalizeShuttleTubes(tubes).filter(tube=>tube.status!=='deleted').reduce((totals,tube)=>{
    const used=sessionShuttleUsage(tube,sessionKey,aliases);
    return{used:totals.used+used,cost:totals.cost+used*shuttleUnitPrice(tube.price)};
  },{used:0,cost:0});
}

export function setSessionShuttleUsage(tube,nextUsed=0,sessionKey='',aliases=[]){
  const normalized=normalizeShuttleTubes([tube])[0];
  if(!normalized)return normalized;
  const key=cleanText(sessionKey,180)||cleanText(normalized.sessionUsageKey,180);
  const current=sessionShuttleUsage(normalized,key,aliases);
  const target=clamp(nextUsed,0,100);
  const remainingShuttles=clamp(normalized.remainingShuttles-(target-current),0,normalized.totalShuttles);
  if(target===current&&remainingShuttles===normalized.remainingShuttles&&key===normalized.sessionUsageKey)return normalized;
  return{
    ...normalized,
    remainingShuttles,
    sessionUsedShuttles:target,
    sessionUsageKey:key,
    sessionUsageRevision:Math.max(0,Math.round(Number(normalized.sessionUsageRevision)||0))+1
  };
}

export function setSessionShuttleRemaining(tube,nextRemaining=0,sessionKey='',aliases=[]){
  const normalized=normalizeShuttleTubes([tube])[0];
  if(!normalized)return normalized;
  const key=cleanText(sessionKey,180)||cleanText(normalized.sessionUsageKey,180);
  const current=sessionShuttleUsage(normalized,key,aliases);
  const remainingShuttles=clamp(nextRemaining,0,normalized.totalShuttles);
  const sessionUsedShuttles=clamp(current+(normalized.remainingShuttles-remainingShuttles),0,100);
  if(remainingShuttles===normalized.remainingShuttles&&sessionUsedShuttles===current&&key===normalized.sessionUsageKey)return normalized;
  return{
    ...normalized,
    remainingShuttles,
    sessionUsedShuttles,
    sessionUsageKey:key,
    sessionUsageRevision:Math.max(0,Math.round(Number(normalized.sessionUsageRevision)||0))+1
  };
}

export function adjustSessionShuttleUsage(tube,remainingDelta=0,sessionKey='',aliases=[]){
  const normalized=normalizeShuttleTubes([tube])[0],delta=Math.round(Number(remainingDelta)||0);
  if(!normalized)return normalized;
  const key=cleanText(sessionKey,180)||cleanText(normalized.sessionUsageKey,180);
  const next=setShuttleRemaining(normalized,normalized.remainingShuttles+delta);
  const consumed=normalized.remainingShuttles-next.remainingShuttles;
  return{
    ...next,
    sessionUsedShuttles:clamp(sessionShuttleUsage(normalized,key,aliases)+consumed,0,100),
    sessionUsageKey:key,
    sessionUsageRevision:Math.max(0,Math.round(Number(normalized.sessionUsageRevision)||0))+1
  };
}

export function normalizeShuttleTubes(value,maxCount=20){
  const rows=Array.isArray(value)?value:[];
  const normalized=rows.map((tube,index)=>{
    const paidSource=tube?.paid&&typeof tube.paid==='object'?tube.paid:{};
    const paid={};
    for(const [playerId,payment] of Object.entries(paidSource)){
      if(!playerId)continue;
      paid[playerId]={
        paidAt:cleanText(payment?.paidAt,40),
        historyCount:Math.max(0,Number(payment?.historyCount)||0),
        ...(payment?.playedOverride===true?{playedOverride:true}:{})
      };
    }
    const totalShuttles=clamp(tube?.totalShuttles||12,1,100);
    return{
      id:cleanText(tube?.id,128)||`tube-${index}`,
      name:cleanText(tube?.name,60)||'未命名用球',
      price:Math.max(0,Math.round(Number(tube?.price)||0)),
      createdAt:cleanText(tube?.createdAt,40),
      status:validStatus(tube?.status),
      totalShuttles,
      remainingShuttles:clamp(tube?.remainingShuttles??totalShuttles,0,totalShuttles),
      sessionUsedShuttles:clamp(tube?.sessionUsedShuttles||0,0,100),
      sessionUsageKey:cleanText(tube?.sessionUsageKey,180),
      sessionUsageRevision:Math.max(0,Math.round(Number(tube?.sessionUsageRevision)||0)),
      activatedAt:cleanText(tube?.activatedAt,40),
      activationHistoryCount:Math.max(0,Number(tube?.activationHistoryCount)||0),
      finishedAt:cleanText(tube?.finishedAt,40),
      deletedAt:cleanText(tube?.deletedAt,40),
      previousStatus:validStatus(tube?.previousStatus),
      paid
    };
  }).sort((a,b)=>(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0)).slice(0,maxCount);
  const hasExplicitActive=normalized.some(tube=>tube.status==='active');
  let activeClaimed=false;
  return normalized.map(tube=>{
    let status=tube.status;
    if(!status)status=!hasExplicitActive&&!activeClaimed?'active':'finished';
    if(status==='active'){
      if(activeClaimed)status='finished';
      else activeClaimed=true;
    }
    const remainingShuttles=!tube.status&&status==='finished'?0:tube.remainingShuttles;
    return{...tube,status,remainingShuttles};
  });
}

export function enforceLegacyActiveShuttleTube(tubes=[],tubeId=''){
  const normalized=normalizeShuttleTubes(tubes),id=String(tubeId||'').trim();
  if(!id||!normalized.some(tube=>tube.id===id))return normalized;
  return normalizeShuttleTubes(normalized.map(tube=>{
    if(tube.id===id)return{...tube,status:'active',finishedAt:''};
    if(tube.status!=='active')return tube;
    return{...tube,status:'pending',activatedAt:'',activationHistoryCount:0,finishedAt:''};
  }));
}

export function normalizeShuttlePresets(value,maxCount=12){
  const seen=new Set(),presets=[];
  for(const row of Array.isArray(value)?value:[]){
    const name=cleanText(row?.name,60),price=Math.max(0,Math.round(Number(row?.price)||0));
    if(!name||!price||seen.has(name))continue;
    seen.add(name);
    presets.push({name,price});
  }
  return presets.slice(0,maxCount);
}

export function seedShuttlePresets(presets,tubes=[]){
  if(Array.isArray(presets))return normalizeShuttlePresets(presets);
  const rows=(Array.isArray(tubes)?tubes:[]).slice().sort((a,b)=>(Date.parse(b?.createdAt)||0)-(Date.parse(a?.createdAt)||0));
  return normalizeShuttlePresets(rows);
}

export function rememberShuttlePreset(presets=[],{name='',price=0}={}){
  return normalizeShuttlePresets([{name,price},...normalizeShuttlePresets(presets).filter(row=>row.name!==cleanText(name,60))]);
}

export function forgetShuttlePreset(presets=[],name=''){
  return normalizeShuttlePresets(presets).filter(row=>row.name!==cleanText(name,60));
}

export function createShuttleTube({id='',name='',price=0,createdAt='',totalShuttles=12,status='pending'}={}){
  return normalizeShuttleTubes([{id,name,price,createdAt,totalShuttles,remainingShuttles:totalShuttles,status}])[0];
}

export function setShuttlePayment(tube,playerId,paid,{paidAt='',historyCount=0}={}){
  const normalized=normalizeShuttleTubes([tube])[0],id=String(playerId||'');
  if(!normalized||!id)return normalized;
  const payments={...normalized.paid};
  if(paid)payments[id]={paidAt:String(paidAt||''),historyCount:Math.max(0,Number(historyCount)||0)};
  else delete payments[id];
  return{...normalized,paid:payments};
}

export function setShuttlePaymentStatus(tube,playerId,status,{paidAt='',historyCount=0}={}){
  const normalized=normalizeShuttleTubes([tube])[0],id=String(playerId||'');
  if(!normalized||!id||!['unpaid','paid-waiting','paid-played'].includes(status))return normalized;
  const payments={...normalized.paid};
  if(status==='unpaid')delete payments[id];
  else{
    const existing=payments[id]||{};
    payments[id]={
      paidAt:existing.paidAt||String(paidAt||''),
      historyCount:Math.max(0,Number(existing.historyCount??historyCount)||0),
      ...(status==='paid-played'?{playedOverride:true}:{})
    };
  }
  return{...normalized,paid:payments};
}

export function setShuttleRemaining(tube,remainingShuttles=0){
  const normalized=normalizeShuttleTubes([tube])[0];
  if(!normalized)return normalized;
  return{...normalized,remainingShuttles:clamp(remainingShuttles,0,normalized.totalShuttles)};
}

export function updateShuttleTube(tube,changes={}){
  const normalized=normalizeShuttleTubes([tube])[0];
  if(!normalized)return normalized;
  const totalShuttles=changes.totalShuttles===undefined?normalized.totalShuttles:clamp(changes.totalShuttles,1,100);
  const remainingSource=changes.remainingShuttles===undefined?normalized.remainingShuttles:changes.remainingShuttles;
  return normalizeShuttleTubes([{
    ...normalized,
    ...changes,
    totalShuttles,
    remainingShuttles:clamp(remainingSource,0,totalShuttles)
  }])[0];
}

export function softDeleteShuttleTube(tubes=[],tubeId='',deletedAt=''){
  const id=String(tubeId||'');
  return normalizeShuttleTubes(tubes).map(tube=>tube.id===id?{
    ...tube,
    previousStatus:tube.status,
    status:'deleted',
    deletedAt:String(deletedAt||'')
  }:tube);
}

export function restoreShuttleTube(tubes=[],tubeId=''){
  const normalized=normalizeShuttleTubes(tubes),id=String(tubeId||'');
  const activeExists=normalized.some(tube=>tube.status==='active');
  const pendingExists=normalized.some(tube=>tube.status==='pending');
  return normalizeShuttleTubes(normalized.map(tube=>{
    if(tube.id!==id||tube.status!=='deleted')return tube;
    let status=tube.previousStatus||'finished';
    if(status==='active'&&activeExists)status='finished';
    if(status==='pending'&&pendingExists)status='finished';
    if(status==='deleted')status='finished';
    return{...tube,status,deletedAt:'',previousStatus:''};
  }));
}

export function activateShuttleTube(tubes=[],tubeId='',{activatedAt='',historyCount=0}={}){
  const normalized=normalizeShuttleTubes(tubes),id=String(tubeId||'');
  if(!normalized.some(tube=>tube.id===id&&tube.status==='pending'))return normalized;
  const startedAt=String(activatedAt||''),baseline=Math.max(0,Number(historyCount)||0);
  return normalizeShuttleTubes(normalized.map(tube=>{
    if(tube.id===id)return{...tube,status:'active',activatedAt:startedAt,activationHistoryCount:baseline,finishedAt:''};
    if(tube.status==='active')return{...tube,status:'finished',finishedAt:startedAt};
    return tube;
  }));
}

export function finishShuttleTube(tubes=[],tubeId='',finishedAt=''){
  const id=String(tubeId||''),endedAt=String(finishedAt||'');
  return normalizeShuttleTubes(tubes).map(tube=>tube.id===id&&tube.status==='active'?{
    ...tube,
    status:'finished',
    finishedAt:endedAt
  }:tube);
}

export function playerPlayedSincePayment(history=[],playerId='',payment=null,tube={}){
  if(!payment||!playerId||tube?.status==='pending')return false;
  const paidAt=Date.parse(payment.paidAt||''),activatedAt=Date.parse(tube?.activatedAt||'');
  const finishedAt=Date.parse(tube?.finishedAt||'');
  const hasActivationBoundary=Number.isFinite(activatedAt)||Number(tube?.activationHistoryCount)>0;
  const baseline=hasActivationBoundary
    ?Math.max(0,Number(tube?.activationHistoryCount)||0)
    :Math.max(0,Number(payment.historyCount)||0);
  const startedAt=Number.isFinite(activatedAt)?activatedAt:paidAt;
  return (Array.isArray(history)?history:[]).some((match,index)=>{
    if(index<baseline)return false;
    const played=(match?.teams||[]).some(team=>(team||[]).includes(playerId));
    if(!played)return false;
    const endedAt=Date.parse(match?.endedAt||'');
    if(Number.isFinite(startedAt)&&Number.isFinite(endedAt)&&endedAt<startedAt)return false;
    if(Number.isFinite(finishedAt)&&Number.isFinite(endedAt)&&endedAt>finishedAt)return false;
    return true;
  });
}

// Blocks the click that lands on a button revealed when a confirm dialog closes.
export function keepNewerShuttleUsage(localTubes=[],incomingTubes=[]){
  const local=normalizeShuttleTubes(localTubes),incoming=normalizeShuttleTubes(incomingTubes);
  const byId=new Map(local.map(tube=>[tube.id,tube]));
  let keptLocal=false;
  const tubes=incoming.map(tube=>{
    const previous=byId.get(tube.id);
    if(!previous)return tube;
    const previousRevision=Math.max(0,Math.round(Number(previous.sessionUsageRevision)||0));
    const incomingRevision=Math.max(0,Math.round(Number(tube.sessionUsageRevision)||0));
    if(previousRevision<=incomingRevision)return tube;
    keptLocal=true;
    return{...tube,remainingShuttles:previous.remainingShuttles,sessionUsedShuttles:previous.sessionUsedShuttles,sessionUsageKey:previous.sessionUsageKey,sessionUsageRevision:previousRevision};
  });
  const seen=new Set(tubes.map(tube=>tube.id));
  for(const tube of local){
    if(seen.has(tube.id)||!(Math.round(Number(tube.sessionUsageRevision)||0)>0))continue;
    tubes.push(tube);
    keptLocal=true;
  }
  return{tubes,keptLocal};
}
export function createShuttleClickGuard(windowMs=1000){
  let until=0;
  return {
    arm(now=Date.now()){until=now+Math.max(0,Number(windowMs)||0)},
    blocked(now=Date.now()){return now<until}
  };
}

export function shuttlePaymentStatus(tube,history=[],playerId=''){
  const payment=tube?.paid?.[playerId];
  if(!payment)return'unpaid';
  if(typeof payment.playedOverride==='boolean')return payment.playedOverride?'paid-played':'paid-waiting';
  return playerPlayedSincePayment(history,playerId,payment,tube)?'paid-played':'paid-waiting';
}
