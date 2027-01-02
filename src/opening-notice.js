import { playerOwnerHashes } from './chat.js';
import { newlyOpenedPollOptions, openingHeadcount, pollSlotParticipantCount } from './poll.js';

export const OPENING_NOTICE_PLAYER='建昱';

export function openingDateLabel(date=''){
  const match=String(date||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!match)return String(date||'');
  const weekday=['日','一','二','三','四','五','六'];
  const day=new Date(Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3]))).getUTCDay();
  return `${Number(match[2])}月${Number(match[3])}日（${weekday[day]}）`;
}

export function openingBookingHours(date='',count=0){
  const people=Math.max(0,Math.round(Number(count)||0));
  const short=openingHeadcount(date)===5?people<6:people<=4;
  return short?2:3;
}

export function openingBookingRange(time='01:00',hours=3){
  const match=String(time||'').match(/^(\d{2}):(\d{2})$/);
  if(!match)return String(time||'').trim();
  const endHour=(Number(match[1])+Number(hours))%24;
  return `${match[1]}:${match[2]}-${String(endHour).padStart(2,'0')}:${match[2]}`;
}

export function openingBookingMessage(option={},count=0){
  const when=openingDateLabel(option?.date);
  const range=openingBookingRange(option?.time,openingBookingHours(option?.date,count));
  return `老闆我要預約${when}、${range} 一面場地`;
}

export function openingBookingMessages(poll={}){
  return newlyOpenedPollOptions(poll,[]).map(option=>({
    id:String(option?.id||''),
    text:openingBookingMessage(option,pollSlotParticipantCount(poll,option.id))
  }));
}

export function openingNoticeText(option={},count=0){
  return {title:'可開團',body:openingBookingMessage(option,count)};
}

export function openingNoticeTextKey(text=''){
  const value=String(text||'');
  let hash=0;
  for(let i=0;i<value.length;i++)hash=((hash<<5)-hash+value.charCodeAt(i))|0;
  return Math.abs(hash).toString(36)||'0';
}

export function rosterIdsNamed(roster=[],name=''){
  const target=String(name||'').trim();
  if(!target)return [];
  return (Array.isArray(roster)?roster:[]).filter(player=>String(player?.name||'').trim()===target).map(player=>String(player?.id||'').trim()).filter(Boolean);
}

export function playerSubscriptions(records=[],playerIds=[]){
  const ids=new Set((Array.isArray(playerIds)?playerIds:[]).map(id=>String(id||'').trim()).filter(Boolean));
  return (Array.isArray(records)?records:[]).filter(record=>ids.has(String(record?.playerId||''))).sort((a,b)=>Date.parse(b?.updatedAt||0)-Date.parse(a?.updatedAt||0));
}

export function openingNoticeTargets(records=[],roster=[]){
  const players=(Array.isArray(roster)?roster:[]).filter(player=>String(player?.name||'').trim()===OPENING_NOTICE_PLAYER);
  const ids=new Set(players.map(player=>String(player?.id||'').trim()).filter(Boolean));
  const hashes=new Set(players.flatMap(player=>playerOwnerHashes(player)));
  return (Array.isArray(records)?records:[]).filter(record=>{
    const playerId=String(record?.playerId||'').trim();
    const clientHash=String(record?.clientHash||'').trim();
    return (playerId&&ids.has(playerId))||(clientHash&&hashes.has(clientHash));
  }).sort((a,b)=>Date.parse(b?.updatedAt||0)-Date.parse(a?.updatedAt||0));
}

export const OPENING_NOTICE_CLAIM_STALE_MS=2*60*1000;

export function openingNoticeClaimSettled(claim,now=Date.now(),staleMs=OPENING_NOTICE_CLAIM_STALE_MS){
  if(!claim||typeof claim!=='object')return false;
  if(Number(claim.sent)>0)return true;
  const claimedAt=Date.parse(claim.claimedAt||'');
  return Number.isFinite(claimedAt)&&now-claimedAt<staleMs;
}

export function newestPlayerSubscription(records=[],playerIds=[]){
  return playerSubscriptions(records,playerIds)[0]||null;
}




