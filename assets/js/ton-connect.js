(() => {
function removeTonConnectReducedMotionOverride(root=document){
  const style=root.querySelector?.("style#_goober");
  if(!style)return;
  const before=style.textContent||"";
  const after=before.replace(/@media\s*\([^)]*\)\s*\{\s*\.go1781161577::before\s*\{\s*display\s*:\s*none\s*;\s*\}\s*\}/g,"");
  if(after!==before)style.textContent=after;
}
removeTonConnectReducedMotionOverride();
if(document.head&&"MutationObserver"in window){
  const tonConnectStyleObserver=new MutationObserver(records=>{
    if(records.some(record=>record.type==="childList"||record.target?.parentElement?.id==="_goober"||record.target?.id==="_goober")){
      removeTonConnectReducedMotionOverride();
    }
  });
  tonConnectStyleObserver.observe(document.head,{childList:true,subtree:true,characterData:true});
}
const MANIFEST_URL="https://republic-585.github.io/vpn-finder-app/tonconnect-manifest.json",RETURN_URL="https://t.me/vpn_view_bot?startapp",API="https://tonapi.io/v2";
const tr=value=>window.finderTranslate?.(value)||value;
const $=id=>document.getElementById(id),connect=$("ton-wallet-connect"),content=$("wallet-screen-content"),disconnect=$("ton-wallet-disconnect"),profile=$("profile-wallet-state");
if(!content)return;
let ui=null,wallet=null,address="",busy=false,walletEvents=[];
const PENDING_WALLET_OPEN_KEY="finder-wallet-open-after-ton-connect";
function hasPendingWalletOpen(){try{const stamp=Number(localStorage.getItem(PENDING_WALLET_OPEN_KEY)||0);return stamp>0&&Date.now()-stamp<180000}catch(_){return false}}
function clearPendingWalletOpen(){try{localStorage.removeItem(PENDING_WALLET_OPEN_KEY)}catch(_){}}
function openWalletScreen(){clearPendingWalletOpen();if(typeof window.showFinderScreen==="function"){window.showFinderScreen("wallet");window.dispatchEvent(new Event("finder:wallet-screen-open"))}else{window.finderTonWalletPendingOpen=true}}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=(v,n=4)=>new Intl.NumberFormat(window.finderGetLanguage?.()==="en"?"en-US":"ru-RU",{maximumFractionDigits:n}).format(v);
const friendly=w=>{const a=w?.account?.address||"",f=window.TON_CONNECT_UI?.toUserFriendlyAddress;try{return f?f(a,w.account.chain==="-3"):a}catch(_){return a}};
const fiat=v=>typeof v==="number"&&Number.isFinite(v)?new Intl.NumberFormat(window.finderGetLanguage?.()==="en"?"en-US":"ru-RU",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(v):"";
function theme(){if(!ui)return;const dark=document.documentElement.dataset.theme!=="light",t=window.TON_CONNECT_UI?.THEME||{};ui.uiOptions={language:window.finderGetLanguage?.()==="en"?"en":"ru",uiPreferences:{theme:dark?(t.DARK||"DARK"):(t.LIGHT||"LIGHT")},actionsConfiguration:{twaReturnUrl:RETURN_URL,returnStrategy:"back"}}}
async function api(path){const r=await fetch(API+path,{headers:{accept:"application/json"}});if(!r.ok)throw Error(r.status===429?"Слишком много запросов. Попробуйте позже.":"Сервис данных временно недоступен.");return r.json()}
function setWalletPage(title,explorer=false){const heading=document.querySelector("#screen-wallet .wallet-page-heading h1"),actions=document.querySelector("#screen-wallet .wallet-heading-actions");if(heading)heading.textContent=title;if(actions)actions.hidden=explorer;window.finderWalletExplorerOpen=explorer;window.finderWalletExplorerDetailOpen=false;const back=window.Telegram?.WebApp?.BackButton;back?.show?.()}
window.finderWalletExplorerBack=()=>{if(!window.finderWalletExplorerOpen)return;if(window.finderWalletExplorerDetailOpen)renderExplorer();else load()};
function disconnected(){setWalletPage("Кошелёк");window.finderTonWalletConnected=false;if(profile)profile.textContent="Не подключён";content.innerHTML='<div class="wallet-empty-state"><div class="wallet-empty-emblem" aria-hidden="true"><svg viewBox="0 0 64 64"><path d="M12 19.5A5.5 5.5 0 0 1 17.5 14h29A5.5 5.5 0 0 1 52 19.5v25a5.5 5.5 0 0 1-5.5 5.5h-29a5.5 5.5 0 0 1-5.5-5.5z"/><path d="M12.5 23h39M42 35h10M42 35a4 4 0 1 0 0 8h10v-8z"/><path d="m25 31 5 5 10-11"/></svg></div><div class="wallet-empty-description">Подключите TON-кошелёк, чтобы видеть баланс, токены и историю операций.</div><div class="wallet-empty-note"><span></span>Подключение защищено TON Connect</div></div>';$("wallet-connect-inline")?.addEventListener("click",()=>window.openFinderWallet?.())}
let walletErrorLottie=null,walletErrorLottieLoading=null,walletErrorDuckDataPromise=null;
async function ensureWalletErrorLottie(){
  if(window.lottie?.loadAnimation)return window.lottie;
  if(walletErrorLottieLoading)return walletErrorLottieLoading;
  walletErrorLottieLoading=(async()=>{
    const response=await fetch("./assets/vendor/lottie.min.js?v=20261202-owner-utia-rig-v6",{cache:"force-cache"});
    if(!response.ok)throw new Error("Lottie renderer unavailable");
    (0,eval)(await response.text());
    if(!window.lottie?.loadAnimation)throw new Error("Lottie renderer unavailable");
    return window.lottie;
  })();
  try{return await walletErrorLottieLoading}finally{walletErrorLottieLoading=null}
}
function preloadWalletErrorDuck(){
  if(walletErrorDuckDataPromise)return walletErrorDuckDataPromise;
  walletErrorDuckDataPromise=(async()=>{
    const response=await fetch("./assets/images/utia-sad.tgs?v=20261219-sad-utia-v1",{cache:"force-cache"});
    if(!response.ok)throw new Error("Sad Utya animation unavailable");
    if(!("DecompressionStream" in window))throw new Error("Gzip decompression is not supported");
    const compressed=await response.arrayBuffer();
    const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
    return await new Response(stream).json();
  })();
  return walletErrorDuckDataPromise;
}
async function loadWalletErrorDuck(container){
  try{
    const [_,animationData]=await Promise.all([ensureWalletErrorLottie(),preloadWalletErrorDuck()]);
    if(!container.isConnected)return;
    walletErrorLottie=window.lottie.loadAnimation({container,renderer:"svg",loop:true,autoplay:true,animationData});
  }catch(error){console.warn("Wallet error Utya animation could not be loaded.",error)}
}
// Fetch renderer and sad-Utya data before a wallet rate-limit screen can be needed.
Promise.all([ensureWalletErrorLottie(),preloadWalletErrorDuck()]).catch(error=>console.warn("Wallet Utya preload failed.",error));
function errorView(msg){
  walletErrorLottie?.destroy?.();walletErrorLottie=null;
  content.innerHTML='<div class="wallet-overview-card wallet-error-card"><div class="wallet-error-duck" id="wallet-error-duck" aria-hidden="true"></div><div class="wallet-error-title">Не удалось загрузить данные</div><div class="wallet-error-message">'+esc(msg)+'</div><button class="wallet-retry-compact" id="wallet-retry">Повторить</button></div>';
  const duck=$("wallet-error-duck");if(duck)loadWalletErrorDuck(duck);
  $("wallet-retry")?.addEventListener("click",load)
}function asset(a){const fallback=esc((a.symbol||"?").slice(0,2).toUpperCase()),logo=a.symbol==="TON"?'<svg class="wallet-ton-logo" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#0098EA"/><path d="M12.5 13.5h23L24 34.8 12.5 13.5Zm0 0L24 24l11.5-10.5M24 24v10.8" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>':a.image?'<img src="'+esc(a.image)+'" alt="" loading="lazy" referrerpolicy="no-referrer">':fallback;return '<div class="wallet-asset-row"><div class="wallet-asset-icon">'+logo+'</div><div class="wallet-asset-info"><div class="wallet-asset-name">'+esc(a.name||a.symbol||"Токен")+'</div><div class="wallet-asset-symbol">'+esc(a.symbol||"")+(a.verified?"":" · не проверен")+'</div></div><div class="wallet-asset-balance"><span>'+esc(fmt(a.amount,6))+' '+esc(a.symbol||"")+'</span>'+(a.fiat!==null?'<span class="wallet-asset-fiat">'+esc(fiat(a.fiat))+'</span>':"")+'</div></div>'}
function eventItem(e){const a=(e.actions||[]).find(x=>x.type==="TonTransfer"||x.type==="JettonTransfer")||(e.actions||[])[0];if(!a)return"";const t=a.TonTransfer||a.JettonTransfer||{},recipient=t.recipient?.address||"",incoming=recipient===wallet.account.address||recipient===address,dec=a.type==="TonTransfer"?9:(t.jetton?.decimals??0),amount=t.amount!==undefined?Number(t.amount)/10**dec:null,sym=a.type==="TonTransfer"?"TON":(t.jetton?.symbol||""),date=e.timestamp?new Intl.DateTimeFormat(window.finderGetLanguage?.()==="en"?"en-GB":"ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(e.timestamp*1000)):"",title=a.simple_preview?.name||(incoming?"Получение":"Операция");return '<div class="wallet-activity-row"><div class="wallet-activity-mark">'+(incoming?"↓":"↗")+'</div><div class="wallet-activity-info"><div class="wallet-activity-name">'+esc(title)+'</div><div class="wallet-activity-date">'+esc(date)+'</div></div><div class="wallet-activity-amount '+(incoming?"incoming":"")+'">'+esc(amount!==null?(incoming?"+":"−")+fmt(amount,5)+" "+sym:"")+'</div></div>'}
async function load(){if(!wallet||busy)return;setWalletPage("Кошелёк");busy=true;const refresh=$("wallet-refresh");if(refresh)refresh.disabled=true;content.innerHTML='<div class="wallet-loading"><span class="loader"></span></div>';try{const id=encodeURIComponent(wallet.account.address),[acc,jets,events,rates]=await Promise.all([api("/accounts/"+id+"?currency=usd"),api("/accounts/"+id+"/jettons?currencies=usd&limit=100"),api("/accounts/"+id+"/events?limit=50&subject_only=true"),api("/rates?tokens=ton&currencies=usd")]);if(!wallet)return;walletEvents=(events.events||[]).filter(e=>e.actions?.length);const ton=Number(acc.balance||0)/1e9,rate=rates?.rates?.TON?.prices?.USD,tonValue=typeof rate==="number"?ton*rate:null,tokens=(jets.balances||[]).filter(x=>Number(x.balance)>0).map(x=>{const amount=Number(x.balance)/10**(x.jetton?.decimals||0),p=x.price?.prices?.USD;return{name:x.jetton?.name,symbol:x.jetton?.symbol,amount,fiat:typeof p==="number"?amount*p:null,image:x.jetton?.image,verified:x.jetton?.verification==="whitelist"}}).sort((a,b)=>(b.fiat??-1)-(a.fiat??-1)),values=[tonValue,...tokens.map(x=>x.fiat)].filter(x=>typeof x==="number"),sum=values.reduce((a,b)=>a+b,0),assets=asset({name:"Toncoin",symbol:"TON",amount:ton,fiat:tonValue,image:"https://ton.org/download/ton_symbol.png",verified:true})+tokens.map(asset).join(""),history=walletEvents.slice(0,8).map(eventItem).join(""),time=new Intl.DateTimeFormat(window.finderGetLanguage?.()==="en"?"en-GB":"ru-RU",{hour:"2-digit",minute:"2-digit"}).format(new Date());content.innerHTML=`<div class="wallet-portfolio">

<div class="wallet-balance-caption">Общая стоимость активов</div>
<div class="wallet-balance-total">${values.length?esc(fiat(sum)):"—"}</div>
<div class="wallet-balance-native">${esc(fmt(ton,4))} TON</div>
<div class="wallet-portfolio-actions">
<button class="wallet-native-action" id="wallet-receive" type="button"><span class="wallet-native-action-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 20h16"></path></svg></span><span>Получить</span></button>
<button class="wallet-native-action" id="wallet-explorer" type="button"><span class="wallet-native-action-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9"></path><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"></path></svg></span><span>Обозреватель</span></button>
</div></div>
<section class="wallet-native-section"><div class="wallet-native-section-heading"><h2>Активы</h2><span>${String(tokens.length+1)}</span></div><div class="wallet-native-list">${assets}</div></section>
<section class="wallet-native-section"><div class="wallet-native-section-heading"><h2>Последние операции</h2></div><div class="wallet-native-list wallet-native-activity">${history||'<div class="wallet-muted-state">Операций пока нет</div>'}</div></section>
<div class="wallet-disconnect-wrap"><button class="wallet-disconnect-inline" id="wallet-disconnect-inline" type="button">Отключить кошелёк</button></div>`;
$("wallet-receive")?.addEventListener("click",renderReceive);
$("wallet-explorer")?.addEventListener("click",renderExplorer);
$("wallet-disconnect-inline")?.addEventListener("click",disconnectWallet);
}catch(e){console.error("[VPN Finder] Wallet data load failed:",e);errorView(e.message||"Не удалось получить данные блокчейна.")}finally{busy=false;if(refresh)refresh.disabled=false}}
function renderReceive(){
if(!wallet||!address)return;
setWalletPage("Получить",true);
content.innerHTML='<div class="wallet-receive-view"><div class="wallet-receive-intro"><div class="wallet-receive-title">Пополнить кошелёк</div><div class="wallet-receive-subtitle">Покажите QR-код отправителю или поделитесь адресом кошелька.</div></div><div class="wallet-receive-qr-card"><div class="wallet-receive-qr" id="wallet-receive-qr"><canvas id="wallet-receive-qr-canvas" width="240" height="240" aria-label="QR-код адреса TON-кошелька"></canvas></div><div class="wallet-receive-qr-caption">Ваш адрес TON</div></div><div class="wallet-receive-address-card"><div class="wallet-receive-address-label">Адрес кошелька</div><div class="wallet-receive-address" id="wallet-receive-address">'+esc(address)+'</div><div class="wallet-receive-actions"><button class="wallet-receive-primary" id="wallet-receive-copy" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"></rect><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"></path></svg><span>Копировать адрес</span></button><button class="wallet-receive-share" id="wallet-receive-share" type="button" aria-label="Поделиться адресом"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><path d="m8.7 10.6 6.6-4.2m-6.6 7 6.6 4.2"></path></svg></button></div><div class="wallet-receive-copy-status" id="wallet-address-copy-status" role="status" aria-live="polite"></div></div><div class="wallet-receive-warning"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2 21 19H3l9-15.8Z"></path><path d="M12 9v4.5m0 3h.01"></path></svg><p>Отправляйте только TON и токены в сети TON. Перевод из другой сети может быть потерян.</p></div></div>';
const qrBox=$("wallet-receive-qr");
if(qrBox&&typeof window.QRCode==="function"){
try{qrBox.replaceChildren();new window.QRCode(qrBox,{text:address,width:240,height:240,colorDark:"#111111",colorLight:"#ffffff",correctLevel:window.QRCode.CorrectLevel.M});const qrImage=qrBox.querySelector("img");if(qrImage){qrImage.alt="QR-код адреса TON-кошелька";qrImage.setAttribute("role","img")} }
catch(error){console.warn("[VPN Finder] Receive QR generation failed:",error);qrBox.innerHTML='<div class="wallet-receive-qr-fallback">QR-код временно недоступен</div>'}
}else if(qrBox){qrBox.innerHTML='<div class="wallet-receive-qr-fallback">QR-код временно недоступен</div>'}
$("wallet-receive-copy")?.addEventListener("click",copy);
$("wallet-receive-share")?.addEventListener("click",shareAddress);
}
async function shareAddress(){
if(!address)return;
try{
const tg=window.Telegram?.WebApp;
if(tg?.openTelegramLink){tg.openTelegramLink("https://t.me/share/url?url="+encodeURIComponent(address)+"&text="+encodeURIComponent("Мой адрес TON-кошелька"));return}
if(typeof navigator.share==="function"){await navigator.share({title:"Адрес TON-кошелька",text:address});return}
await copy();
}catch(error){if(error?.name!=="AbortError"){console.warn("[VPN Finder] Share address failed:",error);await copy()}}
}
function renderExplorer(){
if(!wallet)return;
const rows=walletEvents.map((e,i)=>{
const a=(e.actions||[]).find(x=>x.type==="TonTransfer"||x.type==="JettonTransfer")||(e.actions||[])[0];
const t=a?.TonTransfer||a?.JettonTransfer||{};
const incoming=(t.recipient?.address||"")===address;
const date=e.timestamp?new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(e.timestamp*1000)):"";
const amount=t.amount!==undefined?Number(t.amount)/10**(a.type==="TonTransfer"?9:(t.jetton?.decimals??0)):null;
const symbol=a?.type==="TonTransfer"?"TON":(t.jetton?.symbol||"");
const title=a?.simple_preview?.name||(incoming?"Получение":"Операция");
return '<button class="wallet-activity-row wallet-explorer-event" type="button" data-explorer-index="'+i+'"><span class="wallet-activity-mark">'+(incoming?"↓":"↗")+'</span><span class="wallet-activity-info"><span class="wallet-activity-name">'+esc(title)+'</span><span class="wallet-activity-date">'+esc(date)+'</span></span><span class="wallet-activity-amount">'+esc(amount!==null?(incoming?"+":"−")+fmt(amount,5)+" "+symbol:"")+'</span><span class="wallet-explorer-chevron">›</span></button>';
}).join("");
setWalletPage("Обозреватель",true);
content.innerHTML='<div class="wallet-explorer-view"><div class="wallet-explorer-address"><span>Адрес кошелька</span><strong>'+esc(address)+'</strong></div><div class="wallet-explorer-summary"><span>Операции</span><strong>'+walletEvents.length+'</strong></div><div class="wallet-native-list wallet-native-activity wallet-explorer-list">'+(rows||'<div class="wallet-muted-state">Операций пока нет</div>')+'</div><div class="wallet-explorer-footnote">Данные получены из TON-блокчейна</div></div>';
content.querySelectorAll("[data-explorer-index]").forEach(el=>el.addEventListener("click",()=>renderExplorerEvent(Number(el.dataset.explorerIndex))));
}
function renderExplorerEvent(index){
const e=walletEvents[index];if(!e)return;
window.finderWalletExplorerOpen=true;window.finderWalletExplorerDetailOpen=true;const heading=document.querySelector("#screen-wallet .wallet-page-heading h1");if(heading)heading.textContent="Детали операции";
const date=e.timestamp?new Intl.DateTimeFormat(window.finderGetLanguage?.()==="en"?"en-GB":"ru-RU",{dateStyle:"long",timeStyle:"short"}).format(new Date(e.timestamp*1000)):"—";
const status=e.inProgress?"В обработке":e.is_success===false?"Неуспешно":"Успешно";
const rows=(e.actions||[]).map(a=>{const t=a.TonTransfer||a.JettonTransfer||{};const ton=a.type==="TonTransfer";const amount=t.amount!==undefined?fmt(Number(t.amount)/10**(ton?9:(t.jetton?.decimals??0)),6)+" "+(ton?"TON":(t.jetton?.symbol||"")):"";const from=t.sender?.address||a.source?.address||"";const to=t.recipient?.address||a.destination?.address||"";return '<div class="wallet-explorer-detail-row"><span>Тип операции</span><strong>'+esc(a.type||"Действие")+'</strong></div>'+(amount?'<div class="wallet-explorer-detail-row"><span>Сумма</span><strong>'+esc(amount)+'</strong></div>':"")+(from?'<div class="wallet-explorer-detail-row"><span>Отправитель</span><strong>'+esc(from)+'</strong></div>':"")+(to?'<div class="wallet-explorer-detail-row"><span>Получатель</span><strong>'+esc(to)+'</strong></div>':"");}).join("");
content.innerHTML='<div class="wallet-explorer-view"><div class="wallet-explorer-status">'+status+'</div><div class="wallet-explorer-detail-card"><div class="wallet-explorer-detail-row"><span>Дата</span><strong>'+esc(date)+'</strong></div>'+rows+'<div class="wallet-explorer-detail-row"><span>Комиссия сети</span><strong>'+esc(e.fee!==undefined?fmt(Number(e.fee)/1e9,6)+" TON":"—")+'</strong></div><div class="wallet-explorer-detail-row"><span>ID события</span><strong class="wallet-explorer-hash">'+esc(e.event_id||e.id||"Не предоставлен")+'</strong></div></div></div>';
window.Telegram?.WebApp?.BackButton?.show?.();
}
async function copy(){if(!address)return;try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(address);else{const el=document.createElement("textarea");el.value=address;el.style.position="fixed";el.style.opacity="0";document.body.appendChild(el);el.select();document.execCommand("copy");el.remove()}const status=$("wallet-address-copy-status");if(status)status.textContent="Адрес скопирован";const button=$("wallet-address-copy")||$("wallet-receive-copy");if(button){if(button.id==="wallet-receive-copy")button.querySelector("span").textContent="Адрес скопирован";else button.textContent="Скопировано"}window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.("success")}catch(e){console.error("[VPN Finder] Copy address failed:",e);const status=$("wallet-address-copy-status");if(status)status.textContent="Не удалось скопировать адрес"}}
let disconnectPending=false;
async function disconnectWallet(){
if(disconnectPending||!wallet)return;
const perform=async()=>{disconnectPending=true;try{await ui?.disconnect()}catch(e){console.error("[VPN Finder] Disconnect failed:",e)}finally{disconnectPending=false}};
const tg=window.Telegram?.WebApp;
if(typeof tg?.showPopup==="function"){
tg.showPopup({title:tr("Отключить кошелёк?"),message:tr("Вы сможете подключить его снова."),buttons:[{id:"cancel",type:"cancel",text:tr("Отмена")},{id:"disconnect",type:"destructive",text:tr("Отключить")}]},id=>{if(id==="disconnect")perform()});
return;
}
if(typeof tg?.showConfirm==="function"){tg.showConfirm(tr("Отключить кошелёк?"),ok=>{if(ok)perform()});return}
if(window.confirm(tr("Вы уверены, что хотите отключить кошелёк?")))await perform();
}
window.finderDisconnectWallet=disconnectWallet;
function status(w){wallet=w||null;address=w?friendly(w):"";const yes=Boolean(w&&address);window.finderTonWalletConnected=yes;window.dispatchEvent(new Event("finder:wallet-status"));if(profile)profile.textContent=yes?"Подключён":"Не подключён";if(disconnect)disconnect.hidden=!yes;if(yes){if($("screen-wallet")?.classList.contains("active"))load()}else if($("screen-wallet")?.classList.contains("active"))disconnected()}
try{const SDK=window.TON_CONNECT_UI?.TonConnectUI;if(typeof SDK!=="function")throw Error("TON Connect UI SDK не загружен");ui=new SDK({manifestUrl:MANIFEST_URL,actionsConfiguration:{twaReturnUrl:RETURN_URL,returnStrategy:"back"}});window.__finderTonConnectUI=ui;theme();status(ui.wallet);let initialWalletStatus=true;ui.onStatusChange(w=>{if(initialWalletStatus){initialWalletStatus=false;status(w);if(w&&hasPendingWalletOpen())openWalletScreen();return}const wasConnected=Boolean(wallet);status(w);if(w&&!wasConnected)openWalletScreen()});new MutationObserver(theme).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});window.addEventListener("finder:language-change",theme)}catch(e){console.error("[VPN Finder] TON Connect init failed:",e);if(profile)profile.textContent="Недоступен";errorView("Подключение TON Connect временно недоступно.")}
// Send a TON donation. Embedded requests combine wallet connection and
// transaction approval where the selected wallet supports that capability.
const DONATION_RECEIVER="UQBt5EVLJ5Q4lljC41RKTGMiXZBevXwRVXIES9Cgy_B9lLgo";
window.finderSendTonDonation=async amount=>{
  if(!ui)throw new Error("TON Connect is not ready");
  const raw=String(amount??"").trim().replace(",",".");
  if(!/^(?:\d+)(?:\.\d{1,9})?$/.test(raw))throw new Error("Invalid TON amount");
  const [whole,fraction=""]=raw.split(".");
  const nano=(BigInt(whole)*1000000000n+BigInt((fraction+"000000000").slice(0,9))).toString();
  const result=await ui.sendTransaction({
    validUntil:Math.floor(Date.now()/1000)+300,
    network:"-239",
    messages:[{address:DONATION_RECEIVER,amount:nano}]
  },{enableEmbeddedRequest:true});
  if(result?.hasResponse===false)return {status:"connected"};
  return {status:"sent"};
};
window.openFinderWallet=async()=>{if(wallet){openWalletScreen();return}try{localStorage.setItem(PENDING_WALLET_OPEN_KEY,String(Date.now()))}catch(_){}try{await ui?.openModal()}catch(e){clearPendingWalletOpen();console.error("[VPN Finder] TON Connect modal failed:",e)}};
window.addEventListener("finder:wallet-screen-open",()=>wallet?load():disconnected());
$("wallet-refresh")?.addEventListener("click",load);$("wallet-add-wallet")?.addEventListener("click",async()=>{try{await ui?.openModal()}catch(e){console.error("[VPN Finder] Add wallet modal failed:",e)}});connect?.addEventListener("click",()=>window.openFinderWallet?.());disconnect?.addEventListener("click",disconnectWallet);
})();