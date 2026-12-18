export function genderGroupingActive(rules={},dateKey=''){
  return rules?.genderGroupingEnabled!==false||!dateKey||String(rules?.genderGroupingOffDate||'')!==dateKey;
}

// Lite sync skips room writes during an open match, so an older snapshot can still have the previous choice.
// A higher epoch wins. Equal epochs still keep an in-match off choice ahead of a snapshot that says on.
export function keepGenderGroupingDuringMatch(localRules,incomingRules,{host=false,matchOpen=false,dateKey=''}={}){
  const incoming={...(incomingRules||{})};
  if(!host||!matchOpen)return incoming;
  const localEpoch=Number(localRules?.genderGroupingEpoch)||0,incomingEpoch=Number(incomingRules?.genderGroupingEpoch)||0;
  if(incomingEpoch>localEpoch)return incoming;
  if(localEpoch>incomingEpoch){
    return {...incoming,genderGroupingEnabled:localRules?.genderGroupingEnabled!==false,genderGroupingOffDate:String(localRules?.genderGroupingOffDate||''),genderGroupingEpoch:localEpoch};
  }
  if(genderGroupingActive(localRules,dateKey)||!genderGroupingActive(incoming,dateKey))return incoming;
  return {...incoming,genderGroupingEnabled:false,genderGroupingOffDate:String(localRules?.genderGroupingOffDate||dateKey)};
}

// The scoreboard applies a new id from the room document. The first id only arms the listener.
export function applyGenderRemoteToggle(localRules,incomingRules,{dateKey='',seenId='',armed=false}={}){
  const incoming={...(incomingRules||{})};
  const id=String(incoming.genderRemoteToggleId||'');
  if(!armed)return {rules:incoming,seenId:id,toggled:false};
  if(!id||id===String(seenId||''))return {rules:incoming,seenId:id||String(seenId||''),toggled:false};
  const active=genderGroupingActive(localRules,dateKey);
  const epoch=Math.max(Number(localRules?.genderGroupingEpoch)||0,Number(incoming.genderGroupingEpoch)||0)+1;
  return {
    toggled:true,
    seenId:id,
    rules:{
      ...incoming,
      genderGroupingEnabled:!active,
      genderGroupingOffDate:active?String(dateKey||''):'',
      genderGroupingEpoch:epoch,
      genderGroupingCommandId:id,
      genderRemoteToggleId:id
    }
  };
}

function teammatePair(team=[]){
  return [team[0],team[1]].filter(Boolean);
}

export function consecutiveTeammateGames(history=[],playerA,playerB){
  if(!playerA||!playerB||playerA===playerB)return 0;
  let streak=0;
  for(let index=history.length-1;index>=0;index--){
    const teams=Array.isArray(history[index]?.teams)?history[index].teams:[];
    const teamA=teams.findIndex(team=>Array.isArray(team)&&team.includes(playerA));
    const teamB=teams.findIndex(team=>Array.isArray(team)&&team.includes(playerB));
    if(teamA<0||teamB<0)continue;
    if(teamA!==teamB)break;
    streak++;
  }
  return streak;
}

export function lineupExceedsTeammateLimit(lineup=[],history=[],maxConsecutiveGames=2){
  if(lineup.length!==4||new Set(lineup).size!==4)return false;
  return [lineup.slice(0,2),lineup.slice(2,4)].some(team=>{
    const [playerA,playerB]=teammatePair(team);
    return consecutiveTeammateGames(history,playerA,playerB)>=maxConsecutiveGames;
  });
}

function pairingPenalty(lineup,history){
  return [lineup.slice(0,2),lineup.slice(2,4)].reduce((total,team)=>{
    const [playerA,playerB]=teammatePair(team);
    return total+consecutiveTeammateGames(history,playerA,playerB);
  },0);
}

function teammateGameCount(history=[],playerA,playerB){
  if(!playerA||!playerB||playerA===playerB)return 0;
  return history.reduce((total,match)=>{
    const teams=Array.isArray(match?.teams)?match.teams:[];
    return total+(teams.some(team=>Array.isArray(team)&&team.includes(playerA)&&team.includes(playerB))?1:0);
  },0);
}

function repeatPenalty(lineup,history){
  return [lineup.slice(0,2),lineup.slice(2,4)].reduce((total,team)=>{
    const [playerA,playerB]=teammatePair(team);
    return total+teammateGameCount(history,playerA,playerB);
  },0);
}

function hasMaleTeammates(lineup,genderByPlayer){
  return [lineup.slice(0,2),lineup.slice(2,4)].some(team=>team.length===2&&team.every(id=>genderByPlayer[id]==='male'));
}

function pairingKey(lineup){
  return [lineup.slice(0,2),lineup.slice(2,4)].map(team=>[...team].sort().join('|')).sort().join('/');
}

export function orientLineupToReference(lineup=[],reference=[]){
  if(lineup.length!==4||reference.length!==4)return [...lineup];
  const order=id=>reference.indexOf(id),referenceA=new Set(reference.slice(0,2));
  const teams=[lineup.slice(0,2),lineup.slice(2,4)].map(team=>[...team].sort((x,y)=>order(x)-order(y)));
  const stay=teams[0].filter(id=>referenceA.has(id)).length,moved=teams[1].filter(id=>referenceA.has(id)).length;
  const swap=moved>stay||(moved===stay&&teams[1].includes(reference[0]));
  return swap?[...teams[1],...teams[0]]:[...teams[0],...teams[1]];
}

function sideExcess(history=[],playerId){
  let excess=0;
  for(const match of history){
    const teams=Array.isArray(match?.teams)?match.teams:[];
    if(Array.isArray(teams[0])&&teams[0].includes(playerId))excess++;
    else if(Array.isArray(teams[1])&&teams[1].includes(playerId))excess--;
  }
  return excess;
}

export function balanceLineupSides(lineup=[],reference=[],history=[]){
  const oriented=orientLineupToReference(lineup,reference);
  if(oriented.length!==4)return oriented;
  const pairs=[oriented.slice(0,2),oriented.slice(2,4)];
  const excess=pair=>pair.reduce((total,id)=>total+sideExcess(history,id),0);
  if(excess(pairs[0])>excess(pairs[1]))return [...pairs[1],...pairs[0]];
  return oriented;
}

export function arrangeTeamsWithTeammateLimit(players=[],history=[],randomValue=0,maxConsecutiveGames=2,{genderGroupingEnabled=true,genderByPlayer={},keepLineup=false,avoidLineup=null}={}){
  const ids=[...new Set(players.filter(Boolean))].slice(0,4);
  if(ids.length!==4)return ids;
  const [a,b,c,d]=ids;
  const pairings=[[a,b,c,d],[a,c,b,d],[a,d,b,c]];
  const lineupMaleCount=ids.filter(id=>genderByPlayer[id]==='male').length;
  const genderSafe=!genderGroupingEnabled||lineupMaleCount===3?pairings:pairings.filter(lineup=>!hasMaleTeammates(lineup,genderByPlayer));
  const genderPool=genderSafe.length?genderSafe:pairings;
  const avoidKey=Array.isArray(avoidLineup)&&avoidLineup.length===4?pairingKey(avoidLineup):'';
  const changed=avoidKey?genderPool.filter(lineup=>pairingKey(lineup)!==avoidKey):genderPool;
  const genderCandidates=changed.length?changed:genderPool;
  const safe=genderCandidates.filter(lineup=>!lineupExceedsTeammateLimit(lineup,history,maxConsecutiveGames));
  const candidates=safe.length?safe:genderCandidates;
  const lowestRepeat=Math.min(...candidates.map(lineup=>repeatPenalty(lineup,history)));
  let pool=candidates.filter(lineup=>repeatPenalty(lineup,history)===lowestRepeat);
  if(!safe.length){
    const lowestStreak=Math.min(...pool.map(lineup=>pairingPenalty(lineup,history)));
    pool=pool.filter(lineup=>pairingPenalty(lineup,history)===lowestStreak);
  }
  if(keepLineup&&pool.some(lineup=>pairingKey(lineup)===pairingKey(ids)))return [...ids];
  const index=Math.abs(Number(randomValue)||0)%pool.length;
  return [...pool[index]];
}
