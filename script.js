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
    brandHome: document.getElementById("brand-home"),
    refreshSchedule: document.getElementById("refresh-schedule"),
    detailsButton: document.getElementById("details-button"),
    detailsDialog: document.getElementById("details-dialog"),
    closeDetails: document.getElementById("close-details"),
    detailsQueue: document.getElementById("details-queue"),
    detailsDate: document.getElementById("details-date"),
    detailsIntervals: document.getElementById("details-intervals"),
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
    settingsView: document.getElementById("settings-view"),
    chartsTab: document.getElementById("charts-tab"),
    mapTab: document.getElementById("map-tab"),
    settingsTab: document.getElementById("settings-tab"),
    themeOptions: document.getElementById("theme-options"),
    notificationsToggle: document.getElementById("notifications-toggle"),
    notificationPermission: document.getElementById("notification-permission"),
    onCustomWrap: document.getElementById("on-custom-wrap"),
    offCustomWrap: document.getElementById("off-custom-wrap"),
    onCustomMinutes: document.getElementById("on-custom-minutes"),
    offCustomMinutes: document.getElementById("off-custom-minutes"),
    vibrationToggle: document.getElementById("vibration-toggle"),
    notificationVolume: document.getElementById("notification-volume"),
    volumeValue: document.getElementById("volume-value"),
    testSignal: document.getElementById("test-signal"),
    supportLink: document.getElementById("support-link"),
    copyDonationCard: document.getElementById("copy-donation-card"),
    donationCardLabel: document.getElementById("donation-card-label"),
    appToast: document.getElementById("app-toast"),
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
  const minuteScheduleCache = new WeakMap();
  const transitionScheduleCache = new WeakMap();
  const defaultAlertSettings = {
    enabled: false,
    onChoice: "10",
    offChoice: "10",
    onCustomMinutes: 15,
    offCustomMinutes: 15,
    vibration: true,
    volume: 60,
  };
  let alertSettings = readAlertSettings();
  let selectedTheme = readStoredTheme();
  let audioContext = null;
  let lastNotificationKey = readLastNotificationKey();
  let map = null;
  let mapBuildings = null;
  let mapSearchIndex = [];
  let selectedMapBuilding = null;
  let geolocationMarker = null;
  let mapFeedbackTimeout = 0;
  let toastTimeout = 0;
  let donationCopyResetTimeout = 0;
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

  function readStoredTheme() {
    try {
      const theme = window.localStorage.getItem("svitlo-dnipro-theme");
      return ["default", "oled", "light"].includes(theme) ? theme : "default";
    } catch (error) {
      console.warn("Не вдалося прочитати тему:", error);
      return "default";
    }
  }

  function readAlertSettings() {
    try {
      const stored = JSON.parse(window.localStorage.getItem("svitlo-dnipro-alert-settings") || "{}");
      const isChoice = (value) => ["60", "30", "10", "custom"].includes(value);
      const validMinutes = (value) => Number.isInteger(value) && value >= 1 && value <= 1440;
      return {
        enabled: stored.enabled === true,
        onChoice: isChoice(stored.onChoice) ? stored.onChoice : defaultAlertSettings.onChoice,
        offChoice: isChoice(stored.offChoice) ? stored.offChoice : defaultAlertSettings.offChoice,
        onCustomMinutes: validMinutes(stored.onCustomMinutes) ? stored.onCustomMinutes : defaultAlertSettings.onCustomMinutes,
        offCustomMinutes: validMinutes(stored.offCustomMinutes) ? stored.offCustomMinutes : defaultAlertSettings.offCustomMinutes,
        vibration: stored.vibration !== false,
        volume: Number.isInteger(stored.volume) && stored.volume >= 0 && stored.volume <= 100
          ? stored.volume
          : defaultAlertSettings.volume,
      };
    } catch (error) {
      console.warn("Не вдалося прочитати налаштування оповіщень:", error);
      return { ...defaultAlertSettings };
    }
  }

  function persistAlertSettings() {
    try {
      window.localStorage.setItem("svitlo-dnipro-alert-settings", JSON.stringify(alertSettings));
    } catch (error) {
      console.warn("Не вдалося зберегти налаштування оповіщень:", error);
    }
  }

  function readLastNotificationKey() {
    try {
      return window.localStorage.getItem("svitlo-dnipro-last-notification") || "";
    } catch (error) {
      console.warn("Не вдалося прочитати стан оповіщень:", error);
      return "";
    }
  }

  function persistLastNotificationKey(key) {
    lastNotificationKey = key;
    try {
      window.localStorage.setItem("svitlo-dnipro-last-notification", key);
    } catch (error) {
      console.warn("Не вдалося зберегти стан оповіщень:", error);
    }
  }

  function applyTheme(theme) {
    selectedTheme = theme;
    document.documentElement.dataset.theme = theme;
    const themeColor = theme === "light" ? "#f4f4f5" : (theme === "oled" ? "#000000" : "#0a0d14");
    document.querySelector('meta[name="theme-color"]').content = themeColor;
    elements.themeOptions.querySelectorAll("[data-theme-value]").forEach((button) => {
      button.setAttribute("aria-checked", String(button.dataset.themeValue === theme));
    });
    try {
      window.localStorage.setItem("svitlo-dnipro-theme", theme);
    } catch (error) {
      console.warn("Не вдалося зберегти тему:", error);
    }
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

  function scheduleHours(schedule) {
    return Array.isArray(schedule) ? schedule : schedule && schedule.hours;
  }

  function stateValue(value) {
    if (value === 0 || value === 1) return value;
    if (typeof value === "string") {
      const normalized = value.trim().toLowerCase();
      if (["1", "on", "yes", "світло є", "увімкнено"].includes(normalized)) return 1;
      if (["0", "off", "no", "відключення", "світла немає"].includes(normalized)) return 0;
    }
    if (value && typeof value === "object") {
      return stateValue(value.state ?? value.status ?? value.value);
    }
    return null;
  }

  function parseClockMinutes(value, allowEnd = false) {
    if (typeof value !== "string") return null;
    const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (minute > 59 || hour > 24 || (hour === 24 && (!allowEnd || minute !== 0))) return null;
    return hour * 60 + minute;
  }

  function normalizedIntervals(schedule, hours) {
    const intervals = [];
    const append = (interval, hour = null) => {
      if (!interval || typeof interval !== "object") return false;
      const state = stateValue(interval.state ?? interval.status ?? interval.value);
      let start = parseClockMinutes(interval.start);
      let end = parseClockMinutes(interval.end, true);
      if (hour !== null && Number.isInteger(interval.startMinute) && Number.isInteger(interval.endMinute)) {
        start = hour * 60 + interval.startMinute;
        end = hour * 60 + interval.endMinute;
      }
      if (state === null || start === null || end === null || start < 0 || end < 0 || start >= 1440 || end > 1440 || start === end) return false;
      intervals.push({ start, end, state });
      return true;
    };

    const scheduleIntervals = !Array.isArray(schedule) && schedule
      ? (schedule.intervals || schedule.segments)
      : null;
    if (scheduleIntervals !== null && scheduleIntervals !== undefined) {
      if (!Array.isArray(scheduleIntervals) || !scheduleIntervals.every((interval) => append(interval))) return null;
    }
    for (let hour = 0; hour < hours.length; hour += 1) {
      const entry = hours[hour];
      const entryIntervals = entry && typeof entry === "object"
        ? (entry.intervals || entry.segments)
        : null;
      if (entryIntervals !== null && entryIntervals !== undefined) {
        if (!Array.isArray(entryIntervals) || !entryIntervals.every((interval) => append(interval, hour))) return null;
      }
    }
    return intervals;
  }

  function minuteStatesFor(schedule) {
    if (minuteScheduleCache.has(schedule)) return minuteScheduleCache.get(schedule);
    const hours = scheduleHours(schedule);
    if (!Array.isArray(hours) || hours.length !== 24) return null;
    const baseStates = hours.map(stateValue);
    if (baseStates.some((state) => state === null)) return null;
    const intervals = normalizedIntervals(schedule, hours);
    if (!intervals) return null;

    const states = Array.from({ length: 1440 }, (_, minute) => baseStates[Math.floor(minute / 60)]);
    intervals.forEach(({ start, end, state }) => {
      for (let minute = 0; minute < 1440; minute += 1) {
        const isInside = start < end
          ? minute >= start && minute < end
          : minute >= start || minute < end;
        if (isInside) states[minute] = state;
      }
    });
    minuteScheduleCache.set(schedule, states);
    return states;
  }

  function minuteOfDay(date) {
    return date.getHours() * 60 + date.getMinutes();
  }

  function formatClockMinute(minute) {
    if (minute === 1440) return "24:00";
    return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
  }

  function formatDuration(minutes) {
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return [hours ? `${hours} год.` : "", remainder ? `${remainder} хв.` : ""]
      .filter(Boolean)
      .join(" ") || "0 хв.";
  }

  function selectedAlertMinutes(type) {
    const choice = type === "on" ? alertSettings.onChoice : alertSettings.offChoice;
    if (choice === "custom") {
      return type === "on" ? alertSettings.onCustomMinutes : alertSettings.offCustomMinutes;
    }
    return Number(choice);
  }

  function updateAlertSettingsUI() {
    elements.notificationsToggle.checked = alertSettings.enabled;
    elements.vibrationToggle.checked = alertSettings.vibration;
    elements.notificationVolume.value = String(alertSettings.volume);
    elements.volumeValue.value = `${alertSettings.volume}%`;
    elements.volumeValue.textContent = `${alertSettings.volume}%`;
    elements.onCustomMinutes.value = String(alertSettings.onCustomMinutes);
    elements.offCustomMinutes.value = String(alertSettings.offCustomMinutes);
    elements.onCustomWrap.hidden = alertSettings.onChoice !== "custom";
    elements.offCustomWrap.hidden = alertSettings.offChoice !== "custom";

    document.querySelectorAll(".alert-choice").forEach((button) => {
      const selected = button.dataset.alertMinutes === (
        button.dataset.alertType === "on" ? alertSettings.onChoice : alertSettings.offChoice
      );
      button.setAttribute("aria-pressed", String(selected));
    });

    if (!("Notification" in window)) {
      elements.notificationPermission.textContent = "Цей браузер не підтримує системні сповіщення.";
    } else if (window.Notification.permission === "granted") {
      elements.notificationPermission.textContent = "Дозвіл на системні сповіщення надано.";
    } else if (window.Notification.permission === "denied") {
      elements.notificationPermission.textContent = "Сповіщення заблоковані в налаштуваннях браузера.";
    } else {
      elements.notificationPermission.textContent = "Під час увімкнення браузер попросить дозвіл на сповіщення.";
    }
  }

  function selectAlertChoice(type, choice) {
    if (type === "on") alertSettings.onChoice = choice;
    else alertSettings.offChoice = choice;
    persistAlertSettings();
    updateAlertSettingsUI();
  }

  async function initializeAudioContext() {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) return false;
    if (!audioContext) audioContext = new AudioContextConstructor();
    if (audioContext.state === "suspended") await audioContext.resume();
    return true;
  }

  function playNotificationSound() {
    if (!audioContext || alertSettings.volume === 0) return;
    const startAt = audioContext.currentTime;
    const amplitude = alertSettings.volume / 100 * 0.14;
    [660, 880].forEach((frequency, index) => {
      const start = startAt + index * 0.2;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(amplitude, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.17);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.18);
    });
  }

  function playVibration() {
    if (!alertSettings.vibration) return;
    navigator.vibrate?.([140, 70, 180]);
    window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.("warning");
  }

  function checkScheduledNotifications() {
    if (!alertSettings.enabled || !schedules || !("Notification" in window) ||
      window.Notification.permission !== "granted") return;

    const now = new Date();
    const transition = findNextTransition(now, scheduleFor(selectedQueue));
    if (!transition) return;
    const minutesLeft = Math.ceil((transition.transitionAt.getTime() - now.getTime()) / 60000);
    const type = transition.nextState === 1 ? "on" : "off";
    const reminderMinutes = selectedAlertMinutes(type);
    if (minutesLeft !== reminderMinutes) return;

    const notificationKey = [
      elements.operatorSelect.value,
      selectedQueue,
      transition.transitionAt.getTime(),
      type,
      reminderMinutes,
    ].join(":");
    if (notificationKey === lastNotificationKey) return;

    persistLastNotificationKey(notificationKey);
    const switchName = type === "on" ? "увімкнеться" : "вимкнеться";
    try {
      new window.Notification("Наближається перемикання світла", {
        body: `Черга ${selectedQueue}: світло ${switchName} через ${minutesLeft} хв. (о ${formatTime(transition.transitionAt)})`,
        tag: notificationKey,
      });
    } catch (error) {
      console.error("Не вдалося показати сповіщення:", error);
    }

    if (alertSettings.volume > 0) {
      initializeAudioContext()
        .then((ready) => {
          if (ready) playNotificationSound();
        })
        .catch((error) => console.error("Не вдалося відтворити сигнал сповіщення:", error));
    }
    playVibration();
  }

  async function testSignal() {
    try {
      const audioReady = await initializeAudioContext();
      if (audioReady) playNotificationSound();
      else elements.notificationPermission.textContent = "Web Audio API не підтримується в цьому браузері.";
      playVibration();
    } catch (error) {
      console.error("Не вдалося відтворити тестовий сигнал:", error);
      elements.notificationPermission.textContent = "Не вдалося відтворити звук. Перевірте налаштування браузера.";
    }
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
    const states = minuteStatesFor(scheduleFor(selectedQueue));
    if (!states) return;
    const now = new Date();
    const currentHour = now.getHours();
    elements.timeline.replaceChildren();

    for (let hour = 0; hour < 24; hour += 1) {
      const hasLight = states[hour * 60 + (hour === currentHour ? now.getMinutes() : 0)] === 1;
      const isMixed = states.slice(hour * 60, (hour + 1) * 60).some((state) => state !== states[hour * 60]);
      const cell = document.createElement("div");
      cell.className = `hour-cell${hasLight ? "" : " is-off"}${hour === currentHour ? " is-current" : ""}`;
      const hourStart = hour * 60;
      const currentIntervals = [];
      let segmentStart = 0;
      let segmentState = states[hourStart];
      for (let minute = 1; minute <= 60; minute += 1) {
        const nextState = minute < 60 ? states[hourStart + minute] : null;
        if (nextState !== segmentState) {
          currentIntervals.push(`${segmentState ? "rgba(34, 197, 94, 0.72)" : "rgba(239, 68, 68, 0.72)"} ${segmentStart / 60 * 100}% ${minute / 60 * 100}%`);
          segmentStart = minute;
          segmentState = nextState;
        }
      }
      cell.setAttribute("aria-label", `${String(hour).padStart(2, "0")}:00–${String(hour + 1).padStart(2, "0")}:00 — ${isMixed ? "перемінний графік" : (hasLight ? "світло є" : "світла немає")}`);

      const segment = document.createElement("span");
      segment.className = "hour-segment";
      segment.style.background = `linear-gradient(to right, ${currentIntervals.join(", ")})`;
      segment.setAttribute("aria-hidden", "true");

      const label = document.createElement("span");
      label.className = "hour-label";
      label.textContent = String(hour).padStart(2, "0");

      cell.append(segment, label);
      elements.timeline.append(cell);
    }

    const marker = document.createElement("span");
    marker.className = "timeline-now-marker";
    marker.style.setProperty("--now-position", `${(minuteOfDay(now) + now.getSeconds() / 60) / 1440 * 100}%`);
    marker.setAttribute("aria-hidden", "true");
    elements.timeline.append(marker);
  }

  function findNextTransition(now, schedule) {
    const states = minuteStatesFor(schedule);
    if (!states) return null;
    let transitions = transitionScheduleCache.get(schedule);
    if (!transitions) {
      transitions = [];
      states.forEach((state, minute) => {
        const previousMinute = (minute + states.length - 1) % states.length;
        if (state !== states[previousMinute]) transitions.push({ minute, nextState: state });
      });
      transitionScheduleCache.set(schedule, transitions);
    }
    if (transitions.length === 0) return null;

    const currentMinute = minuteOfDay(now);
    const transition = transitions.find((item) => item.minute > currentMinute) || transitions[0];
    let minutesUntilTransition = transition.minute - currentMinute;
    if (minutesUntilTransition <= 0) minutesUntilTransition += states.length;
    const transitionAt = new Date(now);
    transitionAt.setSeconds(0, 0);
    transitionAt.setMinutes(transitionAt.getMinutes() + minutesUntilTransition);
    return { transitionAt, nextState: transition.nextState };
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

  function showToast(message, duration = 2600) {
    window.clearTimeout(toastTimeout);
    elements.appToast.textContent = message;
    elements.appToast.hidden = false;
    toastTimeout = window.setTimeout(() => {
      elements.appToast.hidden = true;
    }, duration);
  }

  function copyTextWithTextarea(text) {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    let copied = false;
    try {
      textarea.select();
      textarea.setSelectionRange(0, textarea.value.length);
      copied = document.execCommand("copy");
    } finally {
      document.body.removeChild(textarea);
    }
    if (!copied) throw new Error("Браузер не зміг скопіювати номер картки.");
  }

  async function copyDonationCardNumber() {
    const cardNumber = "4874070023799156";
    let copied = false;

    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(cardNumber);
        copied = true;
      } catch (error) {
        console.warn("Clipboard API не скопіював номер картки, використовується запасний спосіб:", error);
      }
    }

    try {
      if (!copied) copyTextWithTextarea(cardNumber);
      try {
        window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.("success");
      } catch (error) {
        console.warn("Не вдалося відтворити тактильний відгук:", error);
      }
      window.clearTimeout(donationCopyResetTimeout);
      elements.donationCardLabel.textContent = "Скопійовано ✓";
      elements.copyDonationCard.classList.add("is-copied");
      elements.copyDonationCard.setAttribute("aria-label", "Номер картки скопійовано");
      donationCopyResetTimeout = window.setTimeout(() => {
        elements.donationCardLabel.textContent = "4874 0700 2379 9156";
        elements.copyDonationCard.classList.remove("is-copied");
        elements.copyDonationCard.setAttribute("aria-label", "Скопіювати номер картки Монобанк");
      }, 2000);
      showToast("Номер картки Монобанк скопійовано!");
    } catch (error) {
      console.error("Не вдалося скопіювати номер картки:", error);
      showToast("Не вдалося скопіювати номер картки. Спробуйте ще раз.", 3500);
    }
  }

  function buildingSchedule(feature) {
    if (!schedules || !feature || !feature.properties) return null;
    const { provider, queue } = feature.properties;
    const schedule = schedules.operators[provider] && schedules.operators[provider][queue];
    return minuteStatesFor(schedule) ? schedule : null;
  }

  function buildingColor(feature, now = new Date()) {
    const schedule = buildingSchedule(feature);
    if (!schedule) return "#71717a";
    const currentState = minuteStatesFor(schedule)[minuteOfDay(now)];
    const transition = findNextTransition(now, schedule);
    if (currentState === 1 && transition && transition.nextState === 0) return "#ffcc00";
    return currentState === 1 ? "#00ff88" : "#ff3355";
  }

  function updateMapBuildingColors(force = false) {
    if (!map || !mapBuildings || !schedules || !map.getSource("building-footprints")) return;
    const now = new Date();
    const colorSlot = `${now.toDateString()}-${now.getHours()}-${now.getMinutes()}`;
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
    const states = hours ? minuteStatesFor(hours) : null;
    const now = new Date();
    const currentMinute = minuteOfDay(now);
    elements.buildingTimeline.replaceChildren();
    for (let hour = 0; hour < 24; hour += 1) {
      const cell = document.createElement("span");
      const state = states && states[hour * 60 + (hour === now.getHours() ? now.getMinutes() : 0)];
      const hasLight = state === 1;
      cell.className = `sheet-hour${states ? (hasLight ? " is-powered" : "") : " is-unknown"}${hour === now.getHours() ? " is-current" : ""}`;
      if (states) {
        const colors = [];
        let runStart = 0;
        let runState = states[hour * 60];
        for (let minute = 1; minute <= 60; minute += 1) {
          const nextState = minute < 60 ? states[hour * 60 + minute] : null;
          if (nextState !== runState) {
            colors.push(`${runState ? "rgba(0, 255, 136, 0.76)" : "rgba(255, 51, 85, 0.78)"} ${runStart / 60 * 100}% ${minute / 60 * 100}%`);
            runStart = minute;
            runState = nextState;
          }
        }
        cell.style.background = `linear-gradient(to right, ${colors.join(", ")})`;
      }
      cell.title = `${String(hour).padStart(2, "0")}:00 — ${states ? (hasLight ? "світло є" : "світла немає") : "графік недоступний"}`;
      cell.setAttribute("aria-label", cell.title);
      elements.buildingTimeline.append(cell);
    }
    if (states) {
      const marker = document.createElement("span");
      marker.className = "sheet-now-marker";
      marker.style.setProperty("--now-position", `${(currentMinute + now.getSeconds() / 60) / 1440 * 100}%`);
      marker.setAttribute("aria-hidden", "true");
      elements.buildingTimeline.append(marker);
    }
  }

  function renderBuildingSheet() {
    if (!selectedMapBuilding) return;
    const feature = selectedMapBuilding;
    const properties = feature.properties || {};
    const schedule = buildingSchedule(feature);
    const now = new Date();
    const states = schedule && minuteStatesFor(schedule);
    const hasLight = Boolean(states && states[minuteOfDay(now)] === 1);
    const transition = schedule && findNextTransition(now, schedule);
    const turnsOffNext = Boolean(hasLight && transition && transition.nextState === 0);
    const statusClass = !schedule ? "" : (turnsOffNext ? "is-soon" : (hasLight ? "is-powered" : "is-outage"));

    elements.buildingAddress.textContent = properties.address || "Адреса невідома";
    elements.buildingQueue.textContent = `${properties.provider || "Оператор невідомий"} • Черга ${properties.queue || "—"}`;
    elements.buildingStatusDot.className = `building-status-dot${statusClass ? ` ${statusClass}` : ""}`;

    if (!schedule) {
      elements.buildingStatus.textContent = "Немає даних графіка";
      elements.buildingCountdown.textContent = "--:--:--";
      elements.buildingCountdown.title = "Для цієї черги немає даних у schedule.json";
    } else {
      elements.buildingStatus.textContent = turnsOffNext
        ? "Є світло · скоро відключення"
        : (hasLight ? "Є світло" : "Світла немає");
      if (transition) {
        const secondsLeft = Math.max(0, Math.floor((transition.transitionAt.getTime() - now.getTime()) / 1000));
        elements.buildingCountdown.textContent = formatCountdown(secondsLeft);
        elements.buildingCountdown.title = `${transition.nextState ? "До увімкнення" : "До відключення"} о ${formatTime(transition.transitionAt)}`;
      } else {
        elements.buildingCountdown.textContent = "--:--:--";
        elements.buildingCountdown.title = "Запланованих перемикань немає";
      }
    }
    renderBuildingTimeline(schedule);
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
    const showSettings = tab === "settings";
    elements.chartsView.hidden = showMap || showSettings;
    elements.mapView.hidden = !showMap;
    elements.settingsView.hidden = !showSettings;
    elements.chartsTab.setAttribute("aria-selected", String(!showMap && !showSettings));
    elements.mapTab.setAttribute("aria-selected", String(showMap));
    elements.settingsTab.setAttribute("aria-selected", String(showSettings));
    document.body.classList.toggle("map-active", showMap);
    if (showMap) {
      initializeMap();
      window.setTimeout(() => {
        if (map) map.resize();
      }, 80);
    } else if (showSettings) {
      window.scrollTo({ top: 0, behavior: "smooth" });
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
    const schedule = scheduleFor(selectedQueue);
    const states = minuteStatesFor(schedule);
    const hasLight = states[minuteOfDay(now)] === 1;
    const transition = findNextTransition(now, schedule);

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
    const dateText = new Intl.DateTimeFormat("uk-UA", {
      weekday: "short",
      day: "numeric",
      month: "long",
    }).format(new Date());
    elements.timelineDate.textContent = dateText;
    elements.detailsDate.textContent = dateText;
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
    const overlaps = first.map((hasLight, index) => hasLight === 1 && second[index] === 1);
    const ranges = [];
    let start = null;

    overlaps.forEach((isOn, minute) => {
      if (isOn && start === null) start = minute;
      if (start !== null && (!isOn || minute === overlaps.length - 1)) {
        const end = isOn && minute === overlaps.length - 1 ? overlaps.length : minute;
        ranges.push(`${formatClockMinute(start)}–${formatClockMinute(end)}`);
        start = null;
      }
    });

    return ranges;
  }

  function renderDetailedIntervals() {
    const states = minuteStatesFor(scheduleFor(selectedQueue));
    elements.detailsQueue.textContent = selectedQueue;
    elements.detailsIntervals.replaceChildren();
    let start = 0;
    let state = states[0];
    for (let minute = 1; minute <= states.length; minute += 1) {
      if (minute < states.length && states[minute] === state) continue;
      const interval = document.createElement("div");
      interval.className = `details-interval${state ? "" : " is-off"}`;

      const label = document.createElement("span");
      label.className = "details-interval-state";
      label.textContent = state ? "Світло є" : "Відключення";

      const time = document.createElement("span");
      time.className = "details-interval-time";
      time.textContent = `${formatClockMinute(start)}–${formatClockMinute(minute)}`;

      const duration = document.createElement("span");
      duration.className = "details-interval-duration";
      duration.textContent = formatDuration(minute - start);

      interval.append(label, time, duration);
      elements.detailsIntervals.append(interval);
      start = minute;
      state = states[minute];
    }
  }

  function renderOverlap() {
    const friend = elements.friendQueue.value;
    const first = minuteStatesFor(scheduleFor(selectedQueue));
    const second = minuteStatesFor(scheduleFor(friend));
    const ranges = getOverlapRanges(first, second);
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
          (() => {
            const schedule = schedulesForOperator[queue];
            const hours = scheduleHours(schedule);
            return Array.isArray(hours) &&
              hours.length === 24 &&
              minuteStatesFor(schedule) !== null;
          })()
        );
    });
  }

  async function loadSchedule() {
    elements.refreshSchedule.disabled = true;
    elements.refreshSchedule.classList.add("is-loading");
    elements.refreshSchedule.setAttribute("aria-busy", "true");
    try {
      const response = await fetch("./schedule.json", { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!validateSchedule(data)) throw new Error("Невірний формат schedule.json");
      schedules = data;
      elements.scheduleError.hidden = true;
      elements.scheduleError.textContent = "Не вдалося завантажити графік. Перевірте файл schedule.json і оновіть сторінку.";
      updateEmergencyMode();
      elements.powerStatus.classList.remove("is-loading");
      elements.countdownLabel.hidden = false;
      elements.countdown.hidden = false;
      elements.nextSwitch.hidden = false;
      renderSchedule();
      updateMapBuildingColors(true);
      checkScheduledNotifications();
      if (!elements.mapView.hidden) showMapFeedback("Дані успішно оновлено", 2200);
    } catch (error) {
      console.error("Не вдалося завантажити графік:", error);
      elements.scheduleError.hidden = false;
      if (!schedules) {
        updateEmergencyMode();
        elements.powerStatus.textContent = "ГРАФІК НЕДОСТУПНИЙ";
        elements.powerStatus.classList.add("is-loading");
        elements.countdownLabel.hidden = true;
        elements.countdown.hidden = true;
        elements.nextSwitch.hidden = true;
        updateMapBuildingColors(true);
      } else {
        elements.scheduleError.textContent = "Не вдалося оновити графік. Показано останні завантажені дані.";
      }
      if (!elements.mapView.hidden) showMapFeedback("Не вдалося оновити дані. Збережено попередній графік.", 4200);
    } finally {
      elements.refreshSchedule.disabled = false;
      elements.refreshSchedule.classList.remove("is-loading");
      elements.refreshSchedule.removeAttribute("aria-busy");
    }
  }

  function renderHome() {
    switchTab("charts");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function getTelegramWebApp() {
    const webApp = window.Telegram && window.Telegram.WebApp;
    if (!webApp) return null;
    const hasTelegramPlatform = typeof webApp.platform === "string" && webApp.platform !== "unknown";
    return webApp.initData || webApp.initDataUnsafe?.user || hasTelegramPlatform
      ? webApp
      : null;
  }

  function openServiceLink(event) {
    const anchor = event.target.closest(".service-copy a");
    if (!anchor) return;
    const url = new URL(anchor.href, window.location.href);
    const telegram = getTelegramWebApp();
    if (!telegram || !/^https?:$/.test(url.protocol)) return;
    if (/^(www\.)?t\.me$/.test(url.hostname) && typeof telegram.openTelegramLink === "function") {
      event.preventDefault();
      telegram.openTelegramLink(url.href);
    } else if (typeof telegram.openLink === "function") {
      event.preventDefault();
      telegram.openLink(url.href);
    }
  }

  elements.brandHome.addEventListener("click", renderHome);
  elements.brandHome.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      renderHome();
    }
  });
  elements.refreshSchedule.addEventListener("click", loadSchedule);
  elements.detailsButton.addEventListener("click", () => {
    renderDetailedIntervals();
    elements.detailsDialog.showModal();
  });
  elements.closeDetails.addEventListener("click", () => elements.detailsDialog.close());
  elements.detailsDialog.addEventListener("click", (event) => {
    if (event.target === elements.detailsDialog) elements.detailsDialog.close();
  });
  elements.themeOptions.addEventListener("click", (event) => {
    const option = event.target.closest("[data-theme-value]");
    if (!option) return;
    applyTheme(option.dataset.themeValue);
  });
  elements.themeOptions.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const options = Array.from(elements.themeOptions.querySelectorAll("[data-theme-value]"));
    const currentIndex = options.indexOf(document.activeElement);
    if (currentIndex < 0) return;
    event.preventDefault();
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const nextOption = options[(currentIndex + direction + options.length) % options.length];
    nextOption.focus();
    nextOption.click();
  });
  document.querySelectorAll(".alert-choice").forEach((button) => {
    button.addEventListener("click", () => {
      selectAlertChoice(button.dataset.alertType, button.dataset.alertMinutes);
    });
  });
  [[elements.onCustomMinutes, "on"], [elements.offCustomMinutes, "off"]].forEach(([input, type]) => {
    input.addEventListener("input", () => {
      const minutes = input.valueAsNumber;
      if (!input.validity.valid || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
        input.setAttribute("aria-invalid", "true");
        return;
      }
      input.removeAttribute("aria-invalid");
      if (type === "on") alertSettings.onCustomMinutes = minutes;
      else alertSettings.offCustomMinutes = minutes;
      persistAlertSettings();
    });
  });
  elements.notificationsToggle.addEventListener("change", async () => {
    if (!elements.notificationsToggle.checked) {
      alertSettings.enabled = false;
      persistAlertSettings();
      updateAlertSettingsUI();
      return;
    }
    if (!("Notification" in window)) {
      alertSettings.enabled = false;
      elements.notificationPermission.textContent = "Цей браузер не підтримує системні сповіщення.";
      updateAlertSettingsUI();
      return;
    }

    elements.notificationsToggle.disabled = true;
    try {
      const audioPreparation = initializeAudioContext().catch((error) => {
        console.error("Не вдалося підготувати звук сповіщень:", error);
        return false;
      });
      const permission = await window.Notification.requestPermission();
      alertSettings.enabled = permission === "granted";
      persistAlertSettings();
      updateAlertSettingsUI();
      if (permission === "granted") {
        const audioReady = await audioPreparation;
        if (!audioReady) {
          elements.notificationPermission.textContent = "Сповіщення дозволені; звук можна перевірити кнопкою тесту.";
        }
        checkScheduledNotifications();
      } else if (permission === "denied") {
        elements.notificationPermission.textContent = "Дозвіл відхилено. Увімкніть сповіщення в налаштуваннях браузера.";
      }
    } catch (error) {
      console.error("Не вдалося запросити дозвіл на сповіщення:", error);
      alertSettings.enabled = false;
      persistAlertSettings();
      updateAlertSettingsUI();
      elements.notificationPermission.textContent = "Не вдалося запросити дозвіл на сповіщення.";
    } finally {
      elements.notificationsToggle.disabled = false;
    }
  });
  elements.vibrationToggle.addEventListener("change", () => {
    alertSettings.vibration = elements.vibrationToggle.checked;
    persistAlertSettings();
  });
  elements.notificationVolume.addEventListener("input", () => {
    alertSettings.volume = Number(elements.notificationVolume.value);
    elements.volumeValue.value = `${alertSettings.volume}%`;
    elements.volumeValue.textContent = `${alertSettings.volume}%`;
    persistAlertSettings();
  });
  elements.testSignal.addEventListener("click", testSignal);
  elements.copyDonationCard.addEventListener("click", copyDonationCardNumber);
  document.addEventListener("pointerdown", () => {
    if (!alertSettings.enabled || audioContext) return;
    initializeAudioContext()
      .catch((error) => console.error("Не вдалося підготувати звук сповіщень:", error));
  }, { once: true });
  elements.supportLink.addEventListener("click", (event) => {
    const telegram = getTelegramWebApp();
    if (telegram && typeof telegram.openTelegramLink === "function") {
      event.preventDefault();
      telegram.openTelegramLink("https://t.me/MrJackq");
    }
  });
  document.addEventListener("click", openServiceLink);

  elements.chartsTab.addEventListener("click", () => switchTab("charts"));
  elements.mapTab.addEventListener("click", () => switchTab("map"));
  elements.settingsTab.addEventListener("click", () => switchTab("settings"));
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

  window.Telegram?.WebApp?.disableVerticalSwipes?.();
  if (window.Telegram && window.Telegram.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
  }

  renderQueueButtons();
  applyTheme(selectedTheme);
  if (alertSettings.enabled && (!("Notification" in window) || window.Notification.permission !== "granted")) {
    alertSettings.enabled = false;
    persistAlertSettings();
  }
  updateAlertSettingsUI();
  renderDate();
  updateEmergencyMode();
  loadSchedule();
  checkScheduledNotifications();
  window.setInterval(checkScheduledNotifications, 60_000);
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
