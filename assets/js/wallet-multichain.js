(() => {
  "use strict";
  const tg = window.Telegram?.WebApp;
  const registry = window.FinderWalletNetworkRegistry;
  const config = window.FinderSupabaseConfig;
  const root = document.getElementById("finder-cabinet-wallets-content") || document.getElementById("wallet-screen-content");
  const addButton = document.getElementById("wallet-add-wallet");
  const refreshButton = document.getElementById("wallet-refresh");
  if (!root || !config?.url || !config?.publishableKey) return;

  const ENDPOINT = config.url.replace(/\/$/, "") + "/functions/v1/wallet-data";
  const HIDE_ZERO_KEY = "finder-wallet-hide-zero";
  const EVM_CHAIN_BY_ID = {1:"ethereum",56:"bsc",137:"polygon",42161:"arbitrum",8453:"base",43114:"avalanche"};
  const CHAIN_NAMES = {
    bitcoin:"Bitcoin",ethereum:"Ethereum",bsc:"BNB Smart Chain",tron:"TRON",solana:"Solana",
    ton:"TON",polygon:"Polygon PoS",arbitrum:"Arbitrum One",base:"Base",avalanche:"Avalanche C-Chain"
  };
  const state = {
    connections:[], portfolio:null, loading:false, waitingForTon:false, refreshedAt:0,
    hideZero:(()=>{try{return localStorage.getItem(HIDE_ZERO_KEY)==="1"}catch(_){return false}})(),
    modal:null
  };
  const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const isEvm = chain => ["ethereum","bsc","polygon","arbitrum","base","avalanche"].includes(chain);
  const short = v => v.length > 18 ? v.slice(0,8)+"…"+v.slice(-6) : v;
  const makeId = () => crypto.randomUUID();
  const fmt = (v,n=2) => new Intl.NumberFormat(window.finderGetLanguage?.()==="en"?"en-US":"ru-RU",{maximumFractionDigits:n}).format(v);
  const money = (v,c) => new Intl.NumberFormat(window.finderGetLanguage?.()==="en"?"en-US":"ru-RU",{style:"currency",currency:c,maximumFractionDigits:2}).format(v);

  async function api(action, extra={}) {
    if (!tg?.initData) throw new Error("Откройте Finder через Telegram.");
    const response = await fetch(ENDPOINT,{
      method:"POST",headers:{"Content-Type":"application/json",apikey:config.publishableKey},
      body:JSON.stringify({initData:tg.initData,action,...extra})
    });
    const data = await response.json().catch(()=>null);
    if (!response.ok || !data?.ok) throw new Error(data?.error==="Wallet service temporarily unavailable"?"Сервис кошелька временно недоступен.":data?.error||"Не удалось выполнить запрос.");
    return data;
  }

  function grouped() {
    const map=new Map();
    state.connections.forEach(item=>{const key=item.wallet_group_id;if(!map.has(key))map.set(key,[]);map.get(key).push(item)});
    return Array.from(map.entries()).map(([id,items])=>({id,items}));
  }
  function networkLabel(items) {
    const names=Array.from(new Set(items.map(x=>CHAIN_NAMES[x.chain]||x.chain)));
    if(items.some(x=>isEvm(x.chain))) return Array.from(new Set(names.concat(["Ethereum","BNB Chain","Polygon","Arbitrum","Base","Avalanche"]))).join(" · ");
    return names.join(" · ");
  }

  function render() {
    const section=document.createElement("section");
    section.className="wallet-multichain-section";
    const groups=grouped();
    const ton=window.__finderTonConnectUI?.wallet;
    const savedTon=state.connections.some(x=>x.chain==="ton"&&x.address===ton?.account?.address);
    let list="";
    if(!groups.length) {
      list='<div class="wallet-multichain-empty">'+(ton&&!savedTon
        ?'TON уже подключён. Добавьте публичный адрес в список Finder.<br><button type="button" class="wallet-multichain-text-action" data-save-ton>Добавить TON-адрес</button>'
        :'Нет подключённых кошельков.')+'</div>';
    } else {
      list='<div class="wallet-multichain-list">'+groups.map(group=>{
        const first=group.items[0],label=first.wallet_label||first.provider_name||"Внешний кошелёк";
        return '<article class="wallet-multichain-item"><div class="wallet-multichain-mark">'+esc(label.slice(0,1).toUpperCase())+'</div>'+
          '<div class="wallet-multichain-copy"><strong>'+esc(label)+'</strong><span>'+esc(networkLabel(group.items))+'</span><small>'+esc(short(first.address))+'</small></div>'+
          '<button type="button" class="wallet-multichain-remove" data-remove="'+esc(group.id)+'" aria-label="Удалить кошелёк"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5"></path></svg></button></article>';
      }).join("")+'</div>';
    }

    let portfolio="";
    if(state.portfolio?.providerConfigured) {
      const totals=state.portfolio.totals||{};
      portfolio='<div class="wallet-multichain-total"><span>Стоимость активов</span>'+
        '<strong>'+(typeof totals.usd==="number"?esc(money(totals.usd,"USD")):"—")+'</strong>'+
        '<small>'+(typeof totals.rub==="number"?esc(money(totals.rub,"RUB")):"Курс RUB временно недоступен")+'</small>'+
        (state.portfolio.stale?'<small>Не все данные обновлены.</small>':'')+'</div>';
      const assets=(state.portfolio.assets||[]).filter(x=>!state.hideZero||Number(x.amount)!==0);
      portfolio+='<div class="wallet-multichain-assets-heading"><strong>Активы</strong><label><input type="checkbox" data-hide-zero '+(state.hideZero?"checked":"")+'><span>Скрыть нулевые</span></label></div>';
      portfolio+=assets.length?'<div class="wallet-multichain-assets">'+assets.map(asset=>{
        const img=asset.image?'<img src="'+esc(asset.image)+'" alt="" loading="lazy" referrerpolicy="no-referrer">':esc((asset.symbol||"?").slice(0,2));
        const values=(typeof asset.valueUsd==="number"?money(asset.valueUsd,"USD"):"—")+
          (typeof asset.valueRub==="number"?" · "+money(asset.valueRub,"RUB"):"");
        return '<div class="wallet-multichain-asset"><div class="wallet-multichain-asset-mark">'+img+'</div>'+
          '<div class="wallet-multichain-asset-copy"><strong>'+esc(asset.name)+'</strong><small>'+esc(CHAIN_NAMES[asset.chain]||asset.chain)+'</small></div>'+
          '<div class="wallet-multichain-asset-value"><span>'+esc(fmt(Number(asset.amount),6))+' '+esc(asset.symbol)+'</span><small>'+esc(values)+'</small></div></div>';
      }).join("")+'</div>':'<div class="wallet-multichain-empty">Нет активов для отображения.</div>';
    } else if(groups.length) {
      portfolio='<div class="wallet-multichain-provider-note">Оценка активов недоступна.</div>';
    }

    section.innerHTML=list+portfolio;
    root.querySelector(".wallet-multichain-section")?.remove();
    root.appendChild(section);
    section.querySelector("[data-add]")?.addEventListener("click",openConnectSheet);
    section.querySelector("[data-save-ton]")?.addEventListener("click",saveTon);
    section.querySelectorAll("[data-remove]").forEach(b=>b.addEventListener("click",()=>removeGroup(b.dataset.remove)));
    section.querySelector("[data-hide-zero]")?.addEventListener("change",e=>{
      state.hideZero=e.target.checked;try{localStorage.setItem(HIDE_ZERO_KEY,state.hideZero?"1":"0")}catch(_){}
      render();
    });
  }

  async function refresh(force = false) {
    if(state.loading)return;
    if(!force && state.refreshedAt && Date.now()-state.refreshedAt<30000){if(!root.querySelector(".wallet-multichain-section"))render();return;}
    state.loading=true;
    try {
      const result=await api("list");
      state.connections=Array.isArray(result.connections)?result.connections:[];
      state.portfolio=state.connections.length?await api("portfolio"):null;
    } catch(error) {
      console.warn("[Finder Wallet] Saved wallets refresh failed:",error);
      state.portfolio=null;
    } finally {state.loading=false;state.refreshedAt=Date.now();render()}
  }

  function closeModal(){state.modal?.remove();state.modal=null}
  function message(text){const node=state.modal?.querySelector(".wallet-multichain-message");if(node)node.textContent=text}
  function modal(content) {
    closeModal();
    const el=document.createElement("div");
    el.className="wallet-multichain-modal";
    el.innerHTML='<div class="wallet-multichain-sheet" role="dialog" aria-modal="true">'+
      '<button type="button" class="wallet-multichain-close" aria-label="Закрыть">×</button>'+content+
      '<div class="wallet-multichain-message" role="status"></div></div>';
    el.addEventListener("click",e=>{if(e.target===el)closeModal()});
    el.querySelector(".wallet-multichain-close")?.addEventListener("click",closeModal);
    document.body.appendChild(el);state.modal=el;return el;
  }

  async function save(data) {
    const duplicate=state.connections.find(x=>
      (isEvm(data.chain)&&isEvm(x.chain)&&x.address.toLowerCase()===data.address.toLowerCase())||
      (!isEvm(data.chain)&&x.chain===data.chain&&x.address===data.address));
    if(duplicate){closeModal();tg?.showPopup?.({message:"Этот адрес уже добавлен.",buttons:[{type:"ok"}]});return}
    try {
      await api("add",{chain:data.chain,address:data.address,walletGroupId:data.walletGroupId||makeId(),
        walletLabel:data.walletLabel||data.providerName||CHAIN_NAMES[data.chain],providerName:data.providerName||"Адрес вручную"});
      closeModal();await refresh();tg?.HapticFeedback?.notificationOccurred?.("success");
    } catch(error){message(error.message||"Не удалось добавить адрес.")}
  }

  async function removeGroup(walletGroupId) {
    const run=async()=>{try{await api("remove",{walletGroupId});await refresh()}catch(e){tg?.showAlert?.(e.message||"Не удалось удалить кошелёк.")}};
    if(typeof tg?.showPopup==="function")tg.showPopup({title:"Удалить кошелёк?",message:"Адрес будет удалён из списка Finder. Средства в самом кошельке не затрагиваются.",buttons:[{id:"cancel",type:"cancel",text:"Отмена"},{id:"remove",type:"destructive",text:"Удалить"}]},id=>{if(id==="remove")run()});
    else if(window.confirm("Удалить этот адрес из Finder?"))await run();
  }

  async function saveTon() {
    const wallet=window.__finderTonConnectUI?.wallet;
    if(!wallet?.account?.address){message("Сначала подключите TON-кошелёк через TON Connect.");return}
    await save({chain:"ton",address:wallet.account.address,providerName:wallet.device?.appName||"TON Connect",walletLabel:wallet.device?.appName||"TON-кошелёк",walletGroupId:makeId()});
  }

  async function connectTon() {
    state.waitingForTon=true;closeModal();
    if(window.__finderTonConnectUI?.wallet){await askSaveTon();return}
    try{await window.openFinderWallet?.()}catch(e){state.waitingForTon=false;tg?.showAlert?.(e.message||"Не удалось открыть TON Connect.")}
  }
  async function askSaveTon() {
    state.waitingForTon=false;
    const confirm=()=>saveTon();
    if(typeof tg?.showPopup==="function")tg.showPopup({title:"Добавить TON-адрес в Finder?",message:"Публичный адрес сохранится в вашем списке, чтобы Finder мог показывать баланс после отключения кошелька.",buttons:[{id:"cancel",type:"cancel",text:"Не сейчас"},{id:"save",type:"default",text:"Добавить"}]},id=>{if(id==="save")confirm()});
    else if(window.confirm("Сохранить публичный TON-адрес в Finder?"))await confirm();
  }

  async function connectEvmProvider(connector) {
    try {
      const result=await registry.connectEvm(connector.provider);
      const chain=EVM_CHAIN_BY_ID[result.chainId];
      if(!chain){message("Эта сеть пока не поддерживается. Доступны Ethereum, BNB Chain, Polygon, Arbitrum, Base и Avalanche.");return}
      await save({chain,address:result.address,providerName:connector.name||"EVM-кошелёк",walletLabel:connector.name||"EVM-кошелёк",walletGroupId:makeId()});
    } catch(e){message(e.message||"Не удалось подключить EVM-кошелёк.")}
  }
  async function connectEvm() {
    const items=registry?.discover?.()?.connectors?.evm||[];
    if(!items.length){message("EVM-провайдер не обнаружен на этом устройстве. Можно добавить адрес вручную.");return}
    if(items.length>1){chooseConnector(items,"evm");return}
    await connectEvmProvider(items[0]);
  }
  async function connectSolanaWallet(connector) {
    try {
      const result=await registry.connectSolana(connector.wallet);
      await save({chain:"solana",address:result.address,providerName:connector.name||"Solana Wallet",walletLabel:connector.name||"Solana-кошелёк",walletGroupId:makeId()});
    } catch(e){message(e.message||"Не удалось подключить Solana-кошелёк.")}
  }
  async function connectSolana() {
    const items=registry?.discover?.()?.connectors?.solana||[];
    if(!items.length){message("Solana Wallet Standard не обнаружил провайдер. Можно добавить адрес вручную.");return}
    if(items.length>1){chooseConnector(items,"solana");return}
    await connectSolanaWallet(items[0]);
  }
  async function connectTron() {
    const items=registry?.discover?.()?.connectors?.tron||[];
    if(!items.length){message("TRON-провайдер не обнаружен на этом устройстве. Можно добавить адрес вручную.");return}
    try {
      const result=await registry.connectTron(items[0].provider);
      await save({chain:"tron",address:result.address,providerName:items[0].name||"TRON Wallet",walletLabel:items[0].name||"TRON-кошелёк",walletGroupId:makeId()});
    } catch(e){message(e.message||"Не удалось подключить TRON-кошелёк.")}
  }

  function chooseConnector(items,family) {
    const el=modal('<div class="wallet-multichain-modal-title">Выберите кошелёк</div><div class="wallet-multichain-options">'+items.map((item,i)=>
      '<button type="button" class="wallet-multichain-option" data-index="'+i+'"><span><strong>'+esc(item.name)+'</strong><small>Нативное подключение</small></span><b>›</b></button>'
    ).join("")+'</div>');
    el.querySelectorAll("[data-index]").forEach(button=>button.addEventListener("click",()=>{
      const item=items[Number(button.dataset.index)];
      if(family==="evm")connectEvmProvider(item);else connectSolanaWallet(item);
    }));
  }

  function openManual() {
    const el=modal('<div class="wallet-multichain-modal-title">Добавить публичный адрес</div>'+
      '<p class="wallet-multichain-modal-subtitle">Только публичный адрес. Seed-фраза и приватный ключ не нужны.</p>'+
      '<label class="wallet-multichain-field"><span>Сеть</span><select name="chain">'+Object.keys(CHAIN_NAMES).map(k=>'<option value="'+k+'">'+esc(CHAIN_NAMES[k])+'</option>').join("")+'</select></label>'+
      '<label class="wallet-multichain-field"><span>Публичный адрес</span><input name="address" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Адрес кошелька"></label>'+
      '<label class="wallet-multichain-field"><span>Название (необязательно)</span><input name="label" maxlength="64" placeholder="Мой кошелёк"></label>'+
      '<button type="button" class="wallet-multichain-submit" data-submit>Добавить адрес</button>');
    el.querySelector("[data-submit]")?.addEventListener("click",()=>{
      const chain=el.querySelector('[name="chain"]').value;
      const address=el.querySelector('[name="address"]').value.trim();
      const label=el.querySelector('[name="label"]').value.trim();
      if(!address){message("Введите публичный адрес.");return}
      save({chain,address,walletLabel:label||CHAIN_NAMES[chain],providerName:"Адрес вручную",walletGroupId:makeId()});
    });
  }

  async function openWalletConnect(button) {
    const caption=button.querySelector("small");
    button.disabled=true;
    if(caption)caption.textContent="Загрузка WalletConnect…";
    try {
      if(!window.FinderReownAppKit?.open) {
        await import("./reown-appkit/reown-appkit.js?v=20261230-reown-appkit-v4");
      }
      if(!window.FinderReownAppKit?.open) throw new Error("Модуль загрузился, но API подключения не инициализирован.");
      closeModal();
      window.FinderReownAppKit.open();
    } catch(error) {
      console.error("[Finder WalletConnect] Initialization failed:",error);
      if(caption)caption.textContent="Не удалось загрузить: "+String(error?.message||error).slice(0,110);
    } finally {
      button.disabled=false;
    }
  }

  function openConnectSheet() {
    const c=registry?.discover?.()?.connectors||{};
    const tonConnected=Boolean(window.__finderTonConnectUI?.wallet);
    const evm=c.evm||[],solana=c.solana||[],tron=c.tron||[];
    const rows=[
      {id:tonConnected?"save-ton":"ton",title:tonConnected?"Сохранить подключённый TON":"TON Connect",sub:tonConnected?"Добавить публичный адрес в Finder":"Подключить TON-кошелёк"},
      {id:"evm",title:"EVM-кошелёк",sub:evm.length?evm.map(x=>x.name).join(" · "):"Провайдер не обнаружен на этом устройстве"},
      {id:"solana",title:"Solana",sub:solana.length?solana.map(x=>x.name).join(" · "):"Wallet Standard не обнаружил провайдер"},
      {id:"tron",title:"TRON",sub:tron.length?"Совместимый провайдер обнаружен":"Провайдер не обнаружен на этом устройстве"},
      {id:"manual",title:"Добавить публичный адрес",sub:"Bitcoin и другие сети"},
      {id:"walletconnect",title:"WalletConnect",sub:"Подключить внешний кошелёк"}
    ];
    const el=modal('<div class="wallet-multichain-modal-title">Добавить кошелёк</div>'+
      '<p class="wallet-multichain-modal-subtitle">Finder запрашивает только публичный адрес. Seed-фраза и приватный ключ не нужны.</p>'+
      '<div class="wallet-multichain-options">'+rows.map(row=>
        '<button type="button" class="wallet-multichain-option" data-connect="'+row.id+'" '+(row.disabled?"disabled":"")+'><span><strong>'+esc(row.title)+'</strong><small>'+esc(row.sub)+'</small></span><b>›</b></button>'
      ).join("")+'</div>');
    el.querySelectorAll("[data-connect]").forEach(button=>button.addEventListener("click",()=>{
      const type=button.dataset.connect;
      if(type==="manual")openManual();else if(type==="save-ton")saveTon();else if(type==="ton")connectTon();
      else if(type==="evm")connectEvm();else if(type==="solana")connectSolana();else if(type==="tron")connectTron();
      else if(type==="walletconnect"){openWalletConnect(button);}
    }));
  }

  function onTonStatus() {
    if(!state.waitingForTon||!window.__finderTonConnectUI?.wallet)return;
    window.setTimeout(askSaveTon,250);
  }

  const contentObserver = new MutationObserver(() => {
    if (state.connections.length && !state.loading && !root.querySelector(".wallet-multichain-section")) {
      window.requestAnimationFrame(() => {
        if (state.connections.length && !state.loading && !root.querySelector(".wallet-multichain-section")) render();
      });
    }
  });
  contentObserver.observe(root, { childList: true });
  addButton?.addEventListener("click",event=>{
    event.preventDefault();event.stopImmediatePropagation();openConnectSheet();
  },true);
  refreshButton?.addEventListener("click",()=>refresh(true),true);

  window.addEventListener("finder:reown-account",event=>{
    const account=event.detail||{};
    const address=String(account.address||"");
    if(!address)return;
    if(account.namespace==="solana"){
      save({chain:"solana",address,providerName:"WalletConnect",walletLabel:"WalletConnect",walletGroupId:makeId()});
      return;
    }
    const chain=EVM_CHAIN_BY_ID[Number(account.chainId)];
    if(!chain){tg?.showAlert?.("Эта сеть пока не поддерживается в Finder.");return}
    save({chain,address,providerName:"WalletConnect",walletLabel:"WalletConnect",walletGroupId:makeId()});
  });
  window.addEventListener("finder:wallet-screen-open",()=>refresh());
  window.addEventListener("finder:cabinet-open",()=>refresh());
  window.addEventListener("finder:wallet-status",onTonStatus);
  window.addEventListener("finder:telegram-profile-updated",refresh);
  const cabinetScreen=document.getElementById("screen-partner-dashboard");
  const profileScreen=document.getElementById("screen-profile");
  if(cabinetScreen&&profileScreen){
    const sync=()=>{if(cabinetScreen.classList.contains("active")||profileScreen.classList.contains("active"))refresh();};
    const observer=new MutationObserver(sync);
    observer.observe(cabinetScreen,{attributes:true,attributeFilter:["class"]});
    observer.observe(profileScreen,{attributes:true,attributeFilter:["class"]});
    sync();
  }else if(document.querySelector("#screen-wallet.active"))refresh();
})();
