import { openingBookingMessages } from './opening-notice.js';

export const SYSTEM_INBOX_LIMIT=50;
export const DELETED_INBOX_ID_LIMIT=200;
export const OPENING_BOOKING_INBOX_KIND='opening-booking';

const clean=(value,max)=>String(value||'').trim().slice(0,max);

export function normalizeInboxItem(source){
  if(!source||typeof source!=='object')return null;
  const body=clean(source.body,500);
  const id=clean(source.id,240);
  if(!id||!body)return null;
  return {
    id,
    kind:clean(source.kind,40)||'system',
    title:clean(source.title||'系統通知',40)||'系統通知',
    body,
    createdAt:String(source.createdAt||''),
    optionId:clean(source.optionId,80),
    pollCreatedAt:String(source.pollCreatedAt||'')
  };
}

export function normalizeDeletedInboxIds(source){
  const rows=Array.isArray(source?.deletedInboxIds)?source.deletedInboxIds:(Array.isArray(source)?source:[]);
  return [...new Set(rows.map(id=>clean(id,240)).filter(Boolean))].slice(-DELETED_INBOX_ID_LIMIT);
}

export function mergeDeletedInboxIds(...sources){
  return normalizeDeletedInboxIds(sources.flatMap(source=>normalizeDeletedInboxIds(source)));
}

export function normalizeSystemInbox(source){
  const rows=Array.isArray(source?.systemInbox)?source.systemInbox:(Array.isArray(source)?source:[]);
  const seen=new Set();
  return rows.map(normalizeInboxItem).filter(item=>{
    if(!item||seen.has(item.id))return false;
    seen.add(item.id);
    return true;
  }).sort((a,b)=>Date.parse(b.createdAt||0)-Date.parse(a.createdAt||0)||b.id.localeCompare(a.id)).slice(0,SYSTEM_INBOX_LIMIT);
}

export function visibleSystemInbox(inbox,deletedIds=[]){
  const deleted=new Set(normalizeDeletedInboxIds(deletedIds));
  return normalizeSystemInbox(inbox).filter(item=>!deleted.has(item.id));
}

export function mergeSystemInbox(...sources){
  return normalizeSystemInbox(sources.flatMap(source=>normalizeSystemInbox(source)));
}

export function openingBookingInboxId(poll={},optionId='',text=''){
  return `opening:${String(poll?.createdAt||'')}:${String(optionId||'')}:${String(text||'')}`;
}

export function appendOpeningBookingInbox(inbox,poll={},createdAt=new Date().toISOString(),deletedIds=[]){
  const deleted=new Set(normalizeDeletedInboxIds(deletedIds));
  const current=visibleSystemInbox(inbox,deletedIds);
  const existing=new Set([...current.map(item=>item.id),...deleted]);
  const added=[];
  for(const row of openingBookingMessages(poll)){
    const id=openingBookingInboxId(poll,row.id,row.text);
    if(!row.id||!row.text||existing.has(id))continue;
    added.push({
      id,
      kind:OPENING_BOOKING_INBOX_KIND,
      title:'可開團',
      body:row.text,
      createdAt,
      optionId:row.id,
      pollCreatedAt:String(poll?.createdAt||'')
    });
    existing.add(id);
  }
  return normalizeSystemInbox([...added,...current]);
}

export function inboxSignature(inbox){
  return normalizeSystemInbox(inbox).map(item=>item.id).join('|');
}

export function unreadInboxCount(inbox,readIds=[]){
  const read=new Set((Array.isArray(readIds)?readIds:[]).map(id=>String(id||'')).filter(Boolean));
  return normalizeSystemInbox(inbox).filter(item=>!read.has(item.id)).length;
}

export function pendingOpeningInboxNotices(inbox=[],notifiedIds=[]){
  const sent=new Set((Array.isArray(notifiedIds)?notifiedIds:[]).map(id=>String(id||'')).filter(Boolean));
  return normalizeSystemInbox(inbox).filter(item=>item.kind===OPENING_BOOKING_INBOX_KIND&&item.optionId&&!sent.has(item.id));
}
