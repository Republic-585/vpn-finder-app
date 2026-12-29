// VPN Finder Partners portal. Telegram initData is verified server-side for every request.
const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const OWNER_ID = "7838131644";
const enc = new TextEncoder();
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
function out(data: unknown, status = 200) { return new Response(JSON.stringify(data), {status, headers:{...cors,"Content-Type":"application/json; charset=utf-8"}}); }

const PNG_SIGNATURE = new Uint8Array([137,80,78,71,13,10,26,10]);
const PNG_WIDTH = 512;
const PNG_HEIGHT = 512;
const PNG_ROW_BYTES = PNG_WIDTH * 4;
const PNG_RAW_BYTES = PNG_HEIGHT * (PNG_ROW_BYTES + 1);
const CRC_TABLE = (() => {
 const table = new Uint32Array(256);
 for (let n=0;n<256;n++) {
  let c=n;
  for (let k=0;k<8;k++) c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);
  table[n]=c>>>0;
 }
 return table;
})();
function crc32(bytes:Uint8Array) {
 let crc=0xffffffff;
 for (const byte of bytes) crc=CRC_TABLE[(crc^byte)&255]^(crc>>>8);
 return (crc^0xffffffff)>>>0;
}
function makePngChunk(type:string,data:Uint8Array) {
 const typeBytes=enc.encode(type),outBytes=new Uint8Array(12+data.length);
 const view=new DataView(outBytes.buffer);
 view.setUint32(0,data.length,false);
 outBytes.set(typeBytes,4);
 outBytes.set(data,8);
 const crcInput=new Uint8Array(typeBytes.length+data.length);
 crcInput.set(typeBytes);
 crcInput.set(data,typeBytes.length);
 view.setUint32(8+data.length,crc32(crcInput),false);
 return outBytes;
}
function paethPredictor(a:number,b:number,c:number) {
 const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);
 return pa<=pb&&pa<=pc?a:pb<=pc?b:c;
}
async function inflatePngData(compressed:Uint8Array) {
 const reader=new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
 const chunks:Uint8Array[]=[];
 let total=0;
 while(true) {
  const part=await reader.read();
  if(part.done)break;
  total+=part.value.length;
  if(total>PNG_RAW_BYTES) {
   await reader.cancel();
   throw new Error("PNG decompressed data exceeds the expected dimensions");
  }
  chunks.push(part.value);
 }
 if(total!==PNG_RAW_BYTES)throw new Error("PNG decompressed data has an invalid length");
 const result=new Uint8Array(total);
 let offset=0;
 for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}
 return result;
}
async function sanitizeLogoPng(bytes:Uint8Array) {
 if(bytes.length<45||!PNG_SIGNATURE.every((value,index)=>bytes[index]===value))throw new Error("Invalid PNG signature");
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let offset=8,seenHeader=false,seenData=false,ended=false,width=0,height=0;
 const idat:Uint8Array[]=[];
 while(offset<bytes.length) {
  if(offset+12>bytes.length)throw new Error("Truncated PNG chunk");
  const length=view.getUint32(offset,false);
  if(length>2*1024*1024||offset+12+length>bytes.length)throw new Error("Invalid PNG chunk length");
  const typeBytes=bytes.subarray(offset+4,offset+8);
  const type=String.fromCharCode(...typeBytes);
  const data=bytes.subarray(offset+8,offset+8+length);
  const crcInput=new Uint8Array(4+length);
  crcInput.set(typeBytes);
  crcInput.set(data,4);
  if(crc32(crcInput)!==view.getUint32(offset+8+length,false))throw new Error("PNG chunk checksum mismatch");
  if(!seenHeader) {
   if(type!=="IHDR"||length!==13)throw new Error("PNG header is missing");
   const header=new DataView(data.buffer,data.byteOffset,data.byteLength);
   width=header.getUint32(0,false);height=header.getUint32(4,false);
   if(width!==PNG_WIDTH||height!==PNG_HEIGHT||header.getUint8(8)!==8||header.getUint8(9)!==6||
      header.getUint8(10)!==0||header.getUint8(11)!==0||header.getUint8(12)!==0) {
    throw new Error("Only normalized 512x512 RGBA PNG images are accepted");
   }
   seenHeader=true;
  } else if(type==="IHDR") {
   throw new Error("Duplicate PNG header");
  } else if(type==="IDAT") {
   if(ended)throw new Error("PNG image data appears after the end marker");
   seenData=true;
   idat.push(data.slice());
  } else if(type==="IEND") {
   if(length!==0||!seenData)throw new Error("Invalid PNG end marker");
   ended=true;
   offset+=12+length;
   if(offset!==bytes.length)throw new Error("Unexpected data after PNG end marker");
   break;
  } else {
   const critical=(typeBytes[0]&32)===0;
   if(critical&&type!=="PLTE")throw new Error("Unsupported critical PNG chunk");
   if(seenData&&type!=="IDAT"&&type!=="IEND") {
    // Ancillary metadata is ignored and removed from the sanitized output.
   }
  }
  offset+=12+length;
 }
 if(!seenHeader||!seenData||!ended)throw new Error("Incomplete PNG image");
 const compressedLength=idat.reduce((sum,part)=>sum+part.length,0);
 if(!compressedLength||compressedLength>2*1024*1024)throw new Error("PNG image data size is invalid");
 const compressed=new Uint8Array(compressedLength);
 let compressedOffset=0;
 for(const part of idat){compressed.set(part,compressedOffset);compressedOffset+=part.length;}
 const filtered=await inflatePngData(compressed);
 const pixels=new Uint8Array(PNG_WIDTH*PNG_HEIGHT*4);
 let sourceOffset=0;
 for(let y=0;y<PNG_HEIGHT;y++) {
  const filter=filtered[sourceOffset++];
  if(filter>4)throw new Error("Unsupported PNG filter");
  const rowOffset=y*PNG_ROW_BYTES,previousOffset=rowOffset-PNG_ROW_BYTES;
  for(let x=0;x<PNG_ROW_BYTES;x++) {
   const raw=filtered[sourceOffset++],left=x>=4?pixels[rowOffset+x-4]:0;
   const up=y>0?pixels[previousOffset+x]:0;
   const upperLeft=y>0&&x>=4?pixels[previousOffset+x-4]:0;
   let predictor=0;
   if(filter===1)predictor=left;
   else if(filter===2)predictor=up;
   else if(filter===3)predictor=Math.floor((left+up)/2);
   else if(filter===4)predictor=paethPredictor(left,up,upperLeft);
   pixels[rowOffset+x]=(raw+predictor)&255;
  }
 }
 const scanlines=new Uint8Array(PNG_RAW_BYTES);
 for(let y=0;y<PNG_HEIGHT;y++) {
  const row=y*(PNG_ROW_BYTES+1);
  scanlines[row]=0;
  scanlines.set(pixels.subarray(y*PNG_ROW_BYTES,(y+1)*PNG_ROW_BYTES),row+1);
 }
 const compressedOutput=new Uint8Array(await new Response(
  new Blob([scanlines]).stream().pipeThrough(new CompressionStream("deflate"))
 ).arrayBuffer());
 const ihdr=new Uint8Array(13),ihdrView=new DataView(ihdr.buffer);
 ihdrView.setUint32(0,PNG_WIDTH,false);ihdrView.setUint32(4,PNG_HEIGHT,false);
 ihdr[8]=8;ihdr[9]=6;ihdr[10]=0;ihdr[11]=0;ihdr[12]=0;
 const chunks=[PNG_SIGNATURE,makePngChunk("IHDR",ihdr),makePngChunk("IDAT",compressedOutput),makePngChunk("IEND",new Uint8Array())];
 const totalLength=chunks.reduce((sum,chunk)=>sum+chunk.length,0),result=new Uint8Array(totalLength);
 let resultOffset=0;
 for(const chunk of chunks){result.set(chunk,resultOffset);resultOffset+=chunk.length;}
 return result;
}
function hex(b:ArrayBuffer){return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");}
function eq(a:string,b:string){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
async function mac(k:Uint8Array,m:string){const b=new ArrayBuffer(k.byteLength);new Uint8Array(b).set(k);const key=await crypto.subtle.importKey("raw",b,{name:"HMAC",hash:"SHA-256"},false,["sign"]);return crypto.subtle.sign("HMAC",key,enc.encode(m));}
async function verify(raw:string):Promise<Record<string,string>|null>{
 if(!raw||raw.length>16384||!BOT_TOKEN)return null;
 const p=new URLSearchParams(raw),v:Record<string,string>={};
 for(const [k,x] of p.entries()){if(Object.prototype.hasOwnProperty.call(v,k))return null;v[k]=x;}
 const h=v.hash||"",d=Number(v.auth_date),now=Math.floor(Date.now()/1000);
 if(!/^[a-f0-9]{64}$/i.test(h)||!Number.isSafeInteger(d)||d>now+60||now-d>86400)return null;
 const check=Object.keys(v).filter(k=>k!=="hash").sort().map(k=>k+"="+v[k]).join("\n");
 const secret=await mac(enc.encode("WebAppData"),BOT_TOKEN);
 return eq(hex(await mac(new Uint8Array(secret),check)),h.toLowerCase())?v:null;
}
function credentials(){try{const k=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");if(k.default)return {key:k.default,auth:""};}catch{}const k=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";return k?{key:k,auth:"Bearer "+k}:null;}
async function db(path:string,init:RequestInit={}){const c=credentials();if(!c||!SUPABASE_URL)throw new Error("Supabase credentials unavailable");const r=await fetch(SUPABASE_URL.replace(/\/$/,"")+"/rest/v1/"+path,{...init,headers:{apikey:c.key,...(c.auth?{Authorization:c.auth}:{}),"Content-Type":"application/json",...(init.headers||{})}});const s=await r.text();let v:any=null;try{v=s?JSON.parse(s):null;}catch{v=s;}if(!r.ok){console.error("partner-portal DB error",r.status,path);throw new Error("Database request failed");}return v;}
async function deliverImportantPwaNotification(telegramId:number,message:string) {
 let enabled=true;
 try {
  const rows=await db("notification_preferences?select=important_enabled&telegram_id=eq."+encodeURIComponent(telegramId)+"&limit=1");
  const preference=Array.isArray(rows)?rows[0]:null;
  enabled=preference?.important_enabled!==false;
 } catch {}
 if(!enabled)return {routed:false,enabled:false};
 const c=credentials();
 if(!c||!SUPABASE_URL)return {routed:false,enabled:true};
 try {
  const response=await fetch(SUPABASE_URL.replace(/\/$/,"")+"/functions/v1/pwa-push",{
   method:"POST",
   headers:{apikey:c.key,...(c.auth?{Authorization:c.auth}:{}),"Content-Type":"application/json"},
   body:JSON.stringify({
    action:"send",
    telegram_id:telegramId,
    category:"important_enabled",
    title:"Finder",
    body:message.slice(0,220),
    navigate:"https://republic-585.github.io/vpn-finder-app/"
   })
  });
  const result=await response.json().catch(()=>null);
  return {routed:response.ok&&result?.ok===true&&(result.delivered===true||result.attempted===true),enabled:true};
 } catch(error) {
  console.warn("PWA important notification unavailable",error instanceof Error?error.message:"unknown");
  return {routed:false,enabled:true};
 }
}

async function telegram(method:string,payload:Record<string,unknown>){
 const r=await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
 const v=await r.json().catch(()=>null);if(!r.ok||!v?.ok){console.error("partner invoice Telegram API failed",method,r.status);throw new Error("Не удалось создать счёт Telegram.");}return v.result;
}
const PLANS:Record<string,{days:number,months:number,price:number,label:string}>={"30":{days:30,months:0,price:199,label:"30 дней"},"180":{days:180,months:6,price:999,label:"6 месяцев"},"365":{days:365,months:12,price:1799,label:"1 год"}};
function addUtcMonths(start:Date,months:number){
 const result=new Date(start),day=result.getUTCDate();
 result.setUTCDate(1);
 result.setUTCMonth(result.getUTCMonth()+months);
 const lastDay=new Date(Date.UTC(result.getUTCFullYear(),result.getUTCMonth()+1,0)).getUTCDate();
 result.setUTCDate(Math.min(day,lastDay));
 return result;
}
const RUB_PER_STAR=1.07;
function clean(v:unknown,n:number){return typeof v==="string"?v.trim().slice(0,n):"";}
function url(v:unknown,telegram=true){const s=clean(v,2048);if(!s)return "";try{const candidate=s.startsWith("@")?"https://t.me/"+s.slice(1):s;const u=new URL(candidate);if(u.protocol!=="https:"||(!telegram&&/(^|\.)t\.me$/i.test(u.hostname)))return "";return candidate===s?s:candidate;}catch{return "";}}
function userFrom(v:Record<string,string>){try{const u=JSON.parse(v.user||"");return Number.isSafeInteger(u.id)&&u.id>0?u:null;}catch{return null;}}
function admin(id:number){return String(id)===OWNER_ID;}
async function hash(s:string){return hex(await crypto.subtle.digest("SHA-256",enc.encode(s)));}
function code(){return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");}
function slug(s:string){return s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9а-яё]+/gi,"-").replace(/^-+|-+$/g,"").slice(0,48)||"vpn";}
async function memberships(uid:number,pid?:string){const q="partner_memberships?select=id,partner_id,role,status&telegram_id=eq."+uid+"&status=eq.active"+(pid?"&partner_id=eq."+encodeURIComponent(pid):"");const r=await db(q);return Array.isArray(r)?r:[];}
async function stats(ids:string[]){return ids.length?await db("rpc/partner_dashboard_stats",{method:"POST",body:JSON.stringify({p_service_ids:ids,p_since:null})}):[];}
async function dashboard(uid:number){
 const ms=await memberships(uid),apps=await db("partner_applications?select=id,service_name,status,admin_note,payload,service_id,partner_id,plan_code,paid_at,published_at,expires_at,created_at,updated_at&applicant_telegram_id=eq."+uid+"&order=created_at.desc&limit=20");
 if(!ms.length)return {memberships:[],applications:Array.isArray(apps)?apps:[]};
 const result=[];
 for(const m of ms){
  const ps=await db("partners?select=id,name,status,created_at&id=eq."+m.partner_id+"&limit=1"),p=Array.isArray(ps)?ps[0]:null;if(!p)continue;
  const links=await db("partner_services?select=service_id,status,created_at&partner_id=eq."+p.id+"&order=created_at.desc");
  const ids=Array.isArray(links)?links.map((x:any)=>x.service_id):[];
  const services=ids.length?await db("vpn_services?select=id,name,slug,logo_url,website_url,description,min_price,min_price_rub,price_currency,devices_limit,countries_count,trial_days,traffic_limit,platforms,plans,features,whitelist_support,refund_policy,status,placement_plan_code,placement_published_at,placement_expires_at,updated_at&id=in.("+ids.map(encodeURIComponent).join(",")+")"):[];
  const programs=ids.length?await db("affiliate_programs?select=service_id,referral_url,commission_model,commission_value,commission_currency,confirmation_method,status&partner_id=eq."+p.id):[];
  const versions=ids.length?await db("partner_service_versions?select=id,service_id,version_number,status,moderator_note,created_at,reviewed_at&partner_id=eq."+p.id+"&order=created_at.desc&limit=30"):[];
  const integrations=ids.length?await db("partner_integrations?select=service_id,integration_type,status&partner_id=eq."+p.id):[];
  result.push({partner:p,role:m.role,links,services,programs,stats:await stats(ids),versions,integrations});
 }
 return {memberships:result,applications:Array.isArray(apps)?apps:[]};
}
async function makeService(app:any,pid:string){
 const p=app.payload||{},sid=app.service_id||"partner-"+app.id;
 if(!app.service_id){
  const price=p.min_price===""||p.min_price===null?null:Number(p.min_price);
  const devices=p.devices_limit===""||p.devices_limit===null?null:Number(p.devices_limit);
  const countries=p.countries_count===""||p.countries_count===null?null:Number(p.countries_count);
  const trial=p.trial_days===""||p.trial_days===null?null:Number(p.trial_days);
  await db("vpn_services?on_conflict=id",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({
   id:sid,slug:slug(app.service_name)+"-"+String(app.id).slice(0,6),name:app.service_name,
   bot_url:url(p.telegram_url)||null,referral_url:null,website_url:url(p.website_url,false)||null,logo_url:url(p.logo_url,false)||null,
   category_slug:clean(p.category_slug,48)||"vpn",type_slug:clean(p.type_slug,48)||(url(p.telegram_url)?"bot":"website"),
   description:clean(p.description,1500)||null,min_price:price!==null&&Number.isFinite(price)?Math.max(0,price):null,
   min_price_rub:p.price_currency==="RUB"&&price!==null&&Number.isFinite(price)?Math.round(Math.max(0,price)):null,
   price_currency:/^[A-Z]{3}$/.test(clean(p.price_currency,3))?p.price_currency:"RUB",
   devices_limit:devices!==null&&Number.isFinite(devices)?Math.max(1,Math.min(1000,Math.round(devices))):null,
   countries_count:countries!==null&&Number.isFinite(countries)?Math.max(1,Math.min(250,Math.round(countries))):null,
   trial_days:trial!==null&&Number.isFinite(trial)?Math.max(0,Math.min(365,Math.round(trial))):null,
   traffic_limit:clean(p.traffic_limit,120)||null,
   platforms:Array.isArray(p.platforms)?p.platforms.filter((x:unknown)=>typeof x==="string").map((x:string)=>clean(x,40)).filter(Boolean).slice(0,12):[],
   plans:Array.isArray(p.plans)?p.plans.slice(0,12):[],
   features:Array.isArray(p.features)?p.features.filter((x:unknown)=>typeof x==="string").map((x:string)=>clean(x,100)).filter(Boolean).slice(0,24):[],
   whitelist_support:p.whitelist_support===true,
   refund_policy:clean(p.refund_policy,500)||null,status:"draft",sort_order:0,
   source_urls:[url(p.website_url,false),url(p.telegram_url)].filter(Boolean),data_checked_at:null
  })});
  await db("partner_applications?id=eq."+encodeURIComponent(app.id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({partner_id:pid,service_id:sid,updated_at:new Date().toISOString()})});
 }
 await db("partner_services?on_conflict=partner_id,service_id",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({partner_id:pid,service_id:sid,status:"pending"})});
 return sid;
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return out({ok:false,error:"Method not allowed"},405);
 try{
  if(req.headers.get("content-type")?.toLowerCase().includes("multipart/form-data")){
   const requestSize=Number(req.headers.get("content-length")||0);if(requestSize>2*1024*1024+65536)return out({ok:false,error:"Размер логотипа не должен превышать 2 МБ."},413);
   const form=await req.formData(),raw=String(form.get("initData")||""),v=await verify(raw),u=v?userFrom(v):null;
   if(!u)return out({ok:false,error:"Telegram authorization is invalid or expired"},401);
   const file=form.get("file");
   if(!(file instanceof File)||!file.size)return out({ok:false,error:"Выберите файл логотипа."},400);
   if(file.size>2*1024*1024)return out({ok:false,error:"Размер логотипа не должен превышать 2 МБ."},413);
   if(file.type!=="image/png")return out({ok:false,error:"Изображение не прошло предварительную обработку."},415);
   const bytes=new Uint8Array(await file.arrayBuffer());
   let safeBytes:Uint8Array;
   try{
    safeBytes=await sanitizeLogoPng(bytes);
   }catch(error){
    console.error("partner logo decode failed",String(error));
    return out({ok:false,error:"Не удалось безопасно обработать изображение. Выберите другой файл."},415);
   }
   if(!safeBytes?.length||safeBytes.length>3*1024*1024)return out({ok:false,error:"После обработки изображение превышает допустимый размер."},413);
   const c=credentials();if(!c)throw new Error("Storage credentials unavailable");
   const path="pending/"+u.id+"/"+crypto.randomUUID()+".png";
   const uploaded=await fetch(SUPABASE_URL.replace(/\/$/,"")+"/storage/v1/object/vpn-service-logos/"+path,{
    method:"POST",headers:{apikey:c.key,...(c.auth?{Authorization:c.auth}:{}),"Content-Type":"image/png","Cache-Control":"31536000","x-upsert":"false"},body:safeBytes
   });
   if(!uploaded.ok){console.error("partner logo upload failed",uploaded.status);return out({ok:false,error:"Не удалось загрузить логотип. Попробуйте ещё раз."},502);}
   const logoUrl=SUPABASE_URL.replace(/\/$/,"")+"/storage/v1/object/public/vpn-service-logos/"+path;
   return out({ok:true,logo_url:logoUrl,logo_path:path});
  }
  const b=await req.json().catch(()=>null);if(!b||typeof b!=="object")return out({ok:false,error:"Invalid request"},400);
  const v=typeof b.initData==="string"?await verify(b.initData):null,u=v?userFrom(v):null;
  if(!u)return out({ok:false,error:"Telegram authorization is invalid or expired"},401);
  const uid=u.id as number,a=clean(b.action,40);

  if(a==="submit_application"){
   const name=clean(b.service_name,120),p=b.payload&&typeof b.payload==="object"&&!Array.isArray(b.payload)?b.payload:{};
   const category=clean(p.category_slug,48),type=clean(p.type_slug,48),contact=clean(p.contact_telegram,80),description=clean(p.description,1500);
   const isTelegramFormat=["bot","channel"].includes(type);
   const target=isTelegramFormat?url(p.telegram_url)||url(p.website_url):url(p.website_url,false)||url(p.telegram_url,false);
   const allowedCategories=["vpn","ai","tools","media","finance","learning","shopping","games"];
   const allowedTypes=["bot","channel","app","website","other"];
   if(name.length<2)return out({ok:false,error:"Укажите название сервиса."},400);
   if(!allowedCategories.includes(category))return out({ok:false,error:"Выберите категорию сервиса."},400);
   if(!allowedTypes.includes(type))return out({ok:false,error:"Выберите формат сервиса."},400);
   if(!target)return out({ok:false,error:isTelegramFormat?"Укажите корректную ссылку на бота или канал, например https://t.me/username.":"Укажите корректную ссылку на сервис с https://."},400);
   if(description.length<30)return out({ok:false,error:"Описание содержит "+description.length+" символов. Нужно не менее 30."},400);
   if(!/^@?[A-Za-z0-9_]{5,32}$/.test(contact))return out({ok:false,error:"Укажите Telegram для связи в формате @username."},400);
   const website=isTelegramFormat?"":url(p.website_url,false)||target;
   const telegramLink=isTelegramFormat?target:url(p.telegram_url);
   const number=(v,min,max)=>{if(v===""||v===null||v===undefined)return null;const n=Number(v);return Number.isFinite(n)&&n>=min&&n<=max?n:NaN;};
   const minPrice=number(p.min_price,0,100000000),devices=number(p.devices_limit,1,1000),countries=number(p.countries_count,1,250),trial=number(p.trial_days,0,365),commission=number(p.commission_value,0,100000000);
   if([minPrice,devices,countries,trial,commission].some(Number.isNaN))return out({ok:false,error:"Проверьте числовые характеристики и цены."},400);
   if([devices,countries,trial].some(v=>v!==null&&!Number.isInteger(v)))return out({ok:false,error:"Количество устройств, стран и дней должно быть целым числом."},400);
   const applicationId=clean(b.application_id,64),ms=await memberships(uid),payload={
    category_slug:category,type_slug:type,website_url:website,telegram_url:telegramLink,description,
    contact_telegram:contact,platforms:Array.isArray(p.platforms)?p.platforms.filter((x:unknown)=>typeof x==="string").map((x:string)=>clean(x,40)).filter(Boolean).slice(0,12):[],
    devices_limit:devices,countries_count:countries,trial_days:trial,traffic_limit:clean(p.traffic_limit,120),
    plans:Array.isArray(p.plans)?p.plans.slice(0,12):[],features:Array.isArray(p.features)?p.features.filter((x:unknown)=>typeof x==="string").map((x:string)=>clean(x,100)).filter(Boolean).slice(0,24):[],
    whitelist_support:p.whitelist_support===true,min_price:minPrice,price_currency:/^[A-Z]{3}$/.test(clean(p.price_currency,3))?p.price_currency:"RUB",
    refund_policy:clean(p.refund_policy,500),commission_model:["cpa","revshare","hybrid","manual"].includes(p.commission_model)?p.commission_model:"manual",
    commission_value:commission,commission_currency:/^[A-Z]{3}$/.test(clean(p.commission_currency,3))?p.commission_currency:"RUB",
    confirmation_method:["manual","api","webhook","import"].includes(p.confirmation_method)?p.confirmation_method:"manual"
   };
   let application:any=null;
   if(applicationId){
    const existingRows=await db("partner_applications?select=id,status,partner_id&applicant_telegram_id=eq."+uid+"&id=eq."+encodeURIComponent(applicationId)+"&limit=1"),existing=Array.isArray(existingRows)?existingRows[0]:null;
    if(!existing||!["draft","changes_requested"].includes(existing.status))return out({ok:false,error:"Эту заявку нельзя изменить."},409);
    const updated=await db("partner_applications?id=eq."+encodeURIComponent(applicationId),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({partner_id:ms[0]?.partner_id||existing.partner_id||null,service_name:name,payload,status:existing.status==="draft"?"draft":"submitted",admin_note:null,updated_at:new Date().toISOString()})});
    application=Array.isArray(updated)?updated[0]:null;
    if(existing.status==="changes_requested")return out({ok:true,application});
   }
   const planCode=clean(b.plan_code,3),plan=PLANS[planCode];
   if(!plan)return out({ok:false,error:"Выберите тариф размещения на промоэкране."},400);
   const stars=Math.ceil(plan.price/RUB_PER_STAR);
   const prev=await db("partner_applications?select=id,status,partner_id&applicant_telegram_id=eq."+uid+"&status=in.(draft,submitted,reviewing,changes_requested,approved)&order=created_at.desc&limit=1");
   const previous=Array.isArray(prev)?prev[0]:null;
   if(previous&&previous.status!=="draft")return out({ok:false,error:"У вас уже есть заявка в работе."},409);
   if(!application&&previous?.status==="draft"){
    const updated=await db("partner_applications?id=eq."+encodeURIComponent(previous.id)+"&applicant_telegram_id=eq."+uid+"&status=eq.draft",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({partner_id:ms[0]?.partner_id||previous.partner_id||null,service_name:name,payload,updated_at:new Date().toISOString()})});
    application=Array.isArray(updated)?updated[0]:null;
   }else if(!application){
    const row=await db("partner_applications",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({applicant_telegram_id:uid,partner_id:ms[0]?.partner_id||null,application_type:"new_service",service_name:name,payload,status:"draft"})});
    application=Array.isArray(row)?row[0]:null;
   }
   if(!application?.id)return out({ok:false,error:"Не удалось сохранить заявку."},502);
   await db("partner_application_payments?application_id=eq."+encodeURIComponent(application.id)+"&status=eq.pending",{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"expired"})});
   const invoicePayload=crypto.randomUUID();
   await db("partner_application_payments",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({application_id:application.id,telegram_id:uid,plan_code:planCode,plan_days:plan.days,plan_months:plan.months||null,amount_rub:plan.price,amount_stars:stars,currency:"XTR",invoice_payload:invoicePayload,status:"pending"})});
   try{
    const invoice=await telegram("createInvoiceLink",{title:"Размещение в каталоге Finder",description:"Размещение сервиса в каталоге Finder на "+plan.label,payload:invoicePayload,currency:"XTR",prices:[{label:"Размещение · "+plan.label,amount:stars}]});
    return out({ok:true,application,invoice_url:invoice,amount_rub:plan.price});
   }catch(error){
    await db("partner_application_payments?invoice_payload=eq."+encodeURIComponent(invoicePayload),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"expired"})});
    throw error;
   }
  }
  if(a==="create_renewal_invoice"){
   const pid=clean(b.partner_id,64),sid=clean(b.service_id,100),planCode=clean(b.plan_code,3),plan=PLANS[planCode];
   if(!plan)return out({ok:false,error:"Выберите срок продления."},400);
   if(!(await memberships(uid,pid)).length)return out({ok:false,error:"Доступ к кабинету не подтверждён."},403);
   const rows=await db("partner_applications?select=id,service_name,status,partner_id,service_id,expires_at&applicant_telegram_id=eq."+uid+"&partner_id=eq."+encodeURIComponent(pid)+"&service_id=eq."+encodeURIComponent(sid)+"&status=in.(published,expired)&limit=1");
   const app=Array.isArray(rows)?rows[0]:null;
   if(!app)return out({ok:false,error:"Продление для этого сервиса сейчас недоступно."},404);
   const linked=await db("partner_services?select=id&partner_id=eq."+encodeURIComponent(pid)+"&service_id=eq."+encodeURIComponent(sid)+"&limit=1");
   if(!Array.isArray(linked)||!linked.length)return out({ok:false,error:"Сервис не найден в кабинете."},404);
   await db("partner_application_payments?application_id=eq."+encodeURIComponent(app.id)+"&status=eq.pending",{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"expired"})});
   const invoicePayload=crypto.randomUUID(),stars=Math.ceil(plan.price/RUB_PER_STAR);
   await db("partner_application_payments",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({
    application_id:app.id,telegram_id:uid,plan_code:planCode,plan_days:plan.days,plan_months:plan.months||null,
    amount_rub:plan.price,amount_stars:stars,currency:"XTR",invoice_payload:invoicePayload,
    payment_type:"renewal",status:"pending"
   })});
   try{
    const invoice=await telegram("createInvoiceLink",{title:"Продление размещения Finder",description:"Продление размещения сервиса «"+String(app.service_name||"").slice(0,100)+"» на "+plan.label,payload:invoicePayload,currency:"XTR",prices:[{label:"Продление · "+plan.label,amount:stars}]});
    return out({ok:true,invoice_url:invoice,amount_rub:plan.price});
   }catch(error){
    await db("partner_application_payments?invoice_payload=eq."+encodeURIComponent(invoicePayload),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"expired"})});
    throw error;
   }
  }
  if(a==="dashboard")return out({ok:true,...await dashboard(uid)});
  if(a==="invite_accept"){
   const c=clean(b.code,128);if(c.length<20)return out({ok:false,error:"Код приглашения недействителен."},400);
   const rows=await db("partner_invites?select=id,partner_id,preassigned_telegram_id,created_by_telegram_id,expires_at,accepted_at,revoked_at&invite_code_hash=eq."+await hash(c)+"&limit=1"),i=Array.isArray(rows)?rows[0]:null;
   if(!i||i.accepted_at||i.revoked_at||new Date(i.expires_at).getTime()<Date.now())return out({ok:false,error:"Приглашение недействительно или истекло."},404);
   if(i.preassigned_telegram_id&&Number(i.preassigned_telegram_id)!==uid)return out({ok:false,error:"Приглашение предназначено другому аккаунту."},403);
   if(!(await memberships(uid,i.partner_id)).length)await db("partner_memberships",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({partner_id:i.partner_id,telegram_id:uid,role:"owner",status:"active",invited_by_telegram_id:i.created_by_telegram_id})});
   await db("partner_invites?id=eq."+i.id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({accepted_at:new Date().toISOString(),accepted_by_telegram_id:uid})});
   await db("partners?id=eq."+i.partner_id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"active",updated_at:new Date().toISOString()})});
   return out({ok:true});
  }
  if(a==="request_update"){
   const pid=clean(b.partner_id,64),sid=clean(b.service_id,100);
   if(!(await memberships(uid,pid)).length)return out({ok:false,error:"Доступ не подтверждён."},403);
   const linked=await db("partner_services?select=id&partner_id=eq."+pid+"&service_id=eq."+encodeURIComponent(sid)+"&status=eq.active&limit=1");
   if(!Array.isArray(linked)||!linked.length)return out({ok:false,error:"Сервис не найден."},404);
   const latest=await db("partner_service_versions?select=version_number&service_id=eq."+encodeURIComponent(sid)+"&order=version_number.desc&limit=1");
   const ver=(Array.isArray(latest)&&latest[0]?Number(latest[0].version_number):0)+1,p=b.payload&&typeof b.payload==="object"&&!Array.isArray(b.payload)?b.payload:{};
   const number=(v,min,max)=>{if(v===""||v===null||v===undefined)return null;const n=Number(v);return Number.isFinite(n)&&n>=min&&n<=max?n:NaN;};
   const price=number(p.min_price,0,100000000),devices=number(p.devices_limit,1,1000),countries=number(p.countries_count,1,250),trial=number(p.trial_days,0,365);
   if([price,devices,countries,trial].some(Number.isNaN))return out({ok:false,error:"Проверьте числовые характеристики и цены."},400);
   if([devices,countries,trial].some(v=>v!==null&&!Number.isInteger(v)))return out({ok:false,error:"Количество устройств, стран и дней должно быть целым числом."},400);
   const payload={
    name:clean(p.name,120),website_url:url(p.website_url,false),description:clean(p.description,1500),logo_url:url(p.logo_url,false),
    min_price:price,price_currency:/^[A-Z]{3}$/.test(clean(p.price_currency,3))?p.price_currency:"RUB",
    devices_limit:devices,countries_count:countries,trial_days:trial,traffic_limit:clean(p.traffic_limit,120),
    platforms:Array.isArray(p.platforms)?p.platforms.filter((x:unknown)=>typeof x==="string").map((x:string)=>clean(x,40)).filter(Boolean).slice(0,12):[],
    plans:Array.isArray(p.plans)?p.plans.slice(0,12):[],
    features:Array.isArray(p.features)?p.features.filter((x:unknown)=>typeof x==="string").map((x:string)=>clean(x,100)).filter(Boolean).slice(0,24):[],
    whitelist_support:p.whitelist_support===true,refund_policy:clean(p.refund_policy,500)
   };
   const row=await db("partner_service_versions",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({partner_id:pid,service_id:sid,submitted_by_telegram_id:uid,version_number:ver,payload,status:"pending"})});
   return out({ok:true,version:Array.isArray(row)?row[0]:null});
  }
  if(!admin(uid))return out({ok:false,error:"Forbidden"},403);

  if(a==="admin_update_application"){
   const id=clean(b.application_id,64),name=clean(b.service_name,120),input=b.payload&&typeof b.payload==="object"&&!Array.isArray(b.payload)?b.payload:{};
   const rows=await db("partner_applications?select=id,status,payload,service_id&id=eq."+encodeURIComponent(id)+"&limit=1"),app=Array.isArray(rows)?rows[0]:null;
   if(!app||!["submitted","reviewing","changes_requested","approved"].includes(app.status))return out({ok:false,error:"Заявку нельзя редактировать в текущем статусе."},409);
   if(name.length<2)return out({ok:false,error:"Укажите название сервиса."},400);
   const category=clean(input.category_slug,48),type=clean(input.type_slug,48);
   const [catRows,typeRows]=await Promise.all([
    db("catalog_categories?select=slug&slug=eq."+encodeURIComponent(category)+"&is_active=eq.true&limit=1"),
    db("catalog_service_types?select=slug&slug=eq."+encodeURIComponent(type)+"&is_active=eq.true&limit=1")
   ]);
   if(!Array.isArray(catRows)||!catRows.length||!Array.isArray(typeRows)||!typeRows.length)return out({ok:false,error:"Выберите доступные категорию и формат сервиса."},400);
   const num=(v,min,max)=>{if(v===""||v===null||v===undefined)return null;const n=Number(v);return Number.isFinite(n)&&n>=min&&n<=max?n:NaN;};
   const minPrice=num(input.min_price,0,100000000),devices=num(input.devices_limit,1,1000),countries=num(input.countries_count,1,250),trial=num(input.trial_days,0,365);
   if([minPrice,devices,countries,trial].some(Number.isNaN))return out({ok:false,error:"Проверьте числовые поля карточки."},400);
   const payload={...(app.payload||{}),website_url:url(input.website_url,false),telegram_url:url(input.telegram_url),description:clean(input.description,1500),logo_url:url(input.logo_url,false),category_slug:category,type_slug:type,min_price:minPrice,price_currency:/^[A-Z]{3}$/.test(clean(input.price_currency,3))?input.price_currency:"RUB",devices_limit:devices,countries_count:countries,trial_days:trial,traffic_limit:clean(input.traffic_limit,120),platforms:Array.isArray(input.platforms)?input.platforms.filter((x:unknown)=>typeof x==="string").map((x:string)=>clean(x,40)).filter(Boolean).slice(0,12):[],plans:Array.isArray(input.plans)?input.plans.slice(0,12):[],features:Array.isArray(input.features)?input.features.filter((x:unknown)=>typeof x==="string").map((x:string)=>clean(x,100)).filter(Boolean).slice(0,24):[],whitelist_support:input.whitelist_support===true,refund_policy:clean(input.refund_policy,500)};
   if(!payload.website_url)return out({ok:false,error:"Укажите корректный HTTPS-сайт."},400);
   const updated=await db("partner_applications?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({service_name:name,payload,updated_at:new Date().toISOString()})});
   if(app.service_id){
    const price=minPrice!==null?Math.max(0,minPrice):null;
    await db("vpn_services?id=eq."+encodeURIComponent(app.service_id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({
     name,website_url:payload.website_url,bot_url:payload.telegram_url||null,logo_url:payload.logo_url||null,
     description:payload.description||null,category_slug:category,type_slug:type,min_price:price,
     min_price_rub:payload.price_currency==="RUB"&&price!==null?Math.round(price):null,price_currency:payload.price_currency,
     devices_limit:devices,countries_count:countries,trial_days:trial,traffic_limit:payload.traffic_limit||null,
     platforms:payload.platforms,plans:payload.plans,features:payload.features,whitelist_support:payload.whitelist_support,
     refund_policy:payload.refund_policy||null,updated_at:new Date().toISOString()
    })});
   }
   return out({ok:true,application:Array.isArray(updated)?updated[0]:null});
  }
  if(a==="admin_list"){
   const [apps,versions,partners,invites,categories,types]=await Promise.all([
    db("partner_applications?select=*&order=created_at.desc&limit=100"),
    db("partner_service_versions?select=*&order=created_at.desc&limit=100"),
    db("partners?select=*&order=created_at.desc&limit=100"),
    db("partner_invites?select=id,partner_id,preassigned_telegram_id,expires_at,accepted_at,revoked_at,created_at&order=created_at.desc&limit=100"),
    db("catalog_categories?select=slug,name_ru&is_active=eq.true&order=sort_order.asc"),
    db("catalog_service_types?select=slug,name_ru&is_active=eq.true&order=sort_order.asc")
   ]);
   return out({ok:true,applications:apps,versions,partners,invites,categories,types});
  }
  if(a==="admin_review"){
   const id=clean(b.application_id,64),decision=clean(b.decision,32),note=clean(b.note,1000);
   const rows=await db("partner_applications?select=*&id=eq."+encodeURIComponent(id)+"&limit=1"),app=Array.isArray(rows)?rows[0]:null;
   if(!app)return out({ok:false,error:"Заявка не найдена."},404);
   if(["changes_requested","rejected"].includes(decision)){
    if(app.status==="rejected")return out({ok:false,error:"Заявка уже отклонена."},409);
    if(decision==="rejected"){
     if(!note)return out({ok:false,error:"Укажите причину отклонения."},400);
     const paidRows=await db("partner_application_payments?select=id,telegram_id,telegram_payment_charge_id,status&application_id=eq."+encodeURIComponent(id)+"&status=in.(paid,refunded)&order=paid_at.desc&limit=1");
     const payment=Array.isArray(paidRows)?paidRows[0]:null;
     if(payment?.status==="paid"&&payment.telegram_payment_charge_id){
      try{
       await telegram("refundStarPayment",{user_id:Number(payment.telegram_id),telegram_payment_charge_id:payment.telegram_payment_charge_id});
       await db("partner_application_payments?id=eq."+encodeURIComponent(payment.id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"refunded",refunded_at:new Date().toISOString()})});
      }catch(error){console.error("Partner application Stars refund failed",error instanceof Error?error.message:"unknown");return out({ok:false,error:"Не удалось вернуть Stars. Заявка пока не отклонена."},502);}
     }
     await db("partner_applications?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"rejected",admin_note:note,reviewed_by_telegram_id:uid,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()})});
     const rejectionText="Заявка «"+String(app.service_name||"Ваш сервис").slice(0,120)+"» отклонена.\\nПричина: "+note+(payment?.status==="paid"?"\\nОплата возвращена в Stars.":"");
      const notificationRoute=await deliverImportantPwaNotification(Number(app.applicant_telegram_id),rejectionText);
      try{await telegram("sendMessage",{chat_id:Number(app.applicant_telegram_id),text:rejectionText,disable_notification:!notificationRoute.enabled||notificationRoute.routed});}catch(error){console.warn("Partner rejection notification failed");}
     return out({ok:true,refunded:payment?.status==="paid"});
    }
    await db("partner_applications?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:decision,admin_note:note,reviewed_by_telegram_id:uid,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()})});
    return out({ok:true});
   }
   if(decision!=="approved"||["approved","published"].includes(app.status))return out({ok:false,error:"Невозможно изменить статус заявки."},409);
   let partner:any=null;
   if(app.partner_id){const existing=await db("partners?select=id,name,status&id=eq."+encodeURIComponent(app.partner_id)+"&limit=1");partner=Array.isArray(existing)?existing[0]:null;}
   else {const pr=await db("partners",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({name:app.service_name,status:"active"})});partner=Array.isArray(pr)?pr[0]:null;if(partner?.id)await db("partner_applications?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({partner_id:partner.id,updated_at:new Date().toISOString()})});}
   if(!partner?.id)throw new Error("Partner create failed");
   if(!(await memberships(Number(app.applicant_telegram_id),partner.id)).length)await db("partner_memberships",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({partner_id:partner.id,telegram_id:app.applicant_telegram_id,role:"owner",status:"active",invited_by_telegram_id:uid})});
   const sid=await makeService(app,partner.id);
   await db("partner_applications?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({partner_id:partner.id,service_id:sid,status:"approved",admin_note:note,reviewed_by_telegram_id:uid,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()})});
   const approvalText="Заявка «"+String(app.service_name||"Ваш сервис").slice(0,120)+"» одобрена. Сервис создан и ожидает публикации.";
   const approvalRoute=await deliverImportantPwaNotification(Number(app.applicant_telegram_id),approvalText);
   try{await telegram("sendMessage",{chat_id:Number(app.applicant_telegram_id),text:approvalText,disable_notification:!approvalRoute.enabled||approvalRoute.routed});}catch(error){console.warn("Partner approval notification failed");}
   return out({ok:true,partner_id:partner.id,service_id:sid,publication:"pending"});
  }
  if(a==="admin_publish"){
   const id=clean(b.application_id,64),rows=await db("partner_applications?select=id,partner_id,service_id,applicant_telegram_id,service_name,status,payload,plan_code,paid_at&id=eq."+encodeURIComponent(id)+"&limit=1");
   const app=Array.isArray(rows)?rows[0]:null;
   if(!app||app.status!=="approved"||!app.partner_id||!app.service_id)return out({ok:false,error:"Заявка не готова к публикации."},409);
   const paidRows=await db("partner_application_payments?select=plan_code,plan_days,plan_months,paid_at,status,payment_type&application_id=eq."+encodeURIComponent(id)+"&status=eq.paid&order=paid_at.desc&limit=1");
   const payment=Array.isArray(paidRows)?paidRows[0]:null;
   if(!payment||!Number.isInteger(Number(payment.plan_days))||Number(payment.plan_days)<1)return out({ok:false,error:"Не найдена подтверждённая оплата размещения."},409);
   const ref=url(b.referral_url);
   if(!ref)return out({ok:false,error:"Укажите действующую HTTPS-партнёрскую ссылку."},400);
   const p=app.payload||{},publishedAt=new Date(),months=Number(payment.plan_months)||0,expiresAt=months>0?addUtcMonths(publishedAt,months):new Date(publishedAt.getTime()+Number(payment.plan_days)*86400000);
   const publishedIso=publishedAt.toISOString(),expiresIso=expiresAt.toISOString();
   await db("affiliate_programs?on_conflict=partner_id,service_id",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({
    partner_id:app.partner_id,service_id:app.service_id,referral_url:ref,
    commission_model:["cpa","revshare","hybrid","manual"].includes(p.commission_model)?p.commission_model:"manual",
    commission_value:p.commission_value!==null&&p.commission_value!==undefined&&Number.isFinite(Number(p.commission_value))?Number(p.commission_value):null,
    commission_currency:/^[A-Z]{3}$/.test(clean(p.commission_currency,3))?p.commission_currency:"RUB",
    confirmation_method:["manual","api","webhook","import"].includes(p.confirmation_method)?p.confirmation_method:"manual",status:"active"
   })});
   await db("vpn_services?id=eq."+encodeURIComponent(app.service_id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({
    status:"active",referral_url:ref,placement_plan_code:payment.plan_code,
    placement_published_at:publishedIso,placement_expires_at:expiresIso,updated_at:publishedIso
   })});
   await db("partner_services?partner_id=eq."+app.partner_id+"&service_id=eq."+encodeURIComponent(app.service_id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"active"})});
   await db("partners?id=eq."+app.partner_id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"active",updated_at:publishedIso})});
   await db("partner_applications?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({
    status:"published",plan_code:payment.plan_code,paid_at:payment.paid_at||app.paid_at||publishedIso,
    published_at:publishedIso,expires_at:expiresIso,updated_at:publishedIso
   })});
   const publishedText="Сервис «"+String(app.service_name||"Ваш сервис").slice(0,120)+"» опубликован в каталоге Finder.";
    const publishedRoute=await deliverImportantPwaNotification(Number(app.applicant_telegram_id),publishedText);
    try{await telegram("sendMessage",{chat_id:Number(app.applicant_telegram_id),text:publishedText,disable_notification:!publishedRoute.enabled||publishedRoute.routed});}catch(error){console.warn("Partner publication notification failed");}
    return out({ok:true,published_at:publishedIso,expires_at:expiresIso});
  }
  if(a==="admin_version_review"){
   const id=clean(b.version_id,64),decision=clean(b.decision,32),note=clean(b.note,1000);
   const rows=await db("partner_service_versions?select=*&id=eq."+encodeURIComponent(id)+"&limit=1"),ver=Array.isArray(rows)?rows[0]:null;
   if(!ver||!["approved","changes_requested","rejected"].includes(decision))return out({ok:false,error:"Изменение не найдено."},404);
   if(decision==="approved"){
    const p=ver.payload||{},patch:any={updated_at:new Date().toISOString()};
    if(typeof p.name==="string")patch.name=clean(p.name,120);
    if(typeof p.description==="string")patch.description=clean(p.description,1500);
    if(typeof p.website_url==="string")patch.website_url=url(p.website_url,false)||null;
    if(typeof p.logo_url==="string")patch.logo_url=url(p.logo_url,false)||null;
    if(p.devices_limit!==undefined)patch.devices_limit=p.devices_limit===null?null:Number(p.devices_limit);
    if(typeof p.traffic_limit==="string")patch.traffic_limit=clean(p.traffic_limit,120)||null;
    if(typeof p.whitelist_support==="boolean")patch.whitelist_support=p.whitelist_support;
    if(Array.isArray(p.features))patch.features=p.features.filter((x:unknown)=>typeof x==="string").map((x:string)=>clean(x,100)).filter(Boolean).slice(0,24);
    if(Array.isArray(p.platforms))patch.platforms=p.platforms.filter((x:unknown)=>typeof x==="string").map((x:string)=>clean(x,40)).filter(Boolean).slice(0,12);
    if(Array.isArray(p.plans))patch.plans=p.plans.slice(0,12);
    if(p.min_price!==undefined){patch.min_price=p.min_price===null?null:Number(p.min_price);patch.min_price_rub=p.price_currency==="RUB"&&p.min_price!==null?Math.round(Number(p.min_price)):null;}
    if(typeof p.price_currency==="string"&&/^[A-Z]{3}$/.test(p.price_currency))patch.price_currency=p.price_currency;
    if(p.trial_days!==undefined)patch.trial_days=p.trial_days===null?null:Number(p.trial_days);
    if(p.countries_count!==undefined)patch.countries_count=p.countries_count===null?null:Number(p.countries_count);
    if(typeof p.refund_policy==="string")patch.refund_policy=clean(p.refund_policy,500)||null;
    await db("vpn_services?id=eq."+encodeURIComponent(ver.service_id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify(patch)});
   }
   await db("partner_service_versions?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:decision,moderator_note:note,reviewed_by_telegram_id:uid,reviewed_at:new Date().toISOString()})});
   return out({ok:true});
  }
  if(a==="admin_invite_create"){
   const name=clean(b.partner_name,120),tid=b.telegram_id?Number(b.telegram_id):null;
   if(name.length<2||(tid!==null&&(!Number.isSafeInteger(tid)||tid<=0)))return out({ok:false,error:"Проверьте название и Telegram ID."},400);
   const pr=await db("partners",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({name,status:"pending"})}),p=Array.isArray(pr)?pr[0]:null;
   if(!p?.id)throw new Error("Invite partner create failed");
   const c=code();await db("partner_invites",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({partner_id:p.id,invite_code_hash:await hash(c),preassigned_telegram_id:tid,created_by_telegram_id:uid,expires_at:new Date(Date.now()+7*86400000).toISOString()})});
   return out({ok:true,code:c,partner_id:p.id,expires_in_days:7});
  }
  return out({ok:false,error:"Unknown action"},400);
 }catch(e){console.error("Partner portal failed",e instanceof Error?e.message:"unknown");return out({ok:false,error:"Не удалось выполнить запрос. Попробуйте ещё раз."},502);}
});