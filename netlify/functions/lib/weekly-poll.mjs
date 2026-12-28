import { pollHasWeeklyCycle } from '../../../src/poll.js';

export const TAIPEI_OFFSET_MS=8*60*60*1000;
export const WEEKLY_POLL_LOCATION='立羽會館';
export const WEEKLY_POLL_NOON_LOCATION='飛颺羽球館';
export const WEEKLY_POLL_START='01:00';
export const WEEKLY_POLL_END='04:00';
export const WEEKLY_POLL_NOON_START='11:00';
export const WEEKLY_POLL_NOON_END='13:00';

function dateKeyFromUtcDate(date){return date.toISOString().slice(0,10)}

export function taipeiWeekSchedule(now=Date.now()){
  const local=new Date(now+TAIPEI_OFFSET_MS);
  const day=local.getUTCDay();
  const daysSinceMonday=(day+6)%7;
  const monday=new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()-daysSinceMonday));
  const opensLocalMs=monday.getTime()+8*3600000;
  const opensAt=new Date(opensLocalMs-TAIPEI_OFFSET_MS).toISOString();
  const deadlineLocalMs=monday.getTime()+6*86400000+22*3600000;
  const deadlineAt=new Date(deadlineLocalMs-TAIPEI_OFFSET_MS).toISOString();
  const nextMonday=new Date(monday.getTime()+7*86400000);
  const cycle=dateKeyFromUtcDate(monday);
  const options=Array.from({length:7},(_,index)=>{
    const date=dateKeyFromUtcDate(new Date(nextMonday.getTime()+index*86400000)),day=index+1;
    return[
      {id:`weekly-${cycle}-${day}`,date,time:WEEKLY_POLL_START,endTime:WEEKLY_POLL_END,note:WEEKLY_POLL_LOCATION},
      {id:`weekly-${cycle}-${day}-noon`,date,time:WEEKLY_POLL_NOON_START,endTime:WEEKLY_POLL_NOON_END,note:WEEKLY_POLL_NOON_LOCATION}
    ]
  }).flat();
  return{cycle,mondayLocalMs:monday.getTime(),opensAt,deadlineAt,options};
}

export const WEEKLY_POLL_SCAN_MS=60*60*1000;

function weeklyPollOpening(schedule,now){return now>=Date.parse(schedule.opensAt)&&now<Date.parse(schedule.deadlineAt)}

// Listing rooms bills one Firestore read per room, so the five-minute trigger only scans when a run can change something.
export function shouldScanWeeklyPollRooms(scan,now=Date.now()){
  const schedule=taipeiWeekSchedule(now),scannedAt=Number(scan?.scannedAt)||0,deadline=Date.parse(schedule.deadlineAt);
  if(weeklyPollOpening(schedule,now)&&scan?.openedCycle!==schedule.cycle)return true;
  if(now>=deadline&&scannedAt<deadline)return true;
  return now-scannedAt>=WEEKLY_POLL_SCAN_MS;
}

export function nextWeeklyPollScan(scan,{now=Date.now(),failed=0}={}){
  const schedule=taipeiWeekSchedule(now);
  return{scannedAt:now,openedCycle:weeklyPollOpening(schedule,now)&&!failed?schedule.cycle:String(scan?.openedCycle||'')};
}

function firestorePollHint(document){
  const fields=document?.fields?.schedulePoll?.mapValue?.fields||{};
  return{
    autoCycle:fields.autoCycle?.stringValue||'',
    options:(fields.options?.arrayValue?.values||[]).map(row=>({id:row?.mapValue?.fields?.id?.stringValue||''}))
  };
}

export function shouldOpenWeeklyPoll(document,now=Date.now()){
  const schedule=taipeiWeekSchedule(now);
  if(now<Date.parse(schedule.opensAt)||now>=Date.parse(schedule.deadlineAt))return false;
  if(document?.fields?.weeklyPollCycle?.stringValue!==schedule.cycle)return true;
  return !pollHasWeeklyCycle(firestorePollHint(document),schedule.cycle);
}

export const WEEKLY_POLL_NOTIFY_MS=24*60*60*1000;

// A send that failed or never ran is retried on every run during the first day after opening.
export function isWeeklyPollNotifyWindow(now=Date.now()){
  const opens=Date.parse(taipeiWeekSchedule(now).opensAt);
  return now>=opens&&now<opens+WEEKLY_POLL_NOTIFY_MS;
}

export function needsWeeklyPollPush(record,cycle){return record?.lastWeeklyPollCycle!==cycle}

export function weeklyPollNotifySummary({cycle,sent=0,removed=0,failed=0,failures=[]}){
  return{cycle,sent,removed,failed,failures:failures.map(({roomId='',host='',status=0,error=''})=>({roomId,host,status,error}))};
}

export function weeklyPollPushPayload({siteUrl,roomId,cycle}){
  return{
    title:'🏸 新投票開始了',
    body:'下週球局投票已開放，請前往投票。',
    url:`${siteUrl}/?room=${encodeURIComponent(roomId)}&page=poll`,
    icon:`${siteUrl}/icons/icon-192.png`,
    badge:`${siteUrl}/icons/icon-192.png`,
    tag:`7b-weekly-poll-${roomId}-${cycle}`
  };
}

function stringValue(value){return{stringValue:value}}

function archivedPollId(fields,now=Date.now()){return fields.autoCycle?.stringValue||fields.createdAt?.stringValue||new Date(now).toISOString()}

export function shouldArchiveExpiredPoll(document,now=Date.now()){
  const fields=document?.fields||{},current=fields.schedulePoll?.mapValue?.fields||{},options=current.options?.arrayValue?.values||[];
  if(!options.length)return false;
  const deadline=Date.parse(current.deadlineAt?.stringValue||''),closed=current.status?.stringValue==='closed';
  if(!closed&&(!Number.isFinite(deadline)||deadline>now))return false;
  const id=archivedPollId(current,now),existing=fields.pollHistory?.arrayValue?.values||[];
  return!existing.some(row=>row?.mapValue?.fields?.id?.stringValue===id);
}

export function archivePollHistoryFirestoreValue(document,now=Date.now()){
  const fields=document?.fields||{},current=fields.schedulePoll?.mapValue?.fields||{},options=current.options?.arrayValue?.values||[],existing=fields.pollHistory?.arrayValue?.values||[];
  if(!options.length)return{arrayValue:{values:existing.slice(-8)}};
  const id=archivedPollId(current,now),withoutDuplicate=existing.filter(row=>row?.mapValue?.fields?.id?.stringValue!==id),snapshot={mapValue:{fields:{...current,id:stringValue(id),status:stringValue('closed'),archivedAt:stringValue(new Date(now).toISOString())}}};
  return{arrayValue:{values:[...withoutDuplicate,snapshot].slice(-8)}};
}

export function weeklyPollFirestoreValue(now=Date.now()){
  const schedule=taipeiWeekSchedule(now),createdAt=new Date(now).toISOString();
  return{mapValue:{fields:{
    status:stringValue('open'),
    createdAt:stringValue(createdAt),
    deadlineAt:stringValue(schedule.deadlineAt),
    autoCycle:stringValue(schedule.cycle),
    options:{arrayValue:{values:schedule.options.map(option=>({
      mapValue:{fields:Object.fromEntries(Object.entries(option).map(([key,value])=>[key,stringValue(value)]))}
    }))}},
    votes:{mapValue:{fields:{}}},
    voterPlayers:{mapValue:{fields:{}}}
  }}};
}
