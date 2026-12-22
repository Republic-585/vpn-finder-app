(() => {
  const ROOT = "https://media.githubusercontent.com/media/ilyhalight/telegram-emoji-effects/master/webp/";
  const EFFECTS = {
    heart: { emoji: "❤️", label: "Избранное", src: ROOT + "U+2764/0.webp" },
    fire: { emoji: "🔥", label: "Популярное", src: ROOT + "U+1F525/0.webp" },
    check: { emoji: "✅", label: "Успешное действие", src: ROOT + "U+2705/0.webp" },
    diamond: { emoji: "💎", label: "Кошелёк", src: ROOT + "U+1F48E/0.webp" },
    handshake: { emoji: "🤝", label: "Партнёрство", src: ROOT + "U+1F91D/0.webp" }
  };

  function play(name, target, options = {}) {
    const effect = EFFECTS[name];
    if (!effect || !target || !target.isConnected) return;
    const rect = target.getBoundingClientRect();
    const size = options.size || 54;
    const image = document.createElement("img");
    image.className = "finder-emoji-effect";
    image.src = effect.src;
    image.alt = "";
    image.setAttribute("aria-hidden", "true");
    image.draggable = false;
    image.style.left = (rect.left + rect.width / 2 - size / 2 + window.scrollX) + "px";
    image.style.top = (rect.top + rect.height / 2 - size / 2 + window.scrollY) + "px";
    image.style.width = size + "px";
    image.style.height = size + "px";
    document.body.appendChild(image);
    const remove = () => image.remove();
    image.addEventListener("error", remove, { once: true });
    window.setTimeout(remove, options.duration || 1150);
  }

  window.FinderEmojiEffects = { play, effects: EFFECTS };

  // Favorites: play only when adding, never when removing.
  document.addEventListener("click", event => {
    const button = event.target.closest('[data-action="favorite"], [data-action="favorite-mini"], [data-action="favorite-detail"]');
    if (!button) return;
    window.setTimeout(() => {
      if (button.isConnected && button.classList.contains("is-favorite")) play("heart", button, { size: 62 });
    }, 40);
  });

  // Meaningful destinations get one subtle accent when first opened in this session.
  const seenScreens = new Set();
  const screenObserver = new MutationObserver(() => {
    const active = document.querySelector(".screen.active");
    const id = active?.dataset.screen || active?.id || "";
    if (!id || seenScreens.has(id)) return;
    seenScreens.add(id);
    if (id === "catalog") {
      const heading = document.querySelector("#catalog-main-title");
      if (heading) play("fire", heading, { size: 36, duration: 1050 });
    } else if (id === "wallet") {
      const heading = active.querySelector(".page-heading, h1, h2");
      if (heading) play("diamond", heading, { size: 58 });
    } else if (id === "owners" || id === "partner-apply") {
      const heading = active.querySelector(".page-heading, h1, h2");
      if (heading) play("handshake", heading, { size: 58 });
    }
  });
  screenObserver.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["class"] });

  // Success confirmations: observe only known status containers.
  const successObserver = new MutationObserver(records => {
    for (const record of records) {
      const node = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      const text = (node?.textContent || "").trim().toLowerCase();
      if (!text || !/(отправлен|успешно|получен|сохранен|готово|заявк.*принят)/i.test(text)) continue;
      const target = node.closest(".profile-form-status, .form-status, .partner-application-state, .contact-status") || node;
      if (target.dataset.emojiSuccessPlayed === "1") continue;
      target.dataset.emojiSuccessPlayed = "1";
      play("check", target, { size: 52 });
    }
  });
  successObserver.observe(document.documentElement, { subtree: true, childList: true, characterData: true });

  function mountPreview() {
    if (new URLSearchParams(location.search).get("effects-preview") !== "1" && window.Telegram?.WebApp?.initDataUnsafe?.start_param !== "effects-preview") return;
    const overlay = document.createElement("section");
    overlay.className = "finder-effects-preview";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Предпросмотр анимированных эффектов");
    overlay.innerHTML = '<header class="finder-effects-preview-head"><div><strong>Эффекты Finder</strong><span>Нажмите на эффект, чтобы воспроизвести</span></div><button type="button" class="finder-effects-preview-close" aria-label="Закрыть">×</button></header><div class="finder-effects-preview-grid"></div>';
    const grid = overlay.querySelector(".finder-effects-preview-grid");
    Object.entries(EFFECTS).forEach(([name, effect]) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "finder-effects-preview-card";
      card.innerHTML = '<img src="' + effect.src + '" alt="" draggable="false"><span>' + effect.label + '</span><small>' + effect.emoji + '</small>';
      card.addEventListener("click", () => play(name, card, { size: 76, duration: 1200 }));
      grid.appendChild(card);
    });
    overlay.querySelector(".finder-effects-preview-close").addEventListener("click", () => {
      overlay.remove();
      const url = new URL(location.href);
      url.searchParams.delete("effects-preview");
      history.replaceState(history.state, "", url);
    });
    document.body.appendChild(overlay);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountPreview, { once: true });
  else mountPreview();
})();