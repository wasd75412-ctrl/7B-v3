export const RACKET_BRANDS=['Yonex','Victor','Li-Ning','Kawasaki','Mizuno','Apacs','Fleet','RSL','Carlton','Babolat','Wilson','Gosen','Kumpoo','Hundred','Forza','Felet'];
export const RACKET_BRAND_OTHER='其他';
export const MAX_PLAYER_RACKETS=12;
export const RACKET_TENSION_UNIT='lbs';

const BRAND_ALIASES={
  yonex:'Yonex',yy:'Yonex',
  victor:'Victor',
  lining:'Li-Ning','li-ning':'Li-Ning','li ning':'Li-Ning','李寧':'Li-Ning','李宁':'Li-Ning',
  kawasaki:'Kawasaki',
  mizuno:'Mizuno',
  apacs:'Apacs',
  fleet:'Fleet',
  rsl:'RSL',
  carlton:'Carlton',
  babolat:'Babolat',
  wilson:'Wilson',
  gosen:'Gosen',
  kumpoo:'Kumpoo',kumpo:'Kumpoo',
  hundred:'Hundred',
  forza:'Forza',
  felet:'Felet'
};

function clip(value,max){
  return String(value??'').trim().slice(0,max);
}

export function emptyPlayerRacket(){
  return {brand:'',brandOther:'',model:'',string:'',tension:''};
}

export function normalizeRacketBrand(value){
  const text=clip(value,40);
  if(!text)return '';
  if(text===RACKET_BRAND_OTHER)return RACKET_BRAND_OTHER;
  const known=RACKET_BRANDS.find(brand=>brand.toLowerCase()===text.toLowerCase());
  if(known)return known;
  return BRAND_ALIASES[text.toLowerCase()]||text;
}

export function normalizeRacketTension(value){
  const text=clip(value,16).replace(/lbs?/ig,'').replace(/磅/g,'').trim();
  if(!text)return '';
  const match=text.match(/^\d+(?:\.\d+)?/);
  return match?match[0]:text.slice(0,8);
}

export function racketBrandLabel(racket){
  const brand=normalizeRacketBrand(racket?.brand);
  if(brand===RACKET_BRAND_OTHER)return clip(racket?.brandOther,40)||RACKET_BRAND_OTHER;
  return brand;
}

export function parseLegacyRacketName(value){
  const text=clip(value,80);
  if(!text)return {brand:'',brandOther:'',model:''};
  const lower=text.toLowerCase();
  const brands=[...RACKET_BRANDS].sort((a,b)=>b.length-a.length);
  for(const brand of brands){
    const token=brand.toLowerCase();
    if(lower===token)return {brand,brandOther:'',model:''};
    if(lower.startsWith(token+' ')||lower.startsWith(token+'·')||lower.startsWith(token+'/')){
      return {brand,brandOther:'',model:text.slice(brand.length).replace(/^[\s·/]+/,'').trim()};
    }
  }
  for(const [alias,brand] of Object.entries(BRAND_ALIASES)){
    if(lower===alias)return {brand,brandOther:'',model:''};
    if(lower.startsWith(alias+' ')){
      return {brand,brandOther:'',model:text.slice(alias.length).trim()};
    }
  }
  return {brand:'',brandOther:'',model:text};
}

export function normalizePlayerRacket(value){
  const source=value&&typeof value==='object'?value:{};
  let brand=normalizeRacketBrand(source.brand);
  let brandOther=clip(source.brandOther,40);
  let model=clip(source.model,60);
  if(!brand&&model){
    const parsed=parseLegacyRacketName(model);
    brand=parsed.brand;
    brandOther=parsed.brandOther;
    model=parsed.model||model;
  }
  if(brand&&brand!==RACKET_BRAND_OTHER&&!RACKET_BRANDS.includes(brand)){
    brandOther=brandOther||brand;
    brand=RACKET_BRAND_OTHER;
  }
  if(brand!==RACKET_BRAND_OTHER)brandOther='';
  return {
    brand,
    brandOther,
    model,
    string:clip(source.string??source.racketString,40),
    tension:normalizeRacketTension(source.tension??source.racketTension)
  };
}

