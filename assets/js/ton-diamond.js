(() => {
  "use strict";
  const MODAL = '[data-tc-wallets-modal-container="true"]';
  const parking = document.createDocumentFragment();
  let canvas = null;
  let pending = null;
  let attempted = false;
  let modalObserver = null;

  function stage() {
    return document.querySelector("#screen-compare.active .rating-diamond-stage");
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
        await ui.openModal();
        opened = true;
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
          try { ui.closeModal(); }
          catch (error) { console.warn("[VPN Finder] TON Connect modal close failed:", error); }
        }
        modalObserver?.disconnect();
        modalObserver = null;
        document.querySelectorAll('[data-finder-diamond-hidden="true"]').forEach(node => {
          node.style.removeProperty("display");
          node.removeAttribute("data-finder-diamond-hidden");
        });
        document.body.classList.remove("finder-diamond-capture");
        pending = null;
      }
    })();
    return pending;
  }

  window.mountFinderTonDiamond = mount;
  window.parkFinderTonDiamond = park;

  const screen = document.getElementById("screen-compare");
  if (screen) {
    new MutationObserver(() => {
      if (screen.classList.contains("active")) {
        const target = stage();
        if (canvas && target) attach(target);
        else if (!attempted) mount();
      } else {
        park();
      }
    }).observe(screen, { attributes: true, attributeFilter: ["class"] });
  }
})();