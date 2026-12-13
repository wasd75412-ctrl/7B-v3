import { getBlobStore as getStore } from './lib/blob-store.mjs';
import { openingHeadcount, pollSlotParticipantCount } from '../../src/poll.js';
import { OPENING_NOTICE_PLAYER, openingNoticeText, playerSubscriptions, rosterIdsNamed } from '../../src/opening-notice.js';
import { PUSH_STORE, configureWebPush, isExpiredSubscriptionError, jsonResponse, roomSubscriptions, sendWebPush, validRoomId } from './lib/push-shared.mjs';

const FIREBASE_PROJECT='badminton-7a1c3';
const FIREBASE_API_KEY='AIzaSyBrakbTPK7UqEChPBI6pM8-i03IcLq0IvM';
const NOTICE_TTL_SECONDS=7*24*60*60;

function decodeFirestoreValue(value={}){
  if(!value||typeof value!=='object')return null;
  if('stringValue'in value)return String(value.stringValue||'');
  if('integerValue'in value)return Number(value.integerValue);
  if('doubleValue'in value)return Number(value.doubleValue);
  if('booleanValue'in value)return value.booleanValue===true;
  if('nullValue'in value)return null;
  if('timestampValue'in value)return String(value.timestampValue||'');
  if('arrayValue'in value)return (value.arrayValue?.values||[]).map(decodeFirestoreValue);
  if('mapValue'in value)return Object.fromEntries(Object.entries(value.mapValue?.fields||{}).map(([key,entry])=>[key,decodeFirestoreValue(entry)]));
  return null;
}

export function openingRoomFromDocument(document){
  const fields=document?.fields||{};
  return {
    schedulePoll:decodeFirestoreValue(fields.schedulePoll)||{},
    roster:decodeFirestoreValue(fields.roster)||[]
  };
}

async function getOpeningRoom(roomId){
  const apiKey=process.env.FIREBASE_API_KEY||FIREBASE_API_KEY;
  const url=`https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT}/databases/(default)/documents/badmintonRooms/${encodeURIComponent(roomId)}?key=${encodeURIComponent(apiKey)}`;
  const response=await fetch(url,{headers:{accept:'application/json'}});
  if(!response.ok)throw new Error(`Firestore ${roomId}: ${response.status}`);
  return openingRoomFromDocument(await response.json());
}

export default async request=>{
  if(request.method!=='POST')return jsonResponse({error:'不支援這個操作。'},405);
  if(request.headers.get('sec-fetch-site')==='cross-site')return jsonResponse({error:'不允許跨網站發布通知。'},403);
  const size=Number(request.headers.get('content-length')||0);
  if(size>4000)return jsonResponse({error:'通知資料過大。'},413);
  let body;
  try{body=await request.json()}catch{return jsonResponse({error:'通知資料格式不正確。'},400)}
  const roomId=String(body.roomId||'').toUpperCase(),optionId=String(body.optionId||'');
  if(!validRoomId(roomId)||!/^[A-Za-z0-9_-]{4,80}$/.test(optionId))return jsonResponse({error:'開團通知資料不完整。'},400);

  let room;
  try{room=await getOpeningRoom(roomId)}catch(error){console.error(error);return jsonResponse({error:'暫時無法確認開團人數。'},502)}
  const poll=room.schedulePoll&&typeof room.schedulePoll==='object'?room.schedulePoll:{};
  const option=(Array.isArray(poll.options)?poll.options:[]).find(item=>String(item?.id||'')===optionId);
  const count=pollSlotParticipantCount(poll,optionId);
  if(!option||count<openingHeadcount(option?.date))return jsonResponse({ok:true,sent:0,skipped:0});

  const push=configureWebPush();
  if(!push)return jsonResponse({error:'手機通知服務尚未完成設定。'},503);
  const siteUrl=String(push.siteUrl||'').replace(/\/$/,'');
  const store=getStore({name:PUSH_STORE,consistency:'strong'});
  const claimKey=`opening-notice/v2/${roomId}/${optionId}`;
  try{
    await store.setJSON(claimKey,{roomId,optionId,claimedAt:new Date().toISOString()},{onlyIfNew:true});
  }catch(error){
    if(String(error?.message||'').includes('already exists'))return jsonResponse({ok:true,sent:0,skipped:1});
    console.error(error);
    return jsonResponse({error:'暫時無法送出開團通知。'},502);
  }

  const records=await roomSubscriptions(store,roomId);
  const targets=playerSubscriptions(records.map(item=>item.record),rosterIdsNamed(room.roster,OPENING_NOTICE_PLAYER)).map(record=>records.find(item=>item.record===record)).filter(item=>item?.record?.subscription);
  if(!targets.length){
    await store.delete(claimKey);
    return jsonResponse({ok:true,sent:0,skipped:0,pending:1});
  }

  const text=openingNoticeText(option,count);
  const payload=JSON.stringify({
    ...text,
    url:`${siteUrl}/?room=${encodeURIComponent(roomId)}&page=poll`,
    icon:`${siteUrl}/icons/icon-192.png`,
    badge:`${siteUrl}/icons/icon-192.png`,
    tag:`7b-opening-v2-${roomId}-${optionId}`
  });
  let sent=0,failed=0,removed=0;
  for(const stored of targets){
    try{
      await sendWebPush(stored.record.subscription,payload,{TTL:NOTICE_TTL_SECONDS,urgency:'high'});
      sent++;
    }catch(error){
      if(isExpiredSubscriptionError(error)){await store.delete(stored.key);removed++;}
      else{console.error(`Opening notice ${roomId} failed`,error);failed++;}
    }
  }
  if(!sent){
    await store.delete(claimKey);
    return jsonResponse({ok:true,sent:0,skipped:0,failed,removed});
  }
  await store.setJSON(claimKey,{roomId,optionId,sentAt:new Date().toISOString(),sent});
  return jsonResponse({ok:true,sent,skipped:0,failed,removed});
};