export function playerRacketFilled(racket){
  const item=normalizePlayerRacket(racket);
  return !!(item.brand||item.brandOther||item.model||item.string||item.tension);
}

export function formatPlayerRacket(racket){
  const item=normalizePlayerRacket(racket);
  const name=[racketBrandLabel(item),item.model].filter(Boolean).join(' ');
  const tension=item.tension?`${item.tension}${RACKET_TENSION_UNIT}`:'';
  return [name,item.string,tension].filter(Boolean).join(' · ');
}

function legacyRacketEntry(name,tension,string){
  const parsed=parseLegacyRacketName(name);
  return normalizePlayerRacket({
    brand:parsed.brand,
    brandOther:parsed.brandOther,
    model:parsed.model||clip(name,60),
    tension,
    string
  });
}

function racketsFromLegacy(player){
  const rows=[];
  if(clip(player?.racket,80)||clip(player?.racketTension,16)||clip(player?.racketString,40)){
    rows.push(legacyRacketEntry(player?.racket,player?.racketTension,player?.racketString));
  }
  if(clip(player?.backupRacket,80)||clip(player?.backupTension,16)||clip(player?.backupString,40)){
    rows.push(legacyRacketEntry(player?.backupRacket,player?.backupTension,player?.backupString));
  }
  return rows.filter(playerRacketFilled);
}

function legacyFieldsFromRackets(rackets){
  const first=rackets[0]||emptyPlayerRacket();
  const second=rackets[1]||emptyPlayerRacket();
  const firstName=[racketBrandLabel(first),first.model].filter(Boolean).join(' ');
  const secondName=[racketBrandLabel(second),second.model].filter(Boolean).join(' ');
  return {
    racket:firstName,
    racketTension:first.tension?`${first.tension}${RACKET_TENSION_UNIT}`:'',
    racketString:first.string,
    backupRacket:secondName,
    backupTension:second.tension?`${second.tension}${RACKET_TENSION_UNIT}`:'',
    backupString:second.string
  };
}

function legacySignature(player){
  return [
    clip(player?.racket,80),
    normalizeRacketTension(player?.racketTension),
    clip(player?.racketString,40),
    clip(player?.backupRacket,80),
    normalizeRacketTension(player?.backupTension),
    clip(player?.backupString,40)
  ].join('|');
}

function hasLegacyRacketFields(player){
  return !!(clip(player?.racket,80)||clip(player?.backupRacket,80)||clip(player?.racketTension,16)||clip(player?.backupTension,16)||clip(player?.racketString,40)||clip(player?.backupString,40));
}

export function normalizePlayerRackets(player){
  const source=player&&typeof player==='object'?player:{};
  if(!Array.isArray(source.rackets))return racketsFromLegacy(source).slice(0,MAX_PLAYER_RACKETS);
  const rackets=source.rackets.map(normalizePlayerRacket).filter(playerRacketFilled).slice(0,MAX_PLAYER_RACKETS);
  const derived=legacyFieldsFromRackets(rackets);
  if(hasLegacyRacketFields(source)&&legacySignature(source)!==legacySignature(derived)){
    const extras=rackets.slice(2);
    return [...racketsFromLegacy(source),...extras].filter(playerRacketFilled).slice(0,MAX_PLAYER_RACKETS);
  }
  return rackets;
}

export function applyPlayerRackets(player,rackets){
  const next=normalizePlayerRackets({rackets:Array.isArray(rackets)?rackets:[]});
  return {...(player&&typeof player==='object'?player:{}),rackets:next,...legacyFieldsFromRackets(next)};
}

export function playerRacketSearchText(player){
  return normalizePlayerRackets(player).map(formatPlayerRacket).join(' ');
}

export function playerRacketSummary(player){
  const first=normalizePlayerRackets(player)[0];
  return first?formatPlayerRacket(first):'';
}
