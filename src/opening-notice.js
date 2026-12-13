export const OPENING_NOTICE_PLAYER='建昱';

export function openingNoticeText(option={},count=0){
  const match=String(option?.date||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const weekday=['日','一','二','三','四','五','六'];
  let when=String(option?.date||'');
  if(match){
    const day=new Date(Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3]))).getUTCDay();
    when=`${Number(match[2])}月${Number(match[3])}日（${weekday[day]}）`;
  }
  const time=String(option?.time||'').trim();
  const people=Math.max(0,Math.round(Number(count)||0));
  return {title:'可開團',body:`${when}${time?` ${time}`:''} 已有 ${people} 人`};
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

export function newestPlayerSubscription(records=[],playerIds=[]){
  return playerSubscriptions(records,playerIds)[0]||null;
}

