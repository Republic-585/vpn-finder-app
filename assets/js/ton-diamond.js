(() => {
  "use strict";
  const MODAL = '[data-tc-wallets-modal-container="true"]';
  const parking = document.createDocumentFragment();
  let canvas = null;
  let pending = null;
  let attempted = false;

  function stage() {
    return document.querySelector("#screen-compare.active .rating-diamond-stage");
  }

  function attach(target) {
    if (!canvas || !target) return false;
    target.appendChild(canvas);
    canvas.classList.add("rating-diamond-canvas");
    const fallback = target.querySelector(".rating-diamond");
    if (fallback) fallback.remove();
    // The upstream renderer resumes on visibilitychange after its canvas is reattached.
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
      let opened = false;
      try {
        // Mount the official SDK diamond in its own hidden modal, then move its live canvas.
        await ui.openModal();
        opened = true;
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
      } else {
        park();
      }
    }).observe(screen, { attributes: true, attributeFilter: ["class"] });
  }
})();