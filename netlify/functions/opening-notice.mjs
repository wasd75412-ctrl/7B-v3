import { getBlobStore as getStore } from './lib/blob-store.mjs';
import { openingHeadcount, pollSlotParticipantCount } from '../../src/poll.js';
import { openingBookingMessage, openingNoticeClaimSettled, openingNoticeTargets, openingNoticeText, openingNoticeTextKey } from '../../src/opening-notice.js';
import { normalizeSystemInbox } from '../../src/inbox.js';
import { PUSH_STORE, configureWebPush, isExpiredSubscriptionError, jsonResponse, roomSubscriptions, sendWebPush, validRoomId } from './lib/push-shared.mjs';

const FIREBASE_PROJECT='badminton-7a1c3';
const FIREBASE_API_KEY='AIzaSyBrakbTPK7UqEChPBI6pM8-i03IcLq0IvM';
const NOTICE_TTL_SECONDS=7*24*60*60;
const CLAIM_PREFIX='opening-notice/v6';
const LEGACY_CLAIM_PREFIX='opening-notice/v5';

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
    roster:decodeFirestoreValue(fields.roster)||[],
    systemInbox:decodeFirestoreValue(fields.systemInbox)||[]
  };
}

async function getOpeningRoom(roomId){
  const apiKey=process.env.FIREBASE_API_KEY||FIREBASE_API_KEY;
  const url=`https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT}/databases/(default)/documents/badmintonRooms/${encodeURIComponent(roomId)}?key=${encodeURIComponent(apiKey)}&mask.fieldPaths=schedulePoll&mask.fieldPaths=roster&mask.fieldPaths=systemInbox`;
  const response=await fetch(url,{headers:{accept:'application/json'}});
  if(!response.ok)throw new Error(`Firestore ${roomId}: ${response.status}`);
  return openingRoomFromDocument(await response.json());
}

function claimKeyFor(roomId,optionId,text){
  return `${CLAIM_PREFIX}/${roomId}/${optionId}/${openingNoticeTextKey(text)}`;
}

function legacyClaimKeyFor(roomId,optionId){
  return `${LEGACY_CLAIM_PREFIX}/${roomId}/${optionId}`;
}

function legacyMarkerKeyFor(roomId,optionId){
  return `${CLAIM_PREFIX}/${roomId}/${optionId}/legacy-v5`;
}

async function migrateLegacyClaim(store,roomId,optionId,text){
  const marker=await store.get(legacyMarkerKeyFor(roomId,optionId),{type:'json'}).catch(()=>null);
  if(marker)return false;
  const legacy=await store.get(legacyClaimKeyFor(roomId,optionId),{type:'json'}).catch(()=>null);
  if(!openingNoticeClaimSettled(legacy))return false;
  const claimKey=claimKeyFor(roomId,optionId,text);
  await store.setJSON(claimKey,{roomId,optionId,text,sent:Number(legacy.sent)||1,sentAt:legacy.sentAt||new Date().toISOString(),migratedFrom:'v5'});
  await store.setJSON(legacyMarkerKeyFor(roomId,optionId),{migratedAt:new Date().toISOString()});
  return true;
}

async function claimOpeningNotice(store,claimKey){
  const existing=await store.get(claimKey,{type:'json'}).catch(()=>null);
  if(openingNoticeClaimSettled(existing))return false;
  if(existing)await store.delete(claimKey);
  try{
    await store.setJSON(claimKey,{claimedAt:new Date().toISOString()},{onlyIfNew:true});
    return true;
  }catch(error){
    if(String(error?.message||'').includes('already exists'))return false;
    throw error;
  }
}

function inboxNoticeForRequest(room,optionId,inboxId){
  const inbox=normalizeSystemInbox(room?.systemInbox);
  if(inboxId){
    const match=inbox.find(item=>item.id===inboxId&&item.optionId===optionId);
    if(match)return match;
  }
  return inbox.find(item=>item.optionId===optionId)||null;
}

export async function sendOpeningNotice({roomId,optionId,inboxId='',room=null,store=null,push=null}={}){
  const loaded=room||await getOpeningRoom(roomId);
  const poll=loaded.schedulePoll&&typeof loaded.schedulePoll==='object'?loaded.schedulePoll:{};
  const option=(Array.isArray(poll.options)?poll.options:[]).find(item=>String(item?.id||'')===optionId);
  const count=pollSlotParticipantCount(poll,optionId);
  if(!option||count<openingHeadcount(option?.date))return {ok:true,sent:0,skipped:0};

  const inboxItem=inboxNoticeForRequest(loaded,optionId,inboxId);
  const bookingText=inboxItem?.body||openingBookingMessage(option,count);
  const pushSettings=push||configureWebPush();
  if(!pushSettings)return {error:'手機通知服務尚未完成設定。',status:503};
  const siteUrl=String(pushSettings.siteUrl||'').replace(/\/$/,'');
  const blobStore=store||getStore({name:PUSH_STORE,consistency:'strong'});
  const claimKey=claimKeyFor(roomId,optionId,bookingText);
  try{
    if(await migrateLegacyClaim(blobStore,roomId,optionId,bookingText))return {ok:true,sent:0,skipped:1};
    if(!await claimOpeningNotice(blobStore,claimKey))return {ok:true,sent:0,skipped:1};
  }catch(error){
    console.error(error);
    return {error:'暫時無法送出開團通知。',status:502};
  }

  const records=await roomSubscriptions(blobStore,roomId);
  const targets=openingNoticeTargets(records.map(item=>item.record),loaded.roster).map(record=>records.find(item=>item.record===record)).filter(item=>item?.record?.subscription);
  if(!targets.length){
    await blobStore.delete(claimKey);
    return {ok:true,sent:0,skipped:0,pending:1};
  }

  const text=openingNoticeText(option,count);
  const payload=JSON.stringify({
    title:text.title,
    body:bookingText||text.body,
    url:`${siteUrl}/?room=${encodeURIComponent(roomId)}&page=inbox`,
    icon:`${siteUrl}/icons/icon-192.png`,
    badge:`${siteUrl}/icons/icon-192.png`,
    tag:`7b-opening-v6-${roomId}-${optionId}-${openingNoticeTextKey(bookingText)}`
  });
  let sent=0,failed=0,removed=0;
  for(const stored of targets){
    try{
      await sendWebPush(stored.record.subscription,payload,{TTL:NOTICE_TTL_SECONDS,urgency:'high'});
      sent++;
    }catch(error){
      if(isExpiredSubscriptionError(error)){await blobStore.delete(stored.key);removed++;}
      else{console.error(`Opening notice ${roomId} failed`,error);failed++;}
    }
  }
  if(!sent){
    await blobStore.delete(claimKey);
    return {ok:true,sent:0,skipped:0,failed,removed};
  }
  await blobStore.setJSON(claimKey,{roomId,optionId,text:bookingText,sentAt:new Date().toISOString(),sent});
  return {ok:true,sent,skipped:0,failed,removed};
}


export default async request=>{
  if(request.method!=='POST')return jsonResponse({error:'不支援這個操作。'},405);
  if(request.headers.get('sec-fetch-site')==='cross-site')return jsonResponse({error:'不允許跨網站發布通知。'},403);
  const size=Number(request.headers.get('content-length')||0);
  if(size>4000)return jsonResponse({error:'通知資料過大。'},413);
  let body;
  try{body=await request.json()}catch{return jsonResponse({error:'通知資料格式不正確。'},400)}
  const roomId=String(body.roomId||'').toUpperCase(),optionId=String(body.optionId||''),inboxId=String(body.inboxId||'');
  if(!validRoomId(roomId)||!/^[A-Za-z0-9_-]{4,80}$/.test(optionId))return jsonResponse({error:'開團通知資料不完整。'},400);
  if(inboxId&&(inboxId.length>240||!inboxId.startsWith('opening:')))return jsonResponse({error:'開團通知資料不完整。'},400);

  let room;
  try{room=await getOpeningRoom(roomId)}catch(error){console.error(error);return jsonResponse({error:'暫時無法確認開團人數。'},502)}
  try{
    const result=await sendOpeningNotice({roomId,optionId,inboxId,room});
    return jsonResponse(result,result.status||200);
  }catch(error){
    console.error(error);
    return jsonResponse({error:'暫時無法送出開團通知。'},502);
  }
};
