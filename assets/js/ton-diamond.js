(() => {
  "use strict";
  const MODAL='[data-tc-wallets-modal-container="true"]';
  let canvas=null, pending=null, attempted=false;\n  const parking=document.createDocumentFragment();
  function stage(){return document.querySelector("#screen-compare.active #rating-diamond-stage")||document.querySelector("#screen-compare.active .rating-diamond-stage")}
  function attach(target){
    if(!canvas||!target)return false;
    target.appendChild(canvas);
    canvas.classList.add("rating-diamond-canvas");
    const fallback=target.querySelector(".rating-diamond");
    if(fallback)fallback.remove();
    return true;
  }
  function waitForCanvas(){
    return new Promise(resolve=>{
      const started=performance.now();
      const check=()=>{
        const candidate=document.querySelector(MODAL+" canvas");
        if(candidate&&candidate.width>0&&candidate.height>0){resolve(candidate);return}
        if(performance.now()-started>12000){resolve(null);return}
        requestAnimationFrame(check);
      };
      check();
    });
  }
  async function mount(){
    const target=stage();
    if(!target)return;
    if(canvas?.isConnected){attach(target);return}
    if(pending)return pending;
    if(attempted)return;
    const ui=window.__finderTonConnectUI;
    if(!ui||typeof ui.openModal!=="function")return;
    attempted=true;
    pending=(async()=>{
      document.body.classList.add("finder-diamond-capture");
      let opened=false;
      try{
        await ui.openModal();
        opened=true;
        const original=await waitForCanvas();
        if(original){
          canvas=original;
          attach(stage()||target);
          await new Promise(requestAnimationFrame);
        }else{
          console.warn("[VPN Finder] TON Connect 3D diamond was not available in the modal.");
        }
      }catch(error){
        console.warn("[VPN Finder] Could not mount the official TON Connect diamond:",error);
      }finally{
        if(opened){try{ui.closeModal()}catch(error){console.warn("[VPN Finder] TON Connect modal close failed:",error)}}
        document.body.classList.remove("finder-diamond-capture");
        pending=null;
      }
    })();
    return pending;
  }
  window.mountFinderTonDiamond=mount;
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&canvas?.isConnected){const target=stage();if(target)attach(target)}});
})();