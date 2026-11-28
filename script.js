(() => {
  "use strict";

  const queueIdsByOperator = {
    ДТЕК: Array.from({ length: 18 }, (_, index) => `${index + 1}.1`),
    ЦЕК: Array.from({ length: 12 }, (_, index) => {
      const group = Math.floor(index / 2) + 1;
      const phase = (index % 2) + 1;
      return `${group}.${phase}`;
    }),
  };
  const elements = {
    queueGrid: document.getElementById("queue-grid"),
    queueCount: document.querySelector(".section-note"),
    brandQueueCount: document.querySelector("h1 span"),
    queueLabel: document.getElementById("current-queue-label"),
    powerStatus: document.getElementById("power-status"),
    countdownLabel: document.getElementById("countdown-label"),
    countdown: document.getElementById("countdown"),
    nextSwitch: document.getElementById("next-switch"),
    timeline: document.getElementById("timeline"),
    timelineDate: document.getElementById("timeline-date"),
    emergencyToggle: document.getElementById("emergency-toggle"),
    emergencyBanner: document.getElementById("emergency-banner"),
    normalStatus: document.getElementById("normal-status"),
    timelineCard: document.getElementById("timeline-card"),
    scheduleError: document.getElementById("schedule-error"),
    operatorSelect: document.getElementById("operator-select"),
    operatorBadge: document.getElementById("operator-badge"),
    compareButton: document.getElementById("compare-button"),
    compareDialog: document.getElementById("compare-dialog"),
    closeDialog: document.getElementById("close-dialog"),
    friendQueue: document.getElementById("friend-queue"),
    overlapCaption: document.getElementById("overlap-caption"),
    overlapHours: document.getElementById("overlap-hours"),
    chartsView: document.getElementById("charts-view"),
    mapView: document.getElementById("map-view"),
    chartsTab: document.getElementById("charts-tab"),
    mapTab: document.getElementById("map-tab"),
    mapFeedback: document.getElementById("map-feedback"),
    mapAddressSearch: document.getElementById("map-address-search"),
    mapSearchResults: document.getElementById("map-search-results"),
    mapGeolocate: document.getElementById("map-geolocate"),
    buildingSheet: document.getElementById("building-sheet"),
    buildingAddress: document.getElementById("building-address"),
    buildingQueue: document.getElementById("building-queue"),
    buildingStatusDot: document.getElementById("building-status-dot"),
    buildingStatus: document.getElementById("building-status"),
    buildingCountdown: document.getElementById("building-countdown"),
    buildingTimeline: document.getElementById("building-timeline"),
    mapSheetClose: document.getElementById("map-sheet-close"),
  };

  let schedules = null;
  let map = null;
  let mapBuildings = null;
  let mapSearchIndex = [];
  let selectedMapBuilding = null;
  let geolocationMarker = null;
  let mapFeedbackTimeout = 0;
  let lastMapColorSlot = "";
  let buildingsLoading = false;
  let selectedQueue = readStoredQueue(elements.operatorSelect.value);
  let manualEmergency = false;
  elements.emergencyToggle.checked = false;

  function queueIdsForOperator(operator = elements.operatorSelect.value) {
    return queueIdsByOperator[operator] || queueIdsByOperator.ДТЕК;
  }

  function readStoredQueue(operator) {
    try {
      const queueIds = queueIdsForOperator(operator);
      const savedQueue = window.localStorage.getItem(`svitlo-dnipro-queue:${operator}`)
        || window.localStorage.getItem("svitlo-dnipro-queue");
      return queueIds.includes(savedQueue) ? savedQueue : queueIds[0];
    } catch (error) {
      console.warn("Не вдалося прочитати збережену чергу:", error);
      return "1.1";
    }
  }

  function saveSelectedQueue(queue, operator = elements.operatorSelect.value) {
    try {
      window.localStorage.setItem(`svitlo-dnipro-queue:${operator}`, queue);
      window.localStorage.setItem("svitlo-dnipro-queue", queue);
    } catch (error) {
      console.warn("Не вдалося зберегти вибрану чергу:", error);
    }
  }

  function getCurrentHour() {
    return new Date().getHours();
  }

  function formatTime(date) {
    return new Intl.DateTimeFormat("uk-UA", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  }

  function formatCountdown(totalSeconds) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
  }

  function scheduleFor(queue) {
    return schedules.operators[elements.operatorSelect.value][queue];
  }

  function renderQueueButtons() {
    const queueIds = queueIdsForOperator();
    elements.queueCount.textContent = `${queueIds.length} черг`;
    elements.brandQueueCount.textContent = `// ${queueIds.length} Черг`;
    elements.queueGrid.replaceChildren();
    queueIds.forEach((queue) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "queue-button";
      button.textContent = queue;
      button.setAttribute("aria-pressed", String(queue === selectedQueue));
      button.setAttribute("aria-label", `Черга ${queue}`);
      button.addEventListener("click", () => {
        selectedQueue = queue;
        saveSelectedQueue(queue);
        renderQueueButtons();
        renderSchedule();
      });
      elements.queueGrid.append(button);
    });
  }

  function renderTimeline() {
    const hours = scheduleFor(selectedQueue);
    const currentHour = getCurrentHour();
    elements.timeline.replaceChildren();

    hours.forEach((hasLight, hour) => {
      const cell = document.createElement("div");
      cell.className = `hour-cell${hasLight ? "" : " is-off"}${hour === currentHour ? " is-current" : ""}`;
      cell.setAttribute("aria-label", `${String(hour).padStart(2, "0")}:00 — ${hasLight ? "світло є" : "світла немає"}`);

      const segment = document.createElement("span");
      segment.className = "hour-segment";
      segment.setAttribute("aria-hidden", "true");

      const label = document.createElement("span");
      label.className = "hour-label";
      label.textContent = String(hour).padStart(2, "0");

      cell.append(segment, label);
      elements.timeline.append(cell);
    });
  }

  function findNextTransition(now, hours) {
    const currentHour = now.getHours();
    const currentState = hours[currentHour];
    const nextHour = new Date(now);
    nextHour.setHours(currentHour + 1, 0, 0, 0);

    for (let offset = 1; offset <= 24; offset += 1) {
      const hour = (currentHour + offset) % 24;
      if (hours[hour] !== currentState) {
        const transitionAt = new Date(nextHour);
        transitionAt.setHours(nextHour.getHours() + offset - 1);
        return { transitionAt, nextState: hours[hour] };
      }
    }

    return null;
  }

  function showMapFeedback(message, duration = 4200) {
    window.clearTimeout(mapFeedbackTimeout);
    elements.mapFeedback.textContent = message;
    elements.mapFeedback.hidden = false;
    if (duration > 0) {
      mapFeedbackTimeout = window.setTimeout(() => {
        elements.mapFeedback.hidden = true;
      }, duration);
    }
  }

  function buildingSchedule(feature) {
    if (!schedules || !feature || !feature.properties) return null;
    const { provider, queue } = feature.properties;
    const hours = schedules.operators[provider] && schedules.operators[provider][queue];
    return Array.isArray(hours) && hours.length === 24 ? hours : null;
  }

  function buildingColor(feature, now = new Date()) {
    const hours = buildingSchedule(feature);
    if (!hours) return "#71717a";
    const hour = now.getHours();
    if (hours[hour] === 1 && hours[(hour + 1) % 24] === 0) return "#ffcc00";
    return hours[hour] === 1 ? "#00ff88" : "#ff3355";
  }

  function updateMapBuildingColors(force = false) {
    if (!map || !mapBuildings || !schedules || !map.getSource("building-footprints")) return;
    const now = new Date();
    const colorSlot = `${now.toDateString()}-${now.getHours()}`;
    if (!force && colorSlot === lastMapColorSlot) return;
    lastMapColorSlot = colorSlot;
    const data = {
      ...mapBuildings,
      features: mapBuildings.features.map((feature) => ({
        ...feature,
        properties: {
          ...feature.properties,
          mapColor: buildingColor(feature, now),
        },
      })),
    };
    map.getSource("building-footprints").setData(data);
  }

  async function loadMapBuildings() {
    if (mapBuildings || buildingsLoading) return;
    buildingsLoading = true;
    try {
      const response = await fetch("./buildings.geojson", { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data.type !== "FeatureCollection" || !Array.isArray(data.features)) {
        throw new Error("Невірний формат buildings.geojson");
      }
      mapBuildings = data;
      mapSearchIndex = data.features.filter((feature) =>
        feature.properties && typeof feature.properties.address === "string"
      );
      if (map && map.getSource("building-footprints")) {
        map.getSource("building-footprints").setData(
          schedules
            ? {
              ...mapBuildings,
              features: mapBuildings.features.map((feature) => ({
                ...feature,
                properties: {
                  ...feature.properties,
                  mapColor: buildingColor(feature),
                },
              })),
            }
            : mapBuildings
        );
        lastMapColorSlot = "";
        updateMapBuildingColors(true);
      }
      showMapFeedback(`Завантажено будинків: ${mapSearchIndex.length}`);
    } catch (error) {
      console.error("Не вдалося завантажити buildings.geojson:", error);
      showMapFeedback("Не вдалося завантажити buildings.geojson. Перевірте файл і оновіть сторінку.", 0);
    } finally {
      buildingsLoading = false;
    }
  }

  function initializeMap() {
    if (map) {
      map.resize();
      return;
    }
    if (!window.maplibregl) {
      showMapFeedback("Не вдалося завантажити MapLibre GL JS. Перевірте з'єднання.");
      return;
    }

    try {
      map = new window.maplibregl.Map({
        container: "map-canvas",
        style: "https://tiles.openfreemap.org/styles/dark",
        center: [35.075, 48.515],
        zoom: 15.5,
        pitch: 50,
        attributionControl: false,
      });
      map.addControl(new window.maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
      map.addControl(new window.maplibregl.AttributionControl({ compact: true }), "bottom-right");
      map.on("load", () => {
        map.addSource("building-footprints", {
          type: "geojson",
          data: mapBuildings || { type: "FeatureCollection", features: [] },
        });
        map.addLayer({
          id: "building-extrusions",
          type: "fill-extrusion",
          source: "building-footprints",
          paint: {
            "fill-extrusion-color": ["coalesce", ["get", "mapColor"], "#71717a"],
            "fill-extrusion-height": 18,
            "fill-extrusion-base": 0,
            "fill-extrusion-opacity": 0.88,
            "fill-extrusion-vertical-gradient": false,
          },
        });
        map.on("click", "building-extrusions", (event) => {
          const feature = event.features && event.features[0];
          if (feature) selectMapBuilding(feature);
        });
        map.on("mouseenter", "building-extrusions", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "building-extrusions", () => {
          map.getCanvas().style.cursor = "";
        });
        if (schedules) updateMapBuildingColors(true);
        map.resize();
      });
      map.on("error", (event) => {
        console.error("Помилка завантаження мапи:", event.error);
      });
      loadMapBuildings();
    } catch (error) {
      console.error("Не вдалося ініціалізувати мапу:", error);
      map = null;
      showMapFeedback("Не вдалося відкрити мапу. Перевірте з'єднання та спробуйте ще раз.");
    }
  }

  function centerOfBuilding(feature) {
    const ring = feature.geometry && feature.geometry.type === "Polygon"
      ? feature.geometry.coordinates[0]
      : [];
    if (!ring || ring.length === 0) return [35.075, 48.515];
    const points = ring.slice(0, -1);
    const total = points.reduce((center, point) => [center[0] + point[0], center[1] + point[1]], [0, 0]);
    return [total[0] / points.length, total[1] / points.length];
  }

  function renderBuildingTimeline(hours) {
    const currentHour = new Date().getHours();
    elements.buildingTimeline.replaceChildren();
    for (let hour = 0; hour < 24; hour += 1) {
      const cell = document.createElement("span");
      const hasLight = hours && hours[hour] === 1;
      cell.className = `sheet-hour${hours ? (hasLight ? " is-powered" : "") : " is-unknown"}${hour === currentHour ? " is-current" : ""}`;
      cell.title = `${String(hour).padStart(2, "0")}:00 — ${hours ? (hasLight ? "світло є" : "світла немає") : "графік недоступний"}`;
      cell.setAttribute("aria-label", cell.title);
      elements.buildingTimeline.append(cell);
    }
  }

  function renderBuildingSheet() {
    if (!selectedMapBuilding) return;
    const feature = selectedMapBuilding;
    const properties = feature.properties || {};
    const hours = buildingSchedule(feature);
    const now = new Date();
    const currentHour = now.getHours();
    const hasLight = hours && hours[currentHour] === 1;
    const turnsOffNext = Boolean(hours && hasLight && hours[(currentHour + 1) % 24] === 0);
    const statusClass = !hours ? "" : (turnsOffNext ? "is-soon" : (hasLight ? "is-powered" : "is-outage"));

    elements.buildingAddress.textContent = properties.address || "Адреса невідома";
    elements.buildingQueue.textContent = `${properties.provider || "Оператор невідомий"} • Черга ${properties.queue || "—"}`;
    elements.buildingStatusDot.className = `building-status-dot${statusClass ? ` ${statusClass}` : ""}`;

    if (!hours) {
      elements.buildingStatus.textContent = "Немає даних графіка";
      elements.buildingCountdown.textContent = "--:--:--";
      elements.buildingCountdown.title = "Для цієї черги немає даних у schedule.json";
    } else {
      elements.buildingStatus.textContent = turnsOffNext
        ? "Є світло · скоро відключення"
        : (hasLight ? "Є світло" : "Світла немає");
      const transition = findNextTransition(now, hours);
      if (transition) {
        const secondsLeft = Math.max(0, Math.floor((transition.transitionAt.getTime() - now.getTime()) / 1000));
        elements.buildingCountdown.textContent = formatCountdown(secondsLeft);
        elements.buildingCountdown.title = `${transition.nextState ? "До увімкнення" : "До відключення"} о ${formatTime(transition.transitionAt)}`;
      } else {
        elements.buildingCountdown.textContent = "--:--:--";
        elements.buildingCountdown.title = "Запланованих перемикань немає";
      }
    }
    renderBuildingTimeline(hours);
  }

  function selectMapBuilding(feature, shouldFlyTo = false) {
    selectedMapBuilding = feature;
    elements.mapAddressSearch.value = feature.properties && feature.properties.address
      ? feature.properties.address
      : "";
    elements.mapSearchResults.hidden = true;
    elements.mapAddressSearch.setAttribute("aria-expanded", "false");
    elements.buildingSheet.hidden = false;
    renderBuildingSheet();
    if (shouldFlyTo) {
      map.flyTo({ center: centerOfBuilding(feature), zoom: 18, pitch: 55, duration: 900 });
    }
  }

  function renderMapSearchResults() {
    const query = elements.mapAddressSearch.value.trim().toLocaleLowerCase("uk-UA");
    elements.mapSearchResults.replaceChildren();
    if (query.length < 2 || mapSearchIndex.length === 0) {
      elements.mapSearchResults.hidden = true;
      elements.mapAddressSearch.setAttribute("aria-expanded", "false");
      return;
    }

    const matches = mapSearchIndex.filter((feature) =>
      feature.properties.address.toLocaleLowerCase("uk-UA").includes(query)
    ).slice(0, 7);
    if (matches.length === 0) {
      const empty = document.createElement("div");
      empty.className = "map-search-option";
      empty.textContent = "Адресу не знайдено";
      elements.mapSearchResults.append(empty);
    } else {
      matches.forEach((feature) => {
        const option = document.createElement("button");
        option.type = "button";
        option.className = "map-search-option";
        option.setAttribute("role", "option");
        option.textContent = feature.properties.address;
        option.addEventListener("click", () => selectMapBuilding(feature, true));
        elements.mapSearchResults.append(option);
      });
    }
    elements.mapSearchResults.hidden = false;
    elements.mapAddressSearch.setAttribute("aria-expanded", "true");
  }

  function showSelectedSearchResult() {
    const firstResult = elements.mapSearchResults.querySelector('[role="option"]');
    if (firstResult) firstResult.click();
  }

  function switchTab(tab) {
    const showMap = tab === "map";
    elements.chartsView.hidden = showMap;
    elements.mapView.hidden = !showMap;
    elements.chartsTab.setAttribute("aria-selected", String(!showMap));
    elements.mapTab.setAttribute("aria-selected", String(showMap));
    document.body.classList.toggle("map-active", showMap);
    if (showMap) {
      initializeMap();
      window.setTimeout(() => {
        if (map) map.resize();
      }, 80);
    }
  }

  function locateUser() {
    if (!map || !window.maplibregl) {
      showMapFeedback("Мапа ще не готова для геолокації.");
      return;
    }
    if (!navigator.geolocation) {
      showMapFeedback("Геолокація не підтримується цим браузером.");
      return;
    }
    elements.mapGeolocate.disabled = true;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const center = [position.coords.longitude, position.coords.latitude];
        if (geolocationMarker) geolocationMarker.remove();
        geolocationMarker = new window.maplibregl.Marker({ color: "#a855f7" })
          .setLngLat(center)
          .addTo(map);
        map.flyTo({ center, zoom: 16.5, pitch: 50, essential: true });
        elements.mapGeolocate.disabled = false;
      },
      (error) => {
        console.warn("Не вдалося визначити місцезнаходження:", error.message);
        showMapFeedback("Не вдалося отримати геолокацію. Перевірте дозвіл браузера.");
        elements.mapGeolocate.disabled = false;
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  }

  function renderStatus() {
    const now = new Date();
    const hours = scheduleFor(selectedQueue);
    const hasLight = hours[getCurrentHour()] === 1;
    const transition = findNextTransition(now, hours);

    elements.queueLabel.textContent = selectedQueue;
    elements.powerStatus.textContent = hasLight ? "СВІТЛО Є" : "СВІТЛА НЕМАЄ";
    elements.powerStatus.classList.toggle("is-off", !hasLight);

    if (!transition) {
      elements.countdown.textContent = "--:--:--";
      elements.nextSwitch.textContent = "Для цієї черги немає запланованих перемикань";
      return;
    }

    const secondsLeft = Math.max(0, Math.floor((transition.transitionAt.getTime() - now.getTime()) / 1000));
    elements.countdown.textContent = formatCountdown(secondsLeft);
    elements.countdownLabel.textContent = "До наступного перемикання";
    elements.nextSwitch.textContent = `${transition.nextState ? "До увімкнення" : "До відключення"} за графіком о ${formatTime(transition.transitionAt)}`;
  }

  function renderDate() {
    elements.timelineDate.textContent = new Intl.DateTimeFormat("uk-UA", {
      weekday: "short",
      day: "numeric",
      month: "long",
    }).format(new Date());
  }

  function updateEmergencyMode() {
    const isEmergency = manualEmergency;
    const scheduleUnavailable = !schedules;
    elements.emergencyToggle.checked = isEmergency;
    elements.emergencyToggle.disabled = false;
    elements.emergencyBanner.hidden = !isEmergency;
    elements.normalStatus.hidden = isEmergency || scheduleUnavailable;
    elements.timelineCard.hidden = isEmergency || scheduleUnavailable;
    elements.compareButton.disabled = scheduleUnavailable;
    elements.compareButton.title = "";
    elements.compareButton.classList.toggle("is-disabled", elements.compareButton.disabled);
  }

  function populateFriendQueues() {
    const queueIds = queueIdsForOperator();
    elements.friendQueue.replaceChildren();
    queueIds.filter((queue) => queue !== selectedQueue).forEach((queue) => {
      const option = document.createElement("option");
      option.value = queue;
      option.textContent = `Черга ${queue}`;
      elements.friendQueue.append(option);
    });
  }

  function getOverlapRanges(first, second) {
    const hours = first.map((hasLight, index) => hasLight === 1 && second[index] === 1);
    const ranges = [];
    let start = null;

    hours.forEach((isOn, hour) => {
      if (isOn && start === null) start = hour;
      if (start !== null && (!isOn || hour === 23)) {
        const end = isOn && hour === 23 ? 24 : hour;
        ranges.push(`${String(start).padStart(2, "0")}:00–${String(end).padStart(2, "0")}:00`);
        start = null;
      }
    });

    return ranges;
  }

  function renderOverlap() {
    const friend = elements.friendQueue.value;
    const ranges = getOverlapRanges(scheduleFor(selectedQueue), scheduleFor(friend));
    elements.overlapCaption.textContent = `Черги ${selectedQueue} та ${friend} мають світло одночасно:`;
    elements.overlapHours.textContent = ranges.length > 0 ? ranges.join(", ") : "Немає спільних годин зі світлом";
  }

  function renderSchedule() {
    if (!schedules) return;
    const queueIds = queueIdsForOperator();
    if (!queueIds.includes(selectedQueue)) {
      selectedQueue = readStoredQueue(elements.operatorSelect.value);
    }
    renderQueueButtons();
    renderStatus();
    renderTimeline();
    populateFriendQueues();
    renderOverlap();
  }

  function validateSchedule(data) {
    if (
      !data ||
      typeof data.isEmergency !== "boolean" ||
      !data.operators ||
      typeof data.operators !== "object"
    ) return false;
    return Object.entries(queueIdsByOperator).every(([operator, queueIds]) => {
      const schedulesForOperator = data.operators[operator];
      return schedulesForOperator &&
        Object.keys(schedulesForOperator).length === queueIds.length &&
        queueIds.every((queue) =>
          Array.isArray(schedulesForOperator[queue]) &&
          schedulesForOperator[queue].length === 24 &&
          schedulesForOperator[queue].every((value) => value === 0 || value === 1)
        );
    });
  }

  async function loadSchedule() {
    try {
      const response = await fetch("./schedule.json", { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!validateSchedule(data)) throw new Error("Невірний формат schedule.json");
      schedules = data;
      elements.scheduleError.hidden = true;
      updateEmergencyMode();
      elements.powerStatus.classList.remove("is-loading");
      renderSchedule();
      updateMapBuildingColors(true);
    } catch (error) {
      console.error("Не вдалося завантажити графік:", error);
      elements.scheduleError.hidden = false;
      updateEmergencyMode();
      elements.powerStatus.textContent = "ГРАФІК НЕДОСТУПНИЙ";
      elements.powerStatus.classList.add("is-loading");
      elements.countdownLabel.hidden = true;
      elements.countdown.hidden = true;
      elements.nextSwitch.hidden = true;
      updateMapBuildingColors(true);
    }
  }

  elements.chartsTab.addEventListener("click", () => switchTab("charts"));
  elements.mapTab.addEventListener("click", () => switchTab("map"));
  elements.mapAddressSearch.addEventListener("input", renderMapSearchResults);
  elements.mapAddressSearch.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      showSelectedSearchResult();
    } else if (event.key === "Escape") {
      elements.mapSearchResults.hidden = true;
      elements.mapAddressSearch.setAttribute("aria-expanded", "false");
    }
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".map-search-shell")) {
      elements.mapSearchResults.hidden = true;
      elements.mapAddressSearch.setAttribute("aria-expanded", "false");
    }
  });
  elements.mapGeolocate.addEventListener("click", locateUser);
  elements.mapSheetClose.addEventListener("click", () => {
    selectedMapBuilding = null;
    elements.buildingSheet.hidden = true;
  });

  elements.operatorSelect.addEventListener("change", () => {
    elements.operatorBadge.textContent = elements.operatorSelect.value;
    selectedQueue = readStoredQueue(elements.operatorSelect.value);
    renderQueueButtons();
    renderSchedule();
  });
  elements.emergencyToggle.addEventListener("change", () => {
    manualEmergency = elements.emergencyToggle.checked;
    updateEmergencyMode();
  });
  elements.compareButton.addEventListener("click", () => {
    if (elements.compareButton.disabled) return;
    populateFriendQueues();
    renderOverlap();
    elements.compareDialog.showModal();
  });
  elements.closeDialog.addEventListener("click", () => elements.compareDialog.close());
  elements.compareDialog.addEventListener("click", (event) => {
    if (event.target === elements.compareDialog) elements.compareDialog.close();
  });
  elements.friendQueue.addEventListener("change", renderOverlap);

  if (window.Telegram && window.Telegram.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
  }

  renderQueueButtons();
  renderDate();
  updateEmergencyMode();
  loadSchedule();
  window.setInterval(() => {
    renderDate();
    if (schedules) {
      renderStatus();
      renderTimeline();
    }
    updateMapBuildingColors();
    renderBuildingSheet();
  }, 1000);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js").catch((error) => {
        console.error("Не вдалося зареєструвати service worker:", error);
      });
    });
  }
})();
