(() => {
  "use strict";
  const MODAL = '[data-tc-wallets-modal-container="true"]';
  const parking = document.createDocumentFragment();
  let canvas = null;
  let pending = null;
  let attempted = false;
  let modalObserver = null;

  function stage() {
    return document.querySelector("#screen-compare.active .rating-diamond-stage, #screen-wallet.active .wallet-coin-stage");
  }

  function hideSdkPortal() {
    const modal = document.querySelector(MODAL);
    if (!modal) return false;
    // TON Connect mounts its modal in a portal. Hide the portal itself before
    // the browser paints it; the live WebGL canvas is moved out afterwards.
    let portal = modal;
    while (portal.parentElement && portal.parentElement !== document.body) {
      portal = portal.parentElement;
    }
    if (portal.parentElement === document.body) {
      portal.style.setProperty("display", "none", "important");
      portal.setAttribute("data-finder-diamond-hidden", "true");
      return true;
    }
    modal.style.setProperty("display", "none", "important");
    return true;
  }

  function attach(target) {
    if (!canvas || !target) return false;
    target.appendChild(canvas);
    canvas.classList.add("rating-diamond-canvas");
    target.querySelectorAll("canvas:not(.rating-diamond-canvas)").forEach(node => node.remove());
    const fallback = target.querySelector(".rating-diamond");
    if (fallback) fallback.remove();
    document.dispatchEvent(new Event("visibilitychange"));
    return true;
  }

  function park() {
    if (canvas?.isConnected) parking.appendChild(canvas);
  }

  function waitForCanvas() {
    return new Promise(resolve => {
      const started = performance.now();
      const check = () => {
        hideSdkPortal();
        const candidate = document.querySelector(MODAL + " canvas");
        if (candidate && candidate.width > 0 && candidate.height > 0) {
          resolve(candidate);
          return;
        }
        if (performance.now() - started > 12000) {
          resolve(null);
          return;
        }
        requestAnimationFrame(check);
      };
      check();
    });
  }

  async function replayOpeningSpin() {
    const target = stage();
    const ui = window.__finderTonConnectUI;
    if (!canvas || !target || pending || !ui || typeof ui.openModal !== "function") return;
    pending = (async () => {
      document.body.classList.add("finder-diamond-capture");
      modalObserver = new MutationObserver(hideSdkPortal);
      modalObserver.observe(document.body, { childList: true, subtree: true });
      let opened = false;
      try {
        // Reattach through TON Connect's own renderer. Its attach() method applies
        // the same opening spin whenever the native diamond is shown again.
        const opening = ui.openModal();
        opened = true;
        if (opening && typeof opening.catch === "function") {
          opening.catch(error => console.warn("[VPN Finder] TON Connect diamond replay failed:", error));
        }
        hideSdkPortal();
        const original = await waitForCanvas();
        if (original) {
          canvas = original;
          attach(stage() || target);
          await new Promise(resolve => requestAnimationFrame(resolve));
        }
      } catch (error) {
        console.warn("[VPN Finder] Could not replay the TON Connect diamond opening:", error);
        if (canvas && target.isConnected) attach(target);
      } finally {
        if (opened) {
          try { await ui.closeModal(); }
          catch (error) { console.warn("[VPN Finder] TON Connect modal close failed:", error); }
        }
        const closeStarted = performance.now();
        while (document.querySelector(MODAL) && performance.now() - closeStarted < 1800) {
          await new Promise(resolve => requestAnimationFrame(resolve));
        }
        modalObserver?.disconnect();
        modalObserver = null;
        if (!document.querySelector(MODAL)) {
          document.querySelectorAll('[data-finder-diamond-hidden="true"]').forEach(node => {
            node.style.removeProperty("display");
            node.removeAttribute("data-finder-diamond-hidden");
          });
        }
        document.body.classList.remove("finder-diamond-capture");
        pending = null;
      }
    })();
    return pending;
  }

  async function mount() {
    const target = stage();
    if (!target) return;
    if (canvas) {
      attach(target);
      return;
    }
    if (pending) return pending;
    if (attempted) return;
    const ui = window.__finderTonConnectUI;
    if (!ui || typeof ui.openModal !== "function") return;

    attempted = true;
    pending = (async () => {
      document.body.classList.add("finder-diamond-capture");
      modalObserver = new MutationObserver(hideSdkPortal);
      modalObserver.observe(document.body, { childList: true, subtree: true });
      let opened = false;
      try {
        // openModal resolves after the user dismisses the modal. Do not await it:
        // the diamond canvas is mounted immediately while the returned promise
        // remains pending until close/selection.
        const opening = ui.openModal();
        opened = true;
        if (opening && typeof opening.catch === "function") {
          opening.catch(error => console.warn("[VPN Finder] TON Connect modal open failed:", error));
        }
        hideSdkPortal();
        const original = await waitForCanvas();
        if (original) {
          canvas = original;
          attach(stage() || target);
          await new Promise(resolve => requestAnimationFrame(resolve));
        } else {
          console.warn("[VPN Finder] TON Connect 3D diamond was not available in the modal.");
        }
      } catch (error) {
        console.warn("[VPN Finder] Could not mount the official TON Connect diamond:", error);
      } finally {
        if (opened) {
          try { await ui.closeModal(); }
          catch (error) { console.warn("[VPN Finder] TON Connect modal close failed:", error); }
        }
        // Keep the portal suppressed until the SDK has unmounted its modal.
        const closeStarted = performance.now();
        while (document.querySelector(MODAL) && performance.now() - closeStarted < 1800) {
          await new Promise(resolve => requestAnimationFrame(resolve));
        }
        modalObserver?.disconnect();
        modalObserver = null;
        if (!document.querySelector(MODAL)) {
          document.querySelectorAll('[data-finder-diamond-hidden="true"]').forEach(node => {
            node.style.removeProperty("display");
            node.removeAttribute("data-finder-diamond-hidden");
          });
        } else {
          console.warn("[VPN Finder] TON Connect modal portal remained mounted; keeping it hidden.");
        }
        document.body.classList.remove("finder-diamond-capture");
        pending = null;
      }
    })();
    return pending;
  }

  window.mountFinderTonDiamond = mount;
  window.parkFinderTonDiamond = park;

  function syncActiveStage() {
    const target = stage();
    if (target) {
      if (canvas) replayOpeningSpin();
      else if (!attempted) mount();
    } else {
      park();
    }
  }

  ["screen-compare", "screen-wallet"].forEach(id => {
    const screen = document.getElementById(id);
    if (screen) {
      new MutationObserver(syncActiveStage).observe(screen, {
        attributes: true,
        attributeFilter: ["class"]
      });
    }
  });

  const walletContent = document.getElementById("wallet-screen-content");
  if (walletContent) {
    new MutationObserver(() => {
      if (!document.querySelector("#screen-wallet.active")) return;
      const target = stage();
      if (target && canvas) attach(target);
      else if (target && !attempted) mount();
    }).observe(walletContent, { childList: true, subtree: true });
  }

  window.addEventListener("finder:wallet-screen-open", () => {
    requestAnimationFrame(() => {
      const target = stage();
      if (!target) return;
      if (canvas) replayOpeningSpin();
      else if (!attempted) mount();
    });
  });
})();