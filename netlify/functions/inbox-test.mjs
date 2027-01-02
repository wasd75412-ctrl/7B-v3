import { getBlobStore as getStore } from './lib/blob-store.mjs';
import { openingNoticeTargets } from '../../src/opening-notice.js';
import { mergeSystemInbox, normalizeDeletedInboxIds, normalizeSystemInbox, visibleSystemInbox } from '../../src/inbox.js';
import { PUSH_STORE, configureWebPush, isExpiredSubscriptionError, jsonResponse, roomSubscriptions, sendWebPush, validRoomId } from './lib/push-shared.mjs';

const FIREBASE_PROJECT='badminton-7a1c3';
const FIREBASE_API_KEY='AIzaSyBrakbTPK7UqEChPBI6pM8-i03IcLq0IvM';
const TEST_INBOX_ID='test:inbox-notice';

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

function encodeFirestoreValue(value){
  if(value===null||value===undefined)return {nullValue:null};
  if(typeof value==='string')return {stringValue:value};
  if(typeof value==='boolean')return {booleanValue:value};
  if(typeof value==='number')return Number.isInteger(value)?{integerValue:String(value)}:{doubleValue:value};
  if(Array.isArray(value))return {arrayValue:{values:value.map(encodeFirestoreValue)}};
  if(typeof value==='object')return {mapValue:{fields:Object.fromEntries(Object.entries(value).map(([key,entry])=>[key,encodeFirestoreValue(entry)]))}};
  return {stringValue:String(value)};
}

function firestoreUrl(roomId){
  const apiKey=process.env.FIREBASE_API_KEY||FIREBASE_API_KEY;
  return `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT}/databases/(default)/documents/badmintonRooms/${encodeURIComponent(roomId)}?key=${encodeURIComponent(apiKey)}`;
}

async function getRoom(roomId){
  const response=await fetch(`${firestoreUrl(roomId)}&mask.fieldPaths=hostToken&mask.fieldPaths=roster&mask.fieldPaths=systemInbox&mask.fieldPaths=deletedInboxIds`,{headers:{accept:'application/json'}});
  if(!response.ok)throw new Error(`Firestore ${roomId}: ${response.status}`);
  const document=await response.json();
  return {
    hostToken:String(decodeFirestoreValue(document?.fields?.hostToken)||''),
    roster:decodeFirestoreValue(document?.fields?.roster)||[],
    systemInbox:decodeFirestoreValue(document?.fields?.systemInbox)||[],
    deletedInboxIds:decodeFirestoreValue(document?.fields?.deletedInboxIds)||[]
  };
}

async function saveInbox(roomId,systemInbox,deletedInboxIds){
  const url=`${firestoreUrl(roomId)}&updateMask.fieldPaths=systemInbox&updateMask.fieldPaths=deletedInboxIds&updateMask.fieldPaths=updatedAt`;
  const response=await fetch(url,{
    method:'PATCH',
    headers:{'content-type':'application/json'},
    body:JSON.stringify({fields:{
      systemInbox:encodeFirestoreValue(systemInbox),
      deletedInboxIds:encodeFirestoreValue(deletedInboxIds),
      updatedAt:{timestampValue:new Date().toISOString()}
    }})
  });
  if(!response.ok)throw new Error(`Firestore write ${roomId}: ${response.status}`);
}

export async function sendInboxTest({roomId,hostToken='',room=null,store=null,push=null}={}){
  const loaded=room||await getRoom(roomId);
  if(loaded.hostToken!==hostToken)return {error:'只有管理員可以送出測試通知。',status:403};
  const createdAt=new Date().toISOString();
  const testItem={
    id:TEST_INBOX_ID,
    kind:'system',
    title:'測試通知',
    body:'這是一封收件匣測試訊息',
    createdAt,
    optionId:'',
    pollCreatedAt:''
  };
  const deletedInboxIds=normalizeDeletedInboxIds(loaded.deletedInboxIds).filter(id=>id!==TEST_INBOX_ID);
  const systemInbox=visibleSystemInbox(mergeSystemInbox([testItem],normalizeSystemInbox(loaded.systemInbox).filter(item=>item.id!==TEST_INBOX_ID)),deletedInboxIds);
  await saveInbox(roomId,systemInbox,deletedInboxIds);

  const pushSettings=push||configureWebPush();
  if(!pushSettings)return {error:'手機通知服務尚未完成設定。',status:503,inbox:true};
  const blobStore=store||getStore({name:PUSH_STORE,consistency:'strong'});
  const records=await roomSubscriptions(blobStore,roomId);
  const targets=openingNoticeTargets(records.map(item=>item.record),loaded.roster).map(record=>records.find(item=>item.record===record)).filter(item=>item?.record?.subscription);
  if(!targets.length)return {ok:true,inbox:true,sent:0,pending:1};

  const payload=JSON.stringify({
    title:'測試通知',
    body:'這是一封收件匣測試訊息',
    url:`${String(pushSettings.siteUrl||'').replace(/\/$/,'')}/?room=${encodeURIComponent(roomId)}&page=inbox`,
    icon:`${String(pushSettings.siteUrl||'').replace(/\/$/,'')}/icons/icon-192.png`,
    badge:`${String(pushSettings.siteUrl||'').replace(/\/$/,'')}/icons/icon-192.png`,
    tag:`7b-inbox-test-${roomId}-${Date.now()}`
  });
  let sent=0,failed=0,removed=0;
  for(const stored of targets){
    try{
      await sendWebPush(stored.record.subscription,payload,{TTL:300,urgency:'high'});
      sent++;
    }catch(error){
      if(isExpiredSubscriptionError(error)){await blobStore.delete(stored.key);removed++;}
      else{console.error(`Inbox test ${roomId} failed`,error);failed++;}
    }
  }
  return {ok:true,inbox:true,sent,failed,removed};
}

export default async request=>{
  if(request.method!=='POST')return jsonResponse({error:'不支援這個操作。'},405);
  if(request.headers.get('sec-fetch-site')==='cross-site')return jsonResponse({error:'不允許跨網站發布通知。'},403);
  const size=Number(request.headers.get('content-length')||0);
  if(size>4000)return jsonResponse({error:'通知資料過大。'},413);
  let body;
  try{body=await request.json()}catch{return jsonResponse({error:'通知資料格式不正確。'},400)}
  const roomId=String(body.roomId||'').toUpperCase(),hostToken=String(body.hostToken||'');
  if(!validRoomId(roomId)||!/^[a-z0-9-]{20,128}$/i.test(hostToken))return jsonResponse({error:'測試通知資料不完整。'},400);
  let room;
  try{room=await getRoom(roomId)}catch(error){console.error(error);return jsonResponse({error:'暫時無法確認球局。'},502)}
  try{
    const result=await sendInboxTest({roomId,hostToken,room});
    return jsonResponse(result,result.status||200);
  }catch(error){
    console.error(error);
    return jsonResponse({error:'暫時無法送出測試通知。'},502);
  }
};
