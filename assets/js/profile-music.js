(() => {
  const tg = window.Telegram?.WebApp;
  const config = window.FinderSupabaseConfig;
  const root = document.getElementById("finder-music-player");
  const trigger = document.getElementById("finder-music-trigger");
  if (!root || !trigger || !tg?.initData || !config?.url || !config?.publishableKey) return;

  const titleNode = root.querySelector("[data-music-title]");
  const artistNode = root.querySelector("[data-music-artist]");
  const coverNode = root.querySelector("[data-music-cover]");
  const coverPlaceholder = root.querySelector("[data-music-cover-placeholder]");
  const playButton = root.querySelector("[data-music-play]");
  const playIcon = root.querySelector("[data-music-play-icon]");
  const queueButton = root.querySelector("[data-music-queue-toggle]");
  const queueNode = root.querySelector("[data-music-queue]");
  const queueScrollbar = root.querySelector("[data-music-scrollbar]");
  const queueScrollbarThumb = root.querySelector("[data-music-scrollbar-thumb]");
  const sourceButtons = Array.from(root.querySelectorAll("[data-music-source]"));
  const sourceSwitch = root.querySelector(".finder-music-source-switch");
  let sourceIndicator = null;
  if (sourceSwitch) {
    sourceIndicator = document.createElement("span");
    sourceIndicator.className = "finder-music-source-indicator";
    sourceIndicator.setAttribute("aria-hidden", "true");
    sourceSwitch.prepend(sourceIndicator);
  }
  let sourceIndicatorX = 0;
  let sourceIndicatorTargetX = 0;
  let sourceIndicatorVelocity = 0;
  let sourceIndicatorFrame = 0;
  let sourceIndicatorSpringRunning = false;
  let sourceIndicatorInitialized = false;
  let sourceDragging = false;
  let sourceDragMoved = false;
  let sourceDragStartX = 0;
  let sourceDragStartIndicatorX = 0;
  let sourcePointerId = null;
  let suppressSourceClickUntil = 0;
  const sourceSwitchPadding = 0;
  const progressNode = root.querySelector("[data-music-progress]");
  const progressTrack = progressNode?.parentElement;
  let isSeeking = false;
  let activePointerId = null;
  let progressAnimationFrame = 0;
  const audio = new Audio();
  audio.preload = "none";
  audio.playsInline = true;
  audio.crossOrigin = "anonymous";

  let telegramTracks = [];
  let radioTracks = [];
  let tracks = [];
  let activeUserId = Number(tg.initDataUnsafe?.user?.id || 0);
  const sourceStorageKey = () => "finder-music-source:" + activeUserId;
  let mode = (() => { try { return localStorage.getItem(sourceStorageKey()) === "radio" ? "radio" : "telegram"; } catch (_) { return "telegram"; } })();
  let telegramIndex = 0;
  let radioIndex = 0;
  let currentIndex = 0;
  let telegramPosition = 0;
  let radioPosition = 0;
  let radioLoaded = false;
  let radioSelectionInitialized = false;
  let switchingSource = false;
  let radioErrorSkips = 0;
  let loaded = false;
  let musicLinksLoadedAt = 0;
  let queueOpen = false;
  let panelOpen = false;
  const radioFavoritesKey = () => "finder-radio-favorites:" + activeUserId;
  const radioFavoriteSnapshotsKey = () => "finder-radio-favorite-stations:" + activeUserId;
  const radioCatalogKey = () => "finder-radio-catalog:" + activeUserId;
  let radioFavoriteIds = new Set();
  let radioFavoriteSnapshots = new Map();
  function loadRadioFavorites() {
    radioFavoriteIds = new Set();
    radioFavoriteSnapshots = new Map();
    try {
      const savedFavorites = JSON.parse(localStorage.getItem(radioFavoritesKey()) || "[]");
      if (Array.isArray(savedFavorites)) radioFavoriteIds = new Set(savedFavorites.filter(id => typeof id === "string"));
      const savedSnapshots = JSON.parse(localStorage.getItem(radioFavoriteSnapshotsKey()) || "[]");
      if (Array.isArray(savedSnapshots)) savedSnapshots.forEach(station => {
        if (station && typeof station.file_unique_id === "string" && typeof station.stream_url === "string" && station.stream_url.startsWith("https://")) {
          radioFavoriteSnapshots.set(station.file_unique_id, station);
        }
      });
    } catch (_) {}
  }
  loadRadioFavorites();

  const endpoint = config.url.replace(/\/$/, "") + "/functions/v1/telegram-bot";
  const formatTime = value => {
    const seconds = Math.max(0, Math.floor(Number(value) || 0));
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  };
  function seekDuration() {
    const duration = Number(audio.duration);
    return Number.isFinite(duration) && duration > 0 ? duration : 0;
  }
  function updateProgress() {
    if (!progressTrack || !progressNode) return;
    const duration = seekDuration();
    const current = duration ? Math.min(duration, Math.max(0, Number(audio.currentTime) || 0)) : 0;
    if (!isSeeking) progressNode.style.transform = "scaleX(" + (duration ? current / duration : 0) + ")";
    progressTrack.setAttribute("aria-valuemax", String(duration || 0));
    progressTrack.setAttribute("aria-valuenow", String(current));
    progressTrack.setAttribute("aria-valuetext", duration ? formatTime(current) + " из " + formatTime(duration) : "Перемотка недоступна");
    progressTrack.setAttribute("aria-disabled", String(!duration));
    progressTrack.tabIndex = duration ? 0 : -1;
  }
  function seekFromClientX(clientX) {
    const duration = seekDuration();
    if (!duration || !progressTrack) return;
    const rect = progressTrack.getBoundingClientRect();
    if (!rect.width) return;
    const fraction = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const nextTime = fraction * duration;
    try {
      audio.currentTime = nextTime;
      progressNode.style.transform = "scaleX(" + fraction + ")";
      updateProgress();
    } catch (_) {}
  }
  async function request(payload) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: config.publishableKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ ...payload, initData: tg.initData })
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) throw new Error(data?.error || "Profile music request failed");
    return data;
  }
  function currentTrack() {
    return tracks[currentIndex] || null;
  }
  function syncActiveSource() {
    tracks = mode === "radio" ? radioTracks : telegramTracks;
    currentIndex = mode === "radio" ? radioIndex : telegramIndex;
  }
  function rememberSourceState() {
    if (mode === "radio") {
      radioIndex = currentIndex;
      radioPosition = 0;
    } else {
      telegramIndex = currentIndex;
      telegramPosition = seekDuration() ? audio.currentTime : 0;
    }
  }
  function saveSourcePreference() {
    try { localStorage.setItem(sourceStorageKey(), mode); } catch (_) {}
  }
  function animateSourceIndicator() {
    if (!sourceIndicator || sourceIndicatorSpringRunning) return;
    sourceIndicatorSpringRunning = true;
    const tick = () => {
      // Use the same damped spring as the notification toggle thumb.
      const stiffness = 0.15;
      const damping = 0.75;
      const force = (sourceIndicatorTargetX - sourceIndicatorX) * stiffness;
      sourceIndicatorVelocity = (sourceIndicatorVelocity + force) * damping;
      sourceIndicatorX += sourceIndicatorVelocity;
      if (Math.abs(sourceIndicatorVelocity) < 0.1 &&
          Math.abs(sourceIndicatorTargetX - sourceIndicatorX) < 0.1) {
        sourceIndicatorX = sourceIndicatorTargetX;
        sourceIndicatorVelocity = 0;
      }
      sourceIndicator.style.transform = "translate3d(" + sourceIndicatorX.toFixed(3) + "px,0,0)";
      if (sourceIndicatorVelocity !== 0 ||
          Math.abs(sourceIndicatorTargetX - sourceIndicatorX) >= 0.1) {
        sourceIndicatorFrame = requestAnimationFrame(tick);
      } else {
        sourceIndicator.style.transform = "translate3d(" + sourceIndicatorTargetX + "px,0,0)";
        sourceIndicatorSpringRunning = false;
        sourceIndicatorFrame = 0;
      }
    };
    sourceIndicatorFrame = requestAnimationFrame(tick);
  }
  function moveSourceIndicator(snap = false) {
    if (!sourceIndicator || !sourceSwitch) return;
    const activeButton = sourceButtons.find(button => button.dataset.musicSource === mode);
    if (!activeButton) return;
    const switchWidth = sourceSwitch.clientWidth;
    const buttonWidth = activeButton.offsetWidth;
    if (!switchWidth || !buttonWidth) return;
    sourceIndicator.style.width = buttonWidth + "px";
    sourceIndicatorTargetX = activeButton.offsetLeft;
    if (snap || !sourceIndicatorInitialized) {
      if (sourceIndicatorFrame) cancelAnimationFrame(sourceIndicatorFrame);
      sourceIndicatorSpringRunning = false;
      sourceIndicatorVelocity = 0;
      sourceIndicatorX = sourceIndicatorTargetX;
      sourceIndicator.style.transform = "translate3d(" + sourceIndicatorX + "px,0,0)";
      sourceIndicator.style.opacity = "1";
      sourceIndicatorInitialized = true;
      return;
    }
    animateSourceIndicator();
  }
  function closestSourceAt(x) {
    const center = x + sourceIndicator.offsetWidth / 2;
    return sourceButtons.reduce((best, button) => {
      const rect = button.getBoundingClientRect();
      const switchRect = sourceSwitch.getBoundingClientRect();
      const buttonCenter = rect.left - switchRect.left + rect.width / 2;
      const distance = Math.abs(buttonCenter - center);
      return !best || distance < best.distance ? { button, distance } : best;
    }, null)?.button || null;
  }
  function startSourceDrag(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    sourceDragging = false;
    sourceDragMoved = false;
    sourcePointerId = event.pointerId;
    sourceDragStartX = event.clientX;
    if (sourceIndicatorFrame) cancelAnimationFrame(sourceIndicatorFrame);
    sourceIndicatorFrame = 0;
    sourceIndicatorSpringRunning = false;
    sourceIndicatorVelocity = 0;
    sourceIndicatorX = sourceIndicator.getBoundingClientRect().left - sourceSwitch.getBoundingClientRect().left;
    sourceDragStartIndicatorX = sourceIndicatorX;

  }
  function moveSourceDrag(event) {
    if (event.pointerId !== sourcePointerId) return;
    const deltaX = event.clientX - sourceDragStartX;
    if (!sourceDragging && Math.abs(deltaX) > 5) {
      sourceDragging = true;
      sourceDragMoved = true;
      sourceIndicator.classList.add("is-dragging");
      try { sourceSwitch.setPointerCapture(event.pointerId); } catch (_) {}
    }
    if (!sourceDragging) return;
    event.preventDefault();
    const maxX = Math.max(sourceSwitchPadding, sourceSwitch.clientWidth - sourceIndicator.offsetWidth - sourceSwitchPadding);
    sourceIndicatorX = Math.max(sourceSwitchPadding, Math.min(sourceDragStartIndicatorX + deltaX, maxX));
    sourceIndicator.style.transform = "translate3d(" + sourceIndicatorX + "px,0,0)";
  }
  function finishSourceDrag(event) {
    if (event.pointerId !== sourcePointerId) return;
    const wasDragging = sourceDragging;
    sourcePointerId = null;
    if (!wasDragging) return;
    sourceDragging = false;
    sourceIndicator.classList.remove("is-dragging");
    try {
      if (sourceSwitch.hasPointerCapture(event.pointerId)) sourceSwitch.releasePointerCapture(event.pointerId);
    } catch (_) {}
    if (event.type === "pointercancel") {
      moveSourceIndicator();
      return;
    }
    const targetButton = closestSourceAt(sourceIndicatorX);
    if (targetButton) {
      suppressSourceClickUntil = Date.now() + 450;
      const targetMode = targetButton.dataset.musicSource;
      if (targetMode !== mode) switchSource(targetMode);
      else moveSourceIndicator();
    } else {
      moveSourceIndicator();
    }
  }
  function updateSourceButtons() {
    sourceButtons.forEach(button => {
      const source = button.dataset.musicSource;
      const active = source === mode;
      button.disabled = source === "telegram" ? !telegramTracks.length : (radioLoaded && !radioTracks.length);
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    moveSourceIndicator();
  }
  function loadRadioCatalog() {
    try {
      const saved = JSON.parse(localStorage.getItem(radioCatalogKey()) || "[]");
      if (!Array.isArray(saved)) return [];
      return saved.filter(station =>
        station &&
        typeof station.file_unique_id === "string" &&
        typeof station.title === "string" &&
        typeof station.stream_url === "string" &&
        station.stream_url.startsWith("https://")
      ).map(station => ({
        file_unique_id: station.file_unique_id,
        title: station.title,
        performer: typeof station.performer === "string" ? station.performer : "Radio",
        genre: typeof station.genre === "string" ? station.genre : (station.performer || "Radio"),
        duration: 0,
        playable: true,
        stream_url: station.stream_url,
        thumbnail_url: typeof station.thumbnail_url === "string" && station.thumbnail_url.startsWith("https://") ? station.thumbnail_url : ""
      }));
    } catch (_) {
      return [];
    }
  }
  function saveRadioCatalog(stations) {
    try {
      localStorage.setItem(radioCatalogKey(), JSON.stringify(stations.map(station => ({
        file_unique_id: station.file_unique_id,
        title: station.title || "Radio",
        performer: station.performer || "Radio",
        genre: station.genre || station.performer || "Radio",
        stream_url: station.stream_url,
        thumbnail_url: station.thumbnail_url || ""
      }))));
    } catch (_) {}
  }
  function saveRadioFavorites() {
    try {
      localStorage.setItem(radioFavoritesKey(), JSON.stringify(Array.from(radioFavoriteIds)));
      localStorage.setItem(radioFavoriteSnapshotsKey(), JSON.stringify(Array.from(radioFavoriteSnapshots.values())));
    } catch (_) {}
  }
  function isVerifiedRadioFavorite(track) {
    if (!track || !radioFavoriteIds.has(track.file_unique_id)) return false;
    const snapshot = radioFavoriteSnapshots.get(track.file_unique_id);
    return Boolean(snapshot && snapshot.stream_url === track.stream_url);
  }
  function getInitialRadioIndex() {
    const favoriteIndexes = radioTracks.reduce((indexes, track, index) => {
      if (isVerifiedRadioFavorite(track)) indexes.push(index);
      return indexes;
    }, []);
    const candidates = favoriteIndexes.length ? favoriteIndexes : radioTracks.map((_, index) => index);
    return candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : 0;
  }
  function toggleRadioFavorite(trackId) {
    const station = radioTracks.find(track => track.file_unique_id === trackId);
    if (radioFavoriteIds.has(trackId)) {
      radioFavoriteIds.delete(trackId);
      radioFavoriteSnapshots.delete(trackId);
    } else {
      radioFavoriteIds.add(trackId);
      if (station) radioFavoriteSnapshots.set(trackId, { ...station });
    }
    saveRadioFavorites();
    renderQueue();
  }
  function setCover(track) {
    const url = typeof track?.thumbnail_url === "string" ? track.thumbnail_url : "";
    const showPlaceholder = () => {
      coverNode.hidden = true;
      if (coverPlaceholder) coverPlaceholder.hidden = false;
    };
    if (!url) {
      coverNode.dataset.coverUrl = "";
      coverNode.removeAttribute("src");
      showPlaceholder();
      return;
    }
    if (coverNode.dataset.coverUrl === url) {
      if (coverNode.complete && coverNode.naturalWidth > 0) {
        coverNode.hidden = false;
        if (coverPlaceholder) coverPlaceholder.hidden = true;
      }
      return;
    }
    coverNode.dataset.coverUrl = url;
    coverNode.hidden = true;
    if (coverPlaceholder) coverPlaceholder.hidden = true;
    coverNode.onload = () => {
      if (coverNode.dataset.coverUrl !== url) return;
      coverNode.hidden = false;
      if (coverPlaceholder) coverPlaceholder.hidden = true;
    };
    coverNode.onerror = () => {
      if (coverNode.dataset.coverUrl === url) showPlaceholder();
    };
    coverNode.src = url;
    if (coverNode.complete && coverNode.naturalWidth > 0) {
      coverNode.hidden = false;
      if (coverPlaceholder) coverPlaceholder.hidden = true;
    }
  }
  function renderQueue() {
    const fragment = document.createDocumentFragment();
    const appendStation = index => {
      const track = tracks[index];
      const item = document.createElement("div");
      item.className = "finder-music-queue-item" + (index === currentIndex ? " is-current" : "");
      const select = document.createElement("button");
      select.type = "button";
      select.className = "finder-music-queue-select";
      select.dataset.index = String(index);
      select.setAttribute("aria-label", "Включить " + (track.title || "станцию"));
      const thumbnail = document.createElement("img");
      thumbnail.className = "finder-music-queue-cover";
      thumbnail.alt = "";
      thumbnail.loading = "lazy";
      thumbnail.decoding = "async";
      const placeholder = document.createElement("span");
      placeholder.className = "finder-music-queue-placeholder";
      placeholder.setAttribute("aria-hidden", "true");
      placeholder.textContent = "♫";
      thumbnail.hidden = !track.thumbnail_url;
      placeholder.hidden = Boolean(track.thumbnail_url);
      if (track.thumbnail_url) {
        thumbnail.src = track.thumbnail_url;
        thumbnail.onerror = () => { thumbnail.hidden = true; placeholder.hidden = false; };
        thumbnail.onload = () => { thumbnail.hidden = false; placeholder.hidden = true; };
      }
      const copy = document.createElement("span");
      copy.className = "finder-music-queue-copy";
      const name = document.createElement("strong");
      name.textContent = track.title || "Без названия";
      const artist = document.createElement("span");
      artist.textContent = mode === "radio" ? " " : (track.performer || " ");
      copy.append(name, artist);
      const duration = document.createElement("span");
      duration.className = "finder-music-queue-duration";
      duration.textContent = mode === "radio" ? "LIVE" : formatTime(track.duration);
      select.append(thumbnail, placeholder, copy, duration);
      item.append(select);
      if (mode === "radio") {
        const favorite = document.createElement("button");
        favorite.type = "button";
        const isFavorite = isVerifiedRadioFavorite(track);
        favorite.className = "finder-music-favorite" + (isFavorite ? " is-favorite" : "");
        favorite.dataset.favoriteId = track.file_unique_id;
        favorite.setAttribute("aria-label", isFavorite ? "Убрать из избранного" : "Добавить в избранное");
        favorite.setAttribute("aria-pressed", String(isFavorite));
        favorite.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 5.1-8.8 11-8.8 11s-8.8-5.9-8.8-11A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z"/></svg>';
        item.append(favorite);
      }
      fragment.append(item);
    };

    if (mode === "radio") {
      const favoritesHeading = document.createElement("div");
      favoritesHeading.className = "finder-music-genre-heading";
      favoritesHeading.textContent = "Мой выбор";
      fragment.append(favoritesHeading);
      tracks.forEach((track, index) => {
        if (isVerifiedRadioFavorite(track)) appendStation(index);
      });
    }

    let lastGenre = "";
    tracks.forEach((track, index) => {
      if (mode === "radio") {
        const genre = track.genre || track.performer || "Radio";
        if (genre !== lastGenre) {
          const heading = document.createElement("div");
          heading.className = "finder-music-genre-heading";
          heading.textContent = genre;
          fragment.append(heading);
          lastGenre = genre;
        }
      }
      appendStation(index);
    });
    queueNode.replaceChildren(fragment);
    requestAnimationFrame(updateQueueScrollbar);
  }
  function updateQueueScrollbar() {
    if (!queueScrollbar || !queueScrollbarThumb) return;
    if (!queueOpen) {
      queueScrollbar.hidden = true;
      return;
    }
    // Measure only after revealing it: a hidden element has clientHeight === 0.
    queueScrollbar.hidden = false;
    const viewport = queueNode.clientHeight;
    const content = queueNode.scrollHeight;
    const trackHeight = queueScrollbar.clientHeight;
    const maxScroll = content - viewport;
    if (maxScroll <= 1 || trackHeight <= 0) {
      queueScrollbar.hidden = true;
      return;
    }
    const thumbHeight = Math.min(trackHeight, Math.max(22, trackHeight * viewport / content));
    const thumbTravel = Math.max(0, trackHeight - thumbHeight);
    const thumbTop = maxScroll > 0 ? (queueNode.scrollTop / maxScroll) * thumbTravel : 0;
    queueScrollbarThumb.style.height = thumbHeight + "px";
    queueScrollbarThumb.style.transform = "translateY(" + thumbTop + "px)";
  }
  function updateQueueSelection() {
    queueNode.querySelectorAll(".finder-music-queue-item").forEach(item => {
      const stationIndex = Number(item.querySelector(".finder-music-queue-select")?.dataset.index);
      item.classList.toggle("is-current", stationIndex === currentIndex);
    });
  }
  function updateTriggerControl() {
    const icon = trigger.querySelector("svg");
    if (!icon) return;
    const playPath = '<path d="M8 5.5c-.7-.4-1.5.1-1.5.9v11.2c0 .8.9 1.3 1.6.9l9-5.6c.6-.4.6-1.3 0-1.7L8 5.5Z"/>';
    const closePath = '<path d="M7.5 7.5 16.5 16.5M16.5 7.5 7.5 16.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>';
    icon.innerHTML = panelOpen ? closePath : playPath;
    icon.classList.toggle("is-close-icon", panelOpen);
    icon.classList.remove("is-play-icon");
    trigger.setAttribute("aria-expanded", String(panelOpen));
    trigger.setAttribute("aria-label", panelOpen ? "Закрыть плеер" : "Открыть плеер");
  }
  function render() {
    updateTriggerControl();
    const track = currentTrack();
    if (!track) return;
    titleNode.textContent = track.title || "Без названия";
    artistNode.textContent = mode === "radio" ? ((track.performer || "Finder Radio") + " · LIVE") : (track.performer || "Telegram");
    setCover(track);
    if (progressTrack) progressTrack.hidden = mode === "radio";
    updateProgress();
    const playing = !audio.paused && !audio.ended;
    const pausePath = '<path d="M8.4 6.2h1.8c.7 0 1.2.5 1.2 1.2v9.2c0 .7-.5 1.2-1.2 1.2H8.4c-.7 0-1.2-.5-1.2-1.2V7.4c0-.7.5-1.2 1.2-1.2Zm5.4 0h1.8c.7 0 1.2.5 1.2 1.2v9.2c0 .7-.5 1.2-1.2 1.2h-1.8c-.7 0-1.2-.5-1.2-1.2V7.4c0-.7.5-1.2 1.2-1.2Z"/>';
    playIcon.innerHTML = playing ? pausePath : '<path d="M8.2 5.9c-.8-.5-1.8.1-1.8 1v10.2c0 .9 1 1.5 1.8 1l8.4-5.1c.7-.4.7-1.4 0-1.8L8.2 5.9Z"/>';
    playButton.setAttribute("aria-label", playing ? "Пауза" : "Воспроизвести");
    queueButton.setAttribute("aria-expanded", String(queueOpen));
    updateSourceButtons();
    root.classList.toggle("is-queue-open", queueOpen);
    updateQueueSelection();
    requestAnimationFrame(updateQueueScrollbar);
  }
  async function refreshMusicLinksIfNeeded() {
    if (mode !== "telegram" || Date.now() - musicLinksLoadedAt < 8 * 60 * 1000) return;
    const result = await request({ action: "getProfileAudios" });
    const freshTracks = Array.isArray(result.audios) ? result.audios : [];
    if (!freshTracks.length) throw new Error("Profile music list is empty");
    const freshById = new Map(freshTracks.map(track => [track.file_unique_id, track]));
    telegramTracks = telegramTracks.map(track => {
      const fresh = freshById.get(track.file_unique_id);
      return fresh ? { ...track, ...fresh } : track;
    });
    syncActiveSource();
    musicLinksLoadedAt = Date.now();
    renderQueue();
    render();
  }
  async function selectTrack(index, autoplay) {
    if (!tracks.length) return;
    const previousIndex = currentIndex;
    currentIndex = (index + tracks.length) % tracks.length;
    if (previousIndex !== currentIndex) {
      if (mode === "radio") radioPosition = 0;
      else telegramPosition = 0;
    }
    if (mode === "radio") radioIndex = currentIndex;
    else telegramIndex = currentIndex;
    try {
      if (mode === "telegram") await refreshMusicLinksIfNeeded();
    } catch (error) {
      console.warn("[Finder music] Could not refresh expired track links:", error?.message || error);
    }
    const track = currentTrack();
    if (!track?.playable || !track.stream_url) {
      audio.pause();
      audio.removeAttribute("src");
      render();
      return;
    }
    audio.src = track.stream_url;
    const resumeAt = mode === "telegram" ? telegramPosition : 0;
    if (resumeAt > 0) {
      const restorePosition = () => {
        if (mode === "telegram" && audio.src === new URL(track.stream_url, location.href).href) {
          try { audio.currentTime = Math.min(resumeAt, Math.max(0, audio.duration - 1)); } catch (_) {}
        }
      };
      audio.addEventListener("loadedmetadata", restorePosition, { once: true });
    }
    render();
    if (autoplay) {
      const playPromise = audio.play();
      if (playPromise?.catch) playPromise.catch(() => {
        playButton.setAttribute("aria-label", "Повторить воспроизведение");
      });
    }
  }
  async function switchSource(nextMode) {
    if (nextMode !== "telegram" && nextMode !== "radio") return;
    if (nextMode === "telegram" && !telegramTracks.length) return;
    if (nextMode === mode || switchingSource) return;
    switchingSource = true;
    rememberSourceState();
    mode = nextMode;
    saveSourcePreference();
    // Move the glass lens and active label immediately; catalog loading must not
    // hold the visual interaction behind network requests.
    updateSourceButtons();
    if (mode === "radio" && !radioLoaded) {
      try {
        await loadRadioStations();
        radioLoaded = true;
      } catch (error) {
        console.warn("[Finder music] Radio unavailable:", error?.message || error);
        mode = "telegram";
        saveSourcePreference();
        syncActiveSource();
        renderQueue();
        render();
        switchingSource = false;
        return;
      }
    }
    syncActiveSource();
    if (mode === "radio" && !radioTracks.length) {
      switchingSource = false;
      render();
      return;
    }
    if (mode === "radio" && !radioSelectionInitialized) {
      radioIndex = getInitialRadioIndex();
      currentIndex = radioIndex;
      radioSelectionInitialized = true;
    }
    renderQueue();
    render();
    switchingSource = false;
  }
  function togglePlayback() {
    const track = currentTrack();
    if (!track) return;
    if (!track.playable || !track.stream_url) return;
    if (!audio.paused && !audio.ended) {
      audio.pause();
      return;
    }
    if (audio.src && audio.src === new URL(track.stream_url, location.href).href) {
      audio.play().catch(() => {});
      return;
    }
    selectTrack(currentIndex, true);
  }
  function revealPlayerFromTrigger() {
    root.hidden = false;
    requestAnimationFrame(() => moveSourceIndicator(true));
    const from = trigger.getBoundingClientRect();
    const to = root.getBoundingClientRect();
    const sx = from.width / Math.max(1, to.width);
    const sy = from.height / Math.max(1, to.height);
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    root.animate([
      { transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})`, opacity: .72, borderRadius: "18px" },
      { transform: "translate(0,0) scale(1,1)", opacity: 1, borderRadius: "23px" }
    ], { duration: 480, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  trigger.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    try { tg.HapticFeedback?.impactOccurred("light"); } catch (_) {}
    if (!panelOpen) {
      panelOpen = true;
      document.body.classList.add("finder-music-panel-open");
      updateTriggerControl();
      revealPlayerFromTrigger();
      render();
      return;
    }
    panelOpen = false;
    document.body.classList.remove("finder-music-panel-open");
    queueOpen = false;
    root.classList.remove("is-queue-open");
    root.hidden = true;
    updateTriggerControl();
  });
  document.addEventListener("click", event => {
    if (!panelOpen || root.contains(event.target) || trigger.contains(event.target)) return;
    panelOpen = false;
    document.body.classList.remove("finder-music-panel-open");
    root.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    queueOpen = false;
    render();
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !panelOpen) return;
    panelOpen = false;
    document.body.classList.remove("finder-music-panel-open");
    queueOpen = false;
    root.classList.remove("is-queue-open");
    root.hidden = true;
    updateTriggerControl();
  });
  sourceSwitch?.addEventListener("pointerdown", startSourceDrag);
  sourceSwitch?.addEventListener("pointermove", moveSourceDrag);
  sourceSwitch?.addEventListener("pointerup", finishSourceDrag);
  sourceSwitch?.addEventListener("pointercancel", finishSourceDrag);
  sourceSwitch?.addEventListener("lostpointercapture", event => {
    if (event.pointerId !== sourcePointerId || !sourceDragging) return;
    sourceDragging = false;
    sourcePointerId = null;
    sourceIndicator.classList.remove("is-dragging");
    moveSourceIndicator();
  });
  sourceSwitch?.addEventListener("click", event => {
    if (Date.now() < suppressSourceClickUntil) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  sourceButtons.forEach(button => button.addEventListener("click", () => switchSource(button.dataset.musicSource)));
  window.addEventListener("resize", () => moveSourceIndicator(true));
  window.addEventListener("orientationchange", () => moveSourceIndicator(true));
  tg?.onEvent?.("viewportChanged", () => moveSourceIndicator(true));
  playButton.addEventListener("click", togglePlayback);
  root.querySelector("[data-music-next]").addEventListener("click", () => selectTrack(currentIndex + 1, true));
  root.querySelector("[data-music-previous]").addEventListener("click", () => {
    if (audio.currentTime > 3) audio.currentTime = 0;
    else selectTrack(currentIndex - 1, true);
  });
  queueButton.addEventListener("click", () => {
    queueOpen = !queueOpen;
    render();
  });
  queueNode.addEventListener("scroll", updateQueueScrollbar, { passive: true });
  window.addEventListener("resize", updateQueueScrollbar);
  queueNode.addEventListener("click", event => {
    const favorite = event.target.closest("[data-favorite-id]");
    if (favorite) {
      event.preventDefault();
      event.stopPropagation();
      toggleRadioFavorite(favorite.dataset.favoriteId);
      return;
    }
    const item = event.target.closest("[data-index]");
    if (!item) return;
    selectTrack(Number(item.dataset.index), true);
    render();
  });
  function stopProgressAnimation() {
    if (progressAnimationFrame) cancelAnimationFrame(progressAnimationFrame);
    progressAnimationFrame = 0;
    updateProgress();
  }
  function animateProgress() {
    if (audio.paused || audio.ended) {
      progressAnimationFrame = 0;
      updateProgress();
      return;
    }
    updateProgress();
    progressAnimationFrame = requestAnimationFrame(animateProgress);
  }
  audio.addEventListener("play", () => {
    render();
    if (!progressAnimationFrame) progressAnimationFrame = requestAnimationFrame(animateProgress);
  });
  audio.addEventListener("pause", () => {
    stopProgressAnimation();
    render();
  });
  audio.addEventListener("ended", () => {
    stopProgressAnimation();
    selectTrack(currentIndex + 1, true);
  });
  if (progressTrack) {
    progressTrack.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !seekDuration()) return;
      event.preventDefault();
      isSeeking = true;
      activePointerId = event.pointerId;
      try { progressTrack.setPointerCapture(event.pointerId); } catch (_) {}
      seekFromClientX(event.clientX);
    });
    progressTrack.addEventListener("pointermove", event => {
      if (!isSeeking || event.pointerId !== activePointerId) return;
      seekFromClientX(event.clientX);
    });
    const finishSeeking = event => {
      if (!isSeeking || (event && event.pointerId !== activePointerId)) return;
      isSeeking = false;
      activePointerId = null;
      updateProgress();
    };
    progressTrack.addEventListener("pointerup", finishSeeking);
    progressTrack.addEventListener("pointercancel", finishSeeking);
    progressTrack.addEventListener("lostpointercapture", finishSeeking);
    progressTrack.addEventListener("keydown", event => {
      const duration = seekDuration();
      if (!duration) return;
      let nextTime = audio.currentTime;
      if (event.key === "ArrowLeft") nextTime -= event.shiftKey ? 15 : 5;
      else if (event.key === "ArrowRight") nextTime += event.shiftKey ? 15 : 5;
      else if (event.key === "Home") nextTime = 0;
      else if (event.key === "End") nextTime = duration;
      else return;
      event.preventDefault();
      try { audio.currentTime = Math.max(0, Math.min(duration, nextTime)); } catch (_) {}
      updateProgress();
    });
  }
  audio.addEventListener("timeupdate", updateProgress);
  audio.addEventListener("loadedmetadata", updateProgress);
  audio.addEventListener("durationchange", updateProgress);
  audio.addEventListener("seeking", updateProgress);
  audio.addEventListener("seeked", updateProgress);
  audio.addEventListener("playing", () => { radioErrorSkips = 0; });
  audio.addEventListener("error", () => {
    root.dataset.musicError = "playback";
    if (mode === "radio" && radioErrorSkips < tracks.length - 1 && tracks.length > 1) {
      radioErrorSkips += 1;
      selectTrack(currentIndex + 1, true);
    }
  });

  const radioGenres = [
    { tags: ["electronic"], label: "Electronic" },
    { tags: ["hip-hop"], label: "Hip-Hop" },
    { tags: ["rock"], label: "Rock" },
    { tags: ["chillout"], label: "Chill" },
    { tags: ["lofi", "lo-fi", "lofi hip hop", "chillhop"], label: "Lo-Fi" },
    { tags: ["jazz"], label: "Jazz" },
    { tags: ["pop"], label: "Pop" },
    { tags: ["classical"], label: "Classical" }
  ];
  function cleanRadioStationTitle(value) {
    const cleaned = String(value || "")
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/[0-9０-９]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const words = cleaned.split(" ").filter(word => /[\p{L}]/u.test(word));
    return words.slice(0, 2).join(" ") || "Radio";
  }
  const curatedRadioStations = [
    {
      file_unique_id: "radio:curated:fluxfm-chillhop",
      title: "FluxFM",
      performer: "Lo-Fi",
      genre: "Lo-Fi",
      duration: 0,
      playable: true,
      stream_url: "https://streams.fluxfm.de/Chillhop/mp3-128/streams.fluxfm.de/",
      thumbnail_url: "https://www.google.com/s2/favicons?domain=fluxfm.de&sz=128"
    },
    {
      file_unique_id: "radio:curated:i-love-chillhop",
      title: "I Love",
      performer: "Lo-Fi",
      genre: "Lo-Fi",
      duration: 0,
      playable: true,
      stream_url: "https://play.ilovemusic.de/ilm_ilovechillhop/mp3-192/",
      thumbnail_url: "https://www.google.com/s2/favicons?domain=ilovemusic.de&sz=128"
    },
    {
      file_unique_id: "radio:curated:hunter-fm-lofi",
      title: "Hunter.FM",
      performer: "Lo-Fi",
      genre: "Lo-Fi",
      duration: 0,
      playable: true,
      stream_url: "https://live.hunter.fm/lofi_normal",
      thumbnail_url: "https://www.google.com/s2/favicons?domain=hunter.fm&sz=128"
    },
    {
      file_unique_id: "radio:curated:kalizo-lofi",
      title: "Kalizo Radio",
      performer: "Lo-Fi",
      genre: "Lo-Fi",
      duration: 0,
      playable: true,
      stream_url: "https://streams.dez.ovh/listen/chillofi/radio.mp3",
      thumbnail_url: "https://www.google.com/s2/favicons?domain=kalizoradio.com&sz=128"
    },
    {
      file_unique_id: "radio:curated:japanese-edm",
      title: "Japanese EDM",
      performer: "Electronic",
      genre: "Electronic",
      duration: 0,
      playable: true,
      stream_url: "https://edmdnb.com:8070/radio.mp3",
      thumbnail_url: "https://www.google.com/s2/favicons?domain=edmdnb.com&sz=128"
    },
    {
      file_unique_id: "radio:curated:sacuradio",
      title: "SacuRadio",
      performer: "Electronic",
      genre: "Electronic",
      duration: 0,
      playable: true,
      stream_url: "https://player.rise-fm.com/risefm/sacuradio_320",
      thumbnail_url: "https://player.rise-fm.com/logos/logosacura.png"
    },
    {
      file_unique_id: "radio:curated:badradio-phonk",
      title: "Badradio",
      performer: "Hip-Hop",
      genre: "Hip-Hop",
      duration: 0,
      playable: true,
      stream_url: "https://s2.radio.co/s2b2b68744/listen",
      thumbnail_url: "https://logo.tuner-radio.com/273-badradio-24-7-og-phonk-memphis-houston-trap-trill.png"
    },
    {
      file_unique_id: "radio:curated:cliamp-ncs-phonk",
      title: "CLIAMP",
      performer: "Electronic",
      genre: "Electronic",
      duration: 0,
      playable: true,
      stream_url: "https://radio.cliamp.stream/ncs-phonk/stream",
      thumbnail_url: "https://logo.tuner-radio.com/16-cliamp-ncs-phonk.svg"
    },
    {
      file_unique_id: "radio:curated:huge-fm-phonk",
      title: "HUGE FM",
      performer: "Electronic",
      genre: "Electronic",
      duration: 0,
      playable: true,
      stream_url: "https://radio.linuxmc.tech/huge-fm",
      thumbnail_url: "https://logo.tuner-radio.com/2733-huge-fm.ico"
    },
    {
      file_unique_id: "radio:curated:laut-fm-phonk",
      title: "Laut FM",
      performer: "Electronic",
      genre: "Electronic",
      duration: 0,
      playable: true,
      stream_url: "https://stream.laut.fm/phonk",
      thumbnail_url: "https://logo.tuner-radio.com/3081-laut-fm-phonk.jpg"
    },
    {
      file_unique_id: "radio:curated:libertymp-phonk",
      title: "LibertyMP",
      performer: "Electronic",
      genre: "Electronic",
      duration: 0,
      playable: true,
      stream_url: "https://hs1.radiolibertymp.ro/listen/lmpphonk/stream.mp3",
      thumbnail_url: "https://logo.tuner-radio.com/315-libertymp-phonk-cluj-napoca.jpg"
    },
    {
      file_unique_id: "radio:curated:phonk-nation",
      title: "Phonk Nation",
      performer: "Electronic",
      genre: "Electronic",
      duration: 0,
      playable: true,
      stream_url: "https://radio.mxnticek.eu/listen/phonk/128.mp3",
      thumbnail_url: ""
    },
    {
      file_unique_id: "radio:curated:phonk-radio",
      title: "PHONK RADIO",
      performer: "Electronic",
      genre: "Electronic",
      duration: 0,
      playable: true,
      stream_url: "https://stream.zeno.fm/71ntub27u18uv",
      thumbnail_url: "https://logo.tuner-radio.com/170-phonk-radio.png"
    },
    {
      file_unique_id: "radio:curated:phonkio-radio",
      title: "Phonkio",
      performer: "Hip-Hop",
      genre: "Hip-Hop",
      duration: 0,
      playable: true,
      stream_url: "https://stream.phonkioradio.com/listen/phonkio_radio/radio.mp3",
      thumbnail_url: "https://www.phonkioradio.com/phonkioradio.jpg"
    }
  ];
  async function loadRadioStations() {
    mode = "radio";
    const queries = radioGenres.flatMap(genre => genre.tags.map(tag => ({ genre, tag })));
    const results = await Promise.allSettled(queries.map(async ({ genre, tag }) => {
      const url = new URL("https://de1.api.radio-browser.info/json/stations/search");
      url.searchParams.set("tag", tag);
      url.searchParams.set("limit", "8");
      url.searchParams.set("hidebroken", "true");
      url.searchParams.set("lastcheckok", "1");
      url.searchParams.set("is_https", "true");
      url.searchParams.set("order", "lastchecktime");
      url.searchParams.set("reverse", "true");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      try {
        const response = await fetch(url.toString(), {
          method: "GET",
          headers: { Accept: "application/json" },
          signal: controller.signal,
          cache: "no-store"
        });
        if (!response.ok) throw new Error("Radio directory returned " + response.status);
        const stations = await response.json();
        return (Array.isArray(stations) ? stations : []).map(station => {
          const stream = typeof station.url_resolved === "string" ? station.url_resolved : "";
          const artwork = typeof station.favicon === "string" && station.favicon.startsWith("https://") ? station.favicon : "";
          return {
            file_unique_id: "radio:" + String(station.stationuuid || stream),
            title: cleanRadioStationTitle(station.name),
            performer: genre.label,
            genre: genre.label,
            duration: 0,
            playable: stream.startsWith("https://"),
            stream_url: stream.startsWith("https://") ? stream : "",
            thumbnail_url: artwork
          };
        }).filter(station => station.playable && station.stream_url);
      } finally {
        clearTimeout(timeout);
      }
    }));
    const unique = new Map();
    curatedRadioStations.forEach(station => {
      unique.set(station.file_unique_id, station);
      if (radioFavoriteIds.has(station.file_unique_id) && !radioFavoriteSnapshots.has(station.file_unique_id)) {
        radioFavoriteSnapshots.set(station.file_unique_id, { ...station });
      }
    });
    // Keep every previously seen station. A directory refresh may omit stations
    // because of temporary checks, ranking limits, or catalog changes.
    loadRadioCatalog().forEach(station => {
      if (!unique.has(station.file_unique_id)) unique.set(station.file_unique_id, station);
    });
    results.forEach(result => {
      if (result.status !== "fulfilled") return;
      result.value.forEach(station => {
        if (!station.file_unique_id) return;
        const previous = unique.get(station.file_unique_id);
        if (!previous) {
          unique.set(station.file_unique_id, station);
        } else if (previous.stream_url === station.stream_url && !curatedRadioStations.some(item => item.file_unique_id === station.file_unique_id)) {
          unique.set(station.file_unique_id, { ...previous, ...station });
        }
        // If an existing ID suddenly points to another stream, preserve the
        // saved station rather than silently replacing its identity.
      });
    });
    radioFavoriteSnapshots.forEach((station, id) => {
      if (radioFavoriteIds.has(id) && !unique.has(id) && station.stream_url?.startsWith("https://")) {
        unique.set(id, { ...station, playable: true });
      }
    });
    const genreOrder = new Map(radioGenres.map((genre, index) => [genre.label, index]));
    radioTracks = Array.from(unique.values()).sort((a, b) => {
      const aOrder = genreOrder.has(a.genre) ? genreOrder.get(a.genre) : radioGenres.length;
      const bOrder = genreOrder.has(b.genre) ? genreOrder.get(b.genre) : radioGenres.length;
      return aOrder - bOrder || String(a.title || "").localeCompare(String(b.title || ""));
    });
    saveRadioCatalog(radioTracks);
    saveRadioFavorites();
    radioLoaded = true;
    radioIndex = radioTracks.length ? Math.min(radioIndex, radioTracks.length - 1) : 0;
    radioErrorSkips = 0;
    if (!radioTracks.length) throw new Error("No working HTTPS radio stations were found");
    if (mode === "radio") {
      syncActiveSource();
      renderQueue();
      render();
    }
    return radioTracks.length;
  }
  async function loadProfileMusic() {
    if (loaded) return;
    loaded = true;
    try {
      const result = await request({ action: "getProfileAudios" });
      telegramTracks = Array.isArray(result.audios) ? result.audios : [];
      musicLinksLoadedAt = Date.now();
      syncActiveSource();
      if (mode === "radio") {
        try {
          await loadRadioStations();
          syncActiveSource();
          if (radioTracks.length) {
            radioIndex = getInitialRadioIndex();
            radioSelectionInitialized = true;
          }
        } catch (radioError) {
          console.warn("[Finder music] Saved radio source unavailable; using Telegram music:", radioError?.message || radioError);
          mode = "telegram";
          saveSourcePreference();
          syncActiveSource();
        }
      }
      if (!telegramTracks.length && mode !== "radio") {
        mode = "radio";
        saveSourcePreference();
      }
      if (mode === "radio" && !radioTracks.length) {
        try {
          await loadRadioStations();
          syncActiveSource();
          if (radioTracks.length && !radioSelectionInitialized) {
            radioIndex = getInitialRadioIndex();
            radioSelectionInitialized = true;
          }
        } catch (radioError) {
          console.warn("[Finder music] Radio fallback unavailable:", radioError?.message || radioError);
          if (!telegramTracks.length) throw radioError;
          mode = "telegram";
          saveSourcePreference();
          syncActiveSource();
        }
      }
      if (!telegramTracks.length && !radioTracks.length) {
        root.hidden = true;
        trigger.hidden = true;
        return;
      }
      trigger.hidden = false;
      root.hidden = true;
      renderQueue();
      trigger.setAttribute("aria-expanded", "false");
      syncActiveSource();
      if (tracks.length) {
        currentIndex = mode === "radio" ? radioIndex : Math.min(telegramIndex, tracks.length - 1);
        if (mode === "telegram") telegramIndex = currentIndex;
        selectTrack(currentIndex, false);
      }
      render();
    } catch (error) {
      loaded = false;
      console.warn("[Finder music] Profile audio unavailable:", error?.message || error);
      root.hidden = true;
      trigger.hidden = true;
    }
  }

  if (activeUserId) loadProfileMusic();
  window.addEventListener("pageshow", () => {
    const nextUserId = Number(tg.initDataUnsafe?.user?.id || 0);
    if (nextUserId && nextUserId !== activeUserId) {
      activeUserId = nextUserId;
      tracks = [];
      telegramTracks = [];
      radioTracks = [];
      radioLoaded = false;
      radioSelectionInitialized = false;
      telegramIndex = 0;
      radioIndex = 0;
      telegramPosition = 0;
      radioPosition = 0;
      loadRadioFavorites();
      mode = "telegram";
      try { mode = localStorage.getItem(sourceStorageKey()) === "radio" ? "radio" : "telegram"; } catch (_) {}
      radioErrorSkips = 0;
      loaded = false;
      audio.pause();
      audio.removeAttribute("src");
      root.hidden = true;
      trigger.hidden = true;
      panelOpen = false;
      document.body.classList.remove("finder-music-panel-open");
      updateTriggerControl();
      loadProfileMusic();
    }
  });
})();