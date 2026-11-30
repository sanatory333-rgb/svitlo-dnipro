(() => {
  "use strict";

  const isStandaloneDisplayMode =
    (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches) ||
    window.navigator.standalone === true;
  if (isStandaloneDisplayMode) document.documentElement.classList.add("is-standalone");

  const queueIdsByOperator = {
    ДТЕК: Array.from({ length: 18 }, (_, index) => `${index + 1}.1`),
    ЦЕК: Array.from({ length: 12 }, (_, index) => {
      const group = Math.floor(index / 2) + 1;
      const phase = (index % 2) + 1;
      return `${group}.${phase}`;
    }),
  };
  const applianceTasks = [
    { id: "laundry", label: "🧺 Прання", duration: 90 },
    { id: "station", label: "🔋 Зарядка станції", duration: 75 },
    { id: "boiler", label: "🚿 Бойлер / Душ", duration: 45 },
    { id: "cooking", label: "🍲 Готування", duration: 60 },
    { id: "laptop", label: "💻 Ноут / Павер", duration: 50 },
  ];
  const streetTypePrefix = /^(?:(?:вулиця|вул\.?|улица|ул\.?|проспект|просп\.?|пр-т|провулок|пров\.?|переулок|пер\.?|бульвар|бульв\.?|площа|пл\.?|набережна|наб\.?|узвіз|спуск|шосе|тупик|туп\.?|проїзд)\s*)/iu;
  const streetTypeSuffix = /\s+(?:вулиця|вул\.?|улица|ул\.?|проспект|просп\.?|пр-т|провулок|пров\.?|переулок|пер\.?|бульвар|бульв\.?|площа|пл\.?|набережна|наб\.?|узвіз|спуск|шосе|тупик|туп\.?|проїзд)$/iu;
  const houseLetterMap = {
    a: "а",
    b: "в",
    c: "с",
    e: "е",
    h: "н",
    i: "і",
    k: "к",
    m: "о",
    o: "м",
    p: "р",
    t: "т",
    x: "х",
    y: "у",
  };
  const elements = {
    queueGrid: document.getElementById("queue-grid"),
    queueCount: document.querySelector(".section-note"),
    brandQueueCount: document.querySelector("h1 span"),
    quickLocationList: document.getElementById("quick-location-list"),
    quickLocationsCount: document.getElementById("quick-locations-count"),
    quickLocationAdd: document.getElementById("quick-location-add"),
    quickLocationDialog: document.getElementById("quick-location-dialog"),
    closeQuickLocationDialog: document.getElementById("close-quick-location-dialog"),
    quickLocationCurrent: document.getElementById("quick-location-current"),
    quickLocationForm: document.getElementById("quick-location-form"),
    quickLocationIcon: document.getElementById("quick-location-icon"),
    quickLocationName: document.getElementById("quick-location-name"),
    queueLabel: document.getElementById("current-queue-label"),
    powerStatus: document.getElementById("power-status"),
    countdownLabel: document.getElementById("countdown-label"),
    countdown: document.getElementById("countdown"),
    nextSwitch: document.getElementById("next-switch"),
    taskPlanner: document.querySelector(".task-planner"),
    taskPlannerWindow: document.getElementById("task-planner-window"),
    taskPlannerList: document.getElementById("task-planner-list"),
    taskPlannerHint: document.getElementById("task-planner-hint"),
    timeline: document.getElementById("timeline"),
    timelineBalance: document.getElementById("timeline-balance"),
    timelineDate: document.getElementById("timeline-date"),
    todayScheduleButton: document.getElementById("today-schedule-button"),
    tomorrowScheduleButton: document.getElementById("tomorrow-schedule-button"),
    tomorrowAvailabilityDot: document.getElementById("tomorrow-availability-dot"),
    timelineUnpublished: document.getElementById("timeline-unpublished"),
    timelineDemoNote: document.getElementById("timeline-demo-note"),
    brandHome: document.getElementById("brand-home"),
    detailsButton: document.getElementById("details-button"),
    shareScheduleButton: document.getElementById("share-schedule-button"),
    detailsDialog: document.getElementById("details-dialog"),
    closeDetails: document.getElementById("close-details"),
    detailsQueue: document.getElementById("details-queue"),
    detailsDate: document.getElementById("details-date"),
    detailsIntervals: document.getElementById("details-intervals"),
    emergencyToggle: document.getElementById("emergency-toggle"),
    emergencyBanner: document.getElementById("emergency-banner"),
    operationalAlert: document.getElementById("operational-alert"),
    complaintToggle: document.getElementById("complaint-toggle"),
    complaintProviders: document.getElementById("complaint-providers"),
    addressSearchTrigger: document.getElementById("address-search-trigger"),
    addressDialog: document.getElementById("address-dialog"),
    closeAddressDialog: document.getElementById("close-address-dialog"),
    addressStreetInput: document.getElementById("address-street-input"),
    addressStreetSuggestions: document.getElementById("address-street-suggestions"),
    addressHouseInput: document.getElementById("address-house-input"),
    addressHouseOptions: document.getElementById("address-house-options"),
    addressSearchHint: document.getElementById("address-search-hint"),
    addressResult: document.getElementById("address-result"),
    addressResultQueue: document.getElementById("address-result-queue"),
    addressResultStatus: document.getElementById("address-result-status"),
    addressSelectQueue: document.getElementById("address-select-queue"),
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
    settingsView: document.getElementById("settings-view"),
    chartsTab: document.getElementById("charts-tab"),
    settingsTab: document.getElementById("settings-tab"),
    themeOptions: document.getElementById("theme-options"),
    notificationsToggle: document.getElementById("notifications-toggle"),
    notificationPermission: document.getElementById("notification-permission"),
    onCustomWrap: document.getElementById("on-custom-wrap"),
    offCustomWrap: document.getElementById("off-custom-wrap"),
    onCustomMinutes: document.getElementById("on-custom-minutes"),
    offCustomMinutes: document.getElementById("off-custom-minutes"),
    vibrationToggle: document.getElementById("vibration-toggle"),
    systemSoundToggle: document.getElementById("system-sound-toggle"),
    testSignal: document.getElementById("test-signal"),
    supportLink: document.getElementById("support-link"),
    copyDonationCard: document.getElementById("copy-donation-card"),
    donationCardLabel: document.getElementById("donation-card-label"),
    appToast: document.getElementById("app-toast"),
  };

  let schedules = null;
  let addressIndex = null;
  let addressIndexPromise = null;
  let selectedAddressStreet = "";
  let currentAddressResult = null;
  const minuteScheduleCache = new WeakMap();
  const dayIntervalsCache = new WeakMap();
  const transitionScheduleCache = new WeakMap();
  const defaultAlertSettings = {
    enabled: false,
    onChoice: "10",
    offChoice: "10",
    onCustomMinutes: 15,
    offCustomMinutes: 15,
    vibration: true,
    systemSound: true,
  };
  let alertSettings = readAlertSettings();
  let selectedTheme = readStoredTheme();
  let lastNotificationKey = readLastNotificationKey();
  let toastTimeout = 0;
  let donationCopyResetTimeout = 0;
  let selectedQueue = readStoredQueue(elements.operatorSelect.value);
  let quickLocations = readQuickLocations();
  let selectedScheduleDay = "today";
  let selectedTaskId = "";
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

  function readQuickLocations() {
    try {
      const saved = JSON.parse(window.localStorage.getItem("svitlo-dnipro-quick-locations") || "[]");
      if (!Array.isArray(saved)) throw new Error("Очікувався список локацій");
      return saved.filter((location) =>
        location &&
        typeof location === "object" &&
        ["ДТЕК", "ЦЕК"].includes(location.provider) &&
        queueIdsForOperator(location.provider).includes(location.queue) &&
        typeof location.icon === "string" &&
        typeof location.name === "string" &&
        location.name.trim().length > 0
      ).slice(0, 3).map((location) => ({
        provider: location.provider,
        queue: location.queue,
        icon: location.icon.slice(0, 8),
        name: location.name.trim().slice(0, 28),
      }));
    } catch (error) {
      console.warn("Не вдалося прочитати швидкі локації:", error);
      return [];
    }
  }

  function persistQuickLocations() {
    try {
      window.localStorage.setItem("svitlo-dnipro-quick-locations", JSON.stringify(quickLocations));
      return true;
    } catch (error) {
      console.error("Не вдалося зберегти швидкі локації:", error);
      showToast("Не вдалося зберегти локацію. Перевірте вільне місце у сховищі.");
      return false;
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
        systemSound: typeof stored.systemSound === "boolean"
          ? stored.systemSound
          : stored.volume !== 0,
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

  function scheduleDate(day = selectedScheduleDay) {
    const date = new Date();
    if (day === "tomorrow") date.setDate(date.getDate() + 1);
    return date;
  }

  function scheduleDateKey(day = "tomorrow") {
    const date = scheduleDate(day);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function scheduleFor(queue, provider = elements.operatorSelect.value, day = "today") {
    const todaySchedule = schedules?.operators?.[provider]?.[queue];
    if (day !== "tomorrow" || !schedules) return todaySchedule;

    const dateKey = scheduleDateKey("tomorrow");
    const dateSchedule = (container) => {
      const operatorSchedules = container?.operators?.[provider] || container?.[provider];
      return operatorSchedules?.[queue];
    };

    return todaySchedule?.tomorrow ||
      todaySchedule?.dates?.[dateKey] ||
      dateSchedule(schedules.tomorrow) ||
      dateSchedule(schedules.by_date?.[dateKey]) ||
      dateSchedule(schedules.dates?.[dateKey]);
  }

  function renderQuickLocations() {
    elements.quickLocationsCount.textContent = `${quickLocations.length}/3`;
    const items = Array.from(elements.quickLocationList.querySelectorAll(".quick-location-item"));
    const needsRender = items.length !== quickLocations.length ||
      (quickLocations.length === 0 && !elements.quickLocationList.querySelector(".quick-location-empty")) ||
      quickLocations.some((location, index) =>
        items[index]?.querySelector(".quick-location-chip")?.dataset.quickLocationKey !== JSON.stringify(location)
      );

    if (needsRender) {
      elements.quickLocationList.replaceChildren();
      quickLocations.forEach((location, index) => {
        const item = document.createElement("div");
        item.className = "quick-location-item";

        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "quick-location-chip";
        chip.dataset.quickLocationIndex = String(index);
        chip.dataset.quickLocationKey = JSON.stringify(location);

        const name = document.createElement("span");
        name.className = "quick-location-name-label";
        name.textContent = `${location.icon} ${location.name}`;

        const queue = document.createElement("span");
        queue.className = "quick-location-queue";
        queue.textContent = `${location.queue} · ${location.provider}`;

        const indicator = document.createElement("span");
        indicator.className = "quick-location-indicator";
        indicator.setAttribute("aria-hidden", "true");
        chip.append(name, queue, indicator);

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "quick-location-remove";
        remove.dataset.removeQuickLocation = String(index);
        remove.setAttribute("aria-label", `Видалити локацію ${location.name}`);
        remove.textContent = "×";

        item.append(chip, remove);
        elements.quickLocationList.append(item);
      });

      if (quickLocations.length === 0) {
        const empty = document.createElement("p");
        empty.className = "quick-location-empty";
        empty.textContent = "Збережіть чергу, щоб перемикатися до неї одним дотиком.";
        elements.quickLocationList.append(empty);
      }
    }

    const now = new Date();

    quickLocations.forEach((location, index) => {
      const schedule = schedules && scheduleFor(location.queue, location.provider);
      const states = schedule ? minuteStatesFor(schedule) : null;
      const state = states ? states[minuteOfDay(now)] : null;
      const status = state === 1 ? "Світло є" : (state === 0 ? "Світла немає" : "Статус недоступний");
      const chip = elements.quickLocationList.querySelector(`[data-quick-location-index="${index}"]`);
      const indicator = chip.querySelector(".quick-location-indicator");
      const indicatorClass = `quick-location-indicator${state === 1 ? " is-on" : (state === 0 ? " is-off" : "")}`;
      const label = `${location.icon} ${location.name}, черга ${location.queue} ${location.provider}. ${status}`;
      if (indicator.className !== indicatorClass) indicator.className = indicatorClass;
      if (chip.getAttribute("aria-label") !== label) chip.setAttribute("aria-label", label);
    });

    elements.quickLocationAdd.disabled = quickLocations.length >= 3 || !schedules;
    elements.quickLocationAdd.textContent = quickLocations.length >= 3
      ? "Збережено 3 з 3 локацій"
      : "+ Зберегти поточну";
  }

  function renderTaskPlanner() {
    const schedule = scheduleFor(selectedQueue, elements.operatorSelect.value, "today");
    const states = schedule && typeof schedule === "object" ? minuteStatesFor(schedule) : null;
    if (!states) {
      elements.taskPlanner.hidden = true;
      return;
    }

    elements.taskPlanner.hidden = false;
    if (elements.taskPlannerList.childElementCount !== applianceTasks.length) {
      elements.taskPlannerList.replaceChildren();
      applianceTasks.forEach((task) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "appliance-task";
        button.dataset.applianceTask = task.id;

        const label = document.createElement("span");
        label.className = "appliance-task-label";
        label.textContent = task.label;

        const duration = document.createElement("span");
        duration.className = "appliance-task-duration";
        duration.textContent = `${task.duration} хв`;

        button.append(label, duration);
        elements.taskPlannerList.append(button);
      });
    }

    const now = new Date();
    const currentState = states[minuteOfDay(now)];
    const transition = findNextTransition(now, schedule);
    const nextExpectedState = currentState === 1 ? 0 : 1;
    const nextTransition = transition?.nextState === nextExpectedState ? transition : null;
    const transitionTime = nextTransition ? formatTime(nextTransition.transitionAt) : "";

    if (currentState === 1) {
      elements.taskPlannerWindow.textContent = nextTransition
        ? `Вимкнення о ${transitionTime}`
        : "Час вимкнення невідомий";
    } else {
      elements.taskPlannerWindow.textContent = nextTransition
        ? `Увімкнення о ${transitionTime}`
        : "Час увімкнення невідомий";
    }

    applianceTasks.forEach((task) => {
      const button = elements.taskPlannerList.querySelector(`[data-appliance-task="${task.id}"]`);
      let className = "appliance-task is-neutral";
      let hint = "Не вдалося визначити час наступного перемикання.";

      if (currentState === 1 && nextTransition) {
        const finishesBeforeOutage =
          now.getTime() + task.duration * 60_000 <= nextTransition.transitionAt.getTime();
        className = `appliance-task ${finishesBeforeOutage ? "is-ready" : "is-too-late"}`;
        hint = finishesBeforeOutage
          ? `Встигнете до ${transitionTime}`
          : `Не встигнете, вимкнуть о ${transitionTime}`;
      } else if (currentState === 0 && nextTransition) {
        hint = `Світла зараз немає. Можна запустити після ${transitionTime}`;
      }

      const accessibleLabel = `${task.label}, ${task.duration} хв. ${hint}`;
      if (button.className !== className) button.className = className;
      if (button.dataset.hint !== hint) {
        button.dataset.hint = hint;
        button.title = hint;
      }
      if (button.getAttribute("aria-label") !== accessibleLabel) {
        button.setAttribute("aria-label", accessibleLabel);
      }
      if (selectedTaskId === task.id) {
        elements.taskPlannerHint.textContent = hint;
        elements.taskPlannerHint.hidden = false;
      }
    });
  }

  function openQuickLocationDialog() {
    if (!schedules || quickLocations.length >= 3) return;
    elements.quickLocationCurrent.textContent = `${elements.operatorSelect.value} · Черга ${selectedQueue}`;
    elements.quickLocationIcon.value = "🏠";
    elements.quickLocationName.value = "Дім";
    elements.quickLocationDialog.showModal();
    elements.quickLocationName.focus();
  }

  function normalizeStreetSearch(value) {
    return String(value || "")
      .normalize("NFKC")
      .toLocaleLowerCase("uk-UA")
      .replace(streetTypePrefix, "")
      .replace(streetTypeSuffix, "")
      .replace(/[.,]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeHouseSearch(value) {
    return String(value || "")
      .normalize("NFKC")
      .trim()
      .toLocaleLowerCase("uk-UA")
      .replace(/[abcehikmoptxy]/g, (letter) => houseLetterMap[letter])
      .replace(/\s+/g, " ");
  }

  function validateAddressIndex(data) {
    if (
      !data ||
      !Array.isArray(data.codes) ||
      !data.addresses ||
      typeof data.addresses !== "object" ||
      Array.isArray(data.addresses)
    ) return false;
    if (!data.codes.every((code) =>
      code &&
      ["ДТЕК", "ЦЕК"].includes(code.p) &&
      typeof code.q === "string" &&
      /^\d{1,2}\.\d{1,2}$/.test(code.q)
    )) return false;
    return Object.values(data.addresses).every((houses) =>
      houses &&
      typeof houses === "object" &&
      !Array.isArray(houses) &&
      Object.values(houses).every((codeIndex) =>
        Number.isInteger(codeIndex) &&
        codeIndex >= 0 &&
        codeIndex < data.codes.length
      )
    );
  }

  async function loadAddressIndex() {
    if (addressIndex) return addressIndex;
    if (addressIndexPromise) return addressIndexPromise;

    addressIndexPromise = (async () => {
      const response = await fetch("./addresses.json", { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!validateAddressIndex(data)) throw new Error("Невірний формат addresses.json");
      addressIndex = data;
      return addressIndex;
    })();

    try {
      return await addressIndexPromise;
    } catch (error) {
      addressIndexPromise = null;
      throw error;
    }
  }

  function closeStreetSuggestions() {
    elements.addressStreetSuggestions.hidden = true;
    elements.addressStreetInput.setAttribute("aria-expanded", "false");
  }

  function findExactAddressStreet(value) {
    const query = normalizeStreetSearch(value);
    if (query.length < 2 || !addressIndex) return "";
    const matches = Object.keys(addressIndex.addresses)
      .filter((street) => normalizeStreetSearch(street) === query);
    return matches.length === 1 ? matches[0] : "";
  }

  function populateAddressHouses(street) {
    const houses = addressIndex?.addresses[street];
    elements.addressHouseOptions.replaceChildren();
    elements.addressHouseInput.value = "";
    elements.addressHouseInput.disabled = !houses;
    elements.addressHouseInput.placeholder = houses
      ? "Введіть або оберіть номер"
      : "Спочатку оберіть вулицю";
    if (!houses) return;

    Object.keys(houses)
      .sort((left, right) => left.localeCompare(right, "uk-UA", { numeric: true }))
      .forEach((house) => {
        const option = document.createElement("option");
        option.value = house;
        elements.addressHouseOptions.append(option);
      });
  }

  function setAddressStreet(street) {
    selectedAddressStreet = street;
    elements.addressStreetInput.value = street;
    closeStreetSuggestions();
    populateAddressHouses(street);
    elements.addressSearchHint.textContent =
      `${Object.keys(addressIndex.addresses[street]).length} будинків у довіднику.`;
    currentAddressResult = null;
    elements.addressResult.hidden = true;
    elements.addressHouseInput.focus();
  }

  function renderStreetSuggestions() {
    elements.addressStreetSuggestions.replaceChildren();
    if (!addressIndex) {
      closeStreetSuggestions();
      return;
    }

    const query = normalizeStreetSearch(elements.addressStreetInput.value);
    if (query.length < 2) {
      closeStreetSuggestions();
      return;
    }

    const matches = Object.keys(addressIndex.addresses)
      .filter((street) => normalizeStreetSearch(street).includes(query))
      .slice(0, 12);
    if (matches.length === 0) {
      closeStreetSuggestions();
      elements.addressSearchHint.textContent = "Вулиць не знайдено.";
      return;
    }

    matches.forEach((street) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "address-street-option";
      option.setAttribute("role", "option");
      option.textContent = street;
      option.addEventListener("pointerdown", (event) => event.preventDefault());
      option.addEventListener("click", () => setAddressStreet(street));
      elements.addressStreetSuggestions.append(option);
    });
    elements.addressStreetSuggestions.hidden = false;
    elements.addressStreetInput.setAttribute("aria-expanded", "true");
    elements.addressSearchHint.textContent = "Оберіть вулицю зі списку.";
  }

  function renderAddressResult() {
    currentAddressResult = null;
    elements.addressResult.hidden = true;
    if (!addressIndex || !selectedAddressStreet) return;

    const house = normalizeHouseSearch(elements.addressHouseInput.value);
    if (!house) return;
    const codeIndex = addressIndex.addresses[selectedAddressStreet]?.[house];
    if (!Number.isInteger(codeIndex)) {
      elements.addressSearchHint.textContent = "Будинок не знайдено на цій вулиці.";
      return;
    }

    const address = addressIndex.codes[codeIndex];
    currentAddressResult = { provider: address.p, queue: address.q };
    elements.addressResultQueue.textContent = `Черга ${address.q} • ${address.p}`;
    const schedule = schedules?.operators?.[address.p]?.[address.q];
    const states = schedule ? minuteStatesFor(schedule) : null;
    if (!states) {
      elements.addressResultStatus.textContent = schedules
        ? "Актуальний статус графіка недоступний."
        : "Завантаження поточного графіка…";
      elements.addressResultStatus.className = "address-result-status";
    } else {
      const hasLight = states[minuteOfDay(new Date())] === 1;
      elements.addressResultStatus.textContent = hasLight
        ? "🟢 Світло є"
        : "🔴 Світла немає";
      elements.addressResultStatus.className = `address-result-status${hasLight ? " is-on" : " is-off"}`;
    }
    elements.addressResult.hidden = false;
    elements.addressSearchHint.textContent = "";
  }

  function resetAddressSearch() {
    selectedAddressStreet = "";
    currentAddressResult = null;
    elements.addressStreetInput.value = "";
    elements.addressHouseInput.value = "";
    elements.addressHouseOptions.replaceChildren();
    elements.addressHouseInput.disabled = true;
    elements.addressHouseInput.placeholder = "Спочатку оберіть вулицю";
    elements.addressResult.hidden = true;
    elements.addressSearchHint.textContent = addressIndex
      ? "Введіть щонайменше 2 символи назви вулиці."
      : "Завантаження довідника адрес…";
    closeStreetSuggestions();
  }

  async function openAddressSearch() {
    resetAddressSearch();
    elements.addressDialog.showModal();
    try {
      await loadAddressIndex();
      elements.addressSearchHint.textContent = "Введіть щонайменше 2 символи назви вулиці.";
      elements.addressStreetInput.focus();
    } catch (error) {
      console.error("Не вдалося завантажити довідник адрес:", error);
      elements.addressSearchHint.textContent = "Не вдалося завантажити addresses.json. Спробуйте оновити сторінку.";
    }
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
    if (!schedule || typeof schedule !== "object") return null;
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

  function intervalsForDay(schedule) {
    if (dayIntervalsCache.has(schedule)) return dayIntervalsCache.get(schedule);
    const states = minuteStatesFor(schedule);
    if (!states) return null;

    const intervals = [];
    let start = 0;
    let state = states[0];
    for (let minute = 1; minute <= states.length; minute += 1) {
      if (minute < states.length && states[minute] === state) continue;
      intervals.push({ start, end: minute, state });
      start = minute;
      state = states[minute];
    }
    dayIntervalsCache.set(schedule, intervals);
    return intervals;
  }

  function formatBalanceDuration(minutes) {
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    const parts = [];
    if (hours > 0) parts.push(`${hours} год`);
    if (remainder > 0 || hours === 0) parts.push(`${remainder} хв`);
    return parts.join(" ");
  }

  function dailyBalanceText(schedule) {
    const intervals = intervalsForDay(schedule);
    if (!intervals) return "Суточний баланс недоступний.";
    const totals = [0, 0];
    intervals.forEach(({ start, end, state }) => {
      totals[state] += end - start;
    });
    return `⚡ Зі світлом: ${formatBalanceDuration(totals[1])}  •  🌑 Без світла: ${formatBalanceDuration(totals[0])}`;
  }

  function buildScheduleShareText() {
    const schedule = scheduleFor(selectedQueue, elements.operatorSelect.value, selectedScheduleDay);
    const states = schedule && typeof schedule === "object" ? minuteStatesFor(schedule) : null;
    const intervals = intervalsForDay(schedule);
    if (!states || !intervals) throw new Error("Графік для цієї черги недоступний.");

    const now = new Date();
    const selectedDate = scheduleDate();
    const dateText = new Intl.DateTimeFormat("uk-UA", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(selectedDate);
    const scheduleStatus = states[minuteOfDay(now)] === 1
      ? "🟢 Світло є"
      : "🔴 Світла немає";
    const intervalLines = intervals.map(({ start, end, state }) =>
      `${formatClockMinute(start)}–${formatClockMinute(end)} — ${state ? "🟢 Світло є" : "🔴 Світла немає"}`
    );
    const statusLine = selectedScheduleDay === "today"
      ? `Зараз: ${scheduleStatus}`
      : `За графіком о ${formatTime(now)}: ${scheduleStatus}`;

    return [
      `📅 Графік відключень на ${dateText}`,
      `${elements.operatorSelect.value} • Черга ${selectedQueue}`,
      statusLine,
      "",
      `Інтервали на ${selectedScheduleDay === "today" ? "сьогодні" : "завтра"}:`,
      ...intervalLines,
      "",
      "Живий таймер та пошук за адресою: https://t.me/SvitloDnipro18_bot",
    ].join("\n");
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
    elements.systemSoundToggle.checked = alertSettings.systemSound;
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

  function playVibration() {
    if (!alertSettings.vibration) return;
    navigator.vibrate?.([140, 70, 180]);
    window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.("warning");
  }

  async function showSystemNotification(title, options) {
    const notificationOptions = {
      ...options,
      silent: !alertSettings.systemSound,
    };
    let registration = null;
    if ("serviceWorker" in navigator) {
      try {
        registration = await navigator.serviceWorker.getRegistration();
      } catch (error) {
        console.warn("Не вдалося отримати реєстрацію service worker:", error);
      }
    }
    if (registration && typeof registration.showNotification === "function") {
      try {
        await registration.showNotification(title, notificationOptions);
        return;
      } catch (error) {
        console.warn("Не вдалося показати сповіщення через service worker:", error);
      }
    }
    new window.Notification(title, notificationOptions);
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
    showSystemNotification("Наближається перемикання світла", {
      body: `Черга ${selectedQueue}: світло ${switchName} через ${minutesLeft} хв. (о ${formatTime(transition.transitionAt)})`,
      tag: notificationKey,
    }).catch((error) => console.error("Не вдалося показати сповіщення:", error));
    playVibration();
  }

  async function testNotification() {
    if (!("Notification" in window)) {
      elements.notificationPermission.textContent = "Цей браузер не підтримує системні сповіщення.";
      return;
    }

    try {
      let permission = window.Notification.permission;
      if (permission === "default") {
        permission = await window.Notification.requestPermission();
      }
      if (permission !== "granted") {
        elements.notificationPermission.textContent = permission === "denied"
          ? "Дозвіл відхилено. Увімкніть сповіщення в налаштуваннях браузера."
          : "Для тесту потрібен дозвіл на системні сповіщення.";
        return;
      }
      await showSystemNotification("Тестове сповіщення", {
        body: "Перевірка системного звуку та вібросигналу.",
        tag: `test:${Date.now()}`,
      });
      playVibration();
    } catch (error) {
      console.error("Не вдалося надіслати тестове сповіщення:", error);
      elements.notificationPermission.textContent = "Не вдалося надіслати тестове сповіщення.";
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
    const provider = elements.operatorSelect.value;
    const tomorrowSchedule = scheduleFor(selectedQueue, provider, "tomorrow");
    const tomorrowStates = tomorrowSchedule && typeof tomorrowSchedule === "object"
      ? minuteStatesFor(tomorrowSchedule)
      : null;
    elements.tomorrowAvailabilityDot.hidden = !tomorrowStates;
    elements.todayScheduleButton.setAttribute("aria-pressed", String(selectedScheduleDay === "today"));
    elements.tomorrowScheduleButton.setAttribute("aria-pressed", String(selectedScheduleDay === "tomorrow"));
    renderDate();

    const schedule = scheduleFor(selectedQueue, provider, selectedScheduleDay);
    const states = schedule && typeof schedule === "object" ? minuteStatesFor(schedule) : null;
    const hasSchedule = Boolean(states);
    elements.timeline.hidden = !hasSchedule;
    elements.timelineBalance.hidden = !hasSchedule;
    elements.timelineUnpublished.hidden = hasSchedule || selectedScheduleDay !== "tomorrow";
    elements.timelineDemoNote.hidden = !hasSchedule;
    elements.detailsButton.disabled = !hasSchedule;
    elements.shareScheduleButton.disabled = !hasSchedule;
    if (!states) {
      elements.timeline.replaceChildren();
      elements.timelineBalance.textContent = "";
      return;
    }

    elements.timelineBalance.textContent = dailyBalanceText(schedule);
    const now = new Date();
    const currentHour = selectedScheduleDay === "today" ? now.getHours() : -1;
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

    if (selectedScheduleDay === "today") {
      const marker = document.createElement("span");
      marker.className = "timeline-now-marker";
      marker.style.setProperty("--now-position", `${(minuteOfDay(now) + now.getSeconds() / 60) / 1440 * 100}%`);
      marker.setAttribute("aria-hidden", "true");
      elements.timeline.append(marker);
    }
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
    if (!copied) throw new Error("Браузер не зміг скопіювати текст.");
  }

  async function shareSelectedSchedule() {
    let text;
    try {
      text = buildScheduleShareText();
    } catch (error) {
      console.error("Не вдалося сформувати текст графіка:", error);
      showToast("Не вдалося підготувати графік для пересилки.", 3500);
      return;
    }

    let sharePromise = null;
    if (typeof navigator.share === "function") {
      try {
        sharePromise = navigator.share({
          title: "Графік світла Дніпро",
          text,
        });
      } catch (error) {
        console.error("Не вдалося відкрити меню поділитися:", error);
      }
    }

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        try {
          await navigator.clipboard.writeText(text);
        } catch (error) {
          console.warn("Clipboard API не скопіював графік, використовується запасний спосіб:", error);
          copyTextWithTextarea(text);
        }
      } else {
        copyTextWithTextarea(text);
      }
      showToast("Графік скопійовано для пересилки в чат!", 3200);
    } catch (error) {
      console.error("Не вдалося скопіювати графік:", error);
      showToast("Не вдалося скопіювати графік. Спробуйте ще раз.", 3500);
    }

    if (sharePromise) {
      try {
        await sharePromise;
      } catch (error) {
        if (error.name !== "AbortError") {
          console.error("Меню поділитися завершилося з помилкою:", error);
        }
      }
    }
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

  function switchTab(tab) {
    const showSettings = tab === "settings";
    elements.chartsView.hidden = showSettings;
    elements.settingsView.hidden = !showSettings;
    elements.chartsTab.setAttribute("aria-selected", String(!showSettings));
    elements.settingsTab.setAttribute("aria-selected", String(showSettings));
    if (showSettings) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function renderStatus() {
    const now = new Date();
    const schedule = scheduleFor(selectedQueue);
    const states = minuteStatesFor(schedule);
    const hasLight = states[minuteOfDay(now)] === 1;
    const transition = findNextTransition(now, schedule);
    const operationalAlerts = schedules.operational_alerts || {};
    const queueAlerts = elements.operatorSelect.value === "ДТЕК"
      ? [
          ...(Array.isArray(operationalAlerts[selectedQueue])
            ? operationalAlerts[selectedQueue]
            : typeof operationalAlerts[selectedQueue] === "string"
              ? [operationalAlerts[selectedQueue]]
              : []),
          ...(Array.isArray(operationalAlerts.all)
            ? operationalAlerts.all
            : typeof operationalAlerts.all === "string"
              ? [operationalAlerts.all]
              : []),
        ]
      : [];
    elements.operationalAlert.hidden = queueAlerts.length === 0;
    elements.operationalAlert.textContent = [...new Set(queueAlerts)]
      .map((alert) => `Оперативна зміна: ${alert}`)
      .join("\n");

    elements.queueLabel.textContent = selectedQueue;
    elements.powerStatus.textContent = hasLight ? "СВІТЛО Є" : "СВІТЛА НЕМАЄ";
    elements.powerStatus.classList.toggle("is-off", !hasLight);
    renderQuickLocations();
    renderTaskPlanner();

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
    const date = scheduleDate();
    const dateText = new Intl.DateTimeFormat("uk-UA", {
      weekday: "short",
      day: "numeric",
      month: "long",
    }).format(date);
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
    const schedule = scheduleFor(selectedQueue, elements.operatorSelect.value, selectedScheduleDay);
    const intervals = intervalsForDay(schedule);
    if (!intervals) return;
    elements.detailsQueue.textContent = selectedQueue;
    elements.detailsIntervals.replaceChildren();
    intervals.forEach(({ start, end, state }) => {
      const interval = document.createElement("div");
      interval.className = `details-interval${state ? "" : " is-off"}`;

      const label = document.createElement("span");
      label.className = "details-interval-state";
      label.textContent = state ? "Світло є" : "Відключення";

      const time = document.createElement("span");
      time.className = "details-interval-time";
      time.textContent = `${formatClockMinute(start)}–${formatClockMinute(end)}`;

      const duration = document.createElement("span");
      duration.className = "details-interval-duration";
      duration.textContent = formatDuration(end - start);

      interval.append(label, time, duration);
      elements.detailsIntervals.append(interval);
    });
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
      renderAddressResult();
      checkScheduledNotifications();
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
      } else {
        elements.scheduleError.textContent = "Не вдалося оновити графік. Показано останні завантажені дані.";
      }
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
    const anchor = event.target.closest(".service-copy a, .complaint-provider-link");
    if (!anchor) return;
    const url = new URL(anchor.href, window.location.href);
    const telegram = getTelegramWebApp();
    if (!/^https?:$/.test(url.protocol)) return;
    if (!telegram) {
      if (anchor.matches(".complaint-provider-link")) {
        event.preventDefault();
        window.open(url.href, "_blank", "noopener,noreferrer");
      }
      return;
    }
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
  elements.detailsButton.addEventListener("click", () => {
    renderDetailedIntervals();
    elements.detailsDialog.showModal();
  });
  elements.todayScheduleButton.addEventListener("click", () => {
    selectedScheduleDay = "today";
    renderTimeline();
  });
  elements.tomorrowScheduleButton.addEventListener("click", () => {
    selectedScheduleDay = "tomorrow";
    renderTimeline();
  });
  elements.taskPlannerList.addEventListener("click", (event) => {
    const task = event.target.closest("[data-appliance-task]");
    if (!task) return;
    selectedTaskId = task.dataset.applianceTask;
    elements.taskPlannerHint.textContent = task.dataset.hint;
    elements.taskPlannerHint.hidden = false;
  });
  elements.shareScheduleButton.addEventListener("click", shareSelectedSchedule);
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
      const permission = await window.Notification.requestPermission();
      alertSettings.enabled = permission === "granted";
      persistAlertSettings();
      updateAlertSettingsUI();
      if (permission === "granted") {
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
  elements.systemSoundToggle.addEventListener("change", () => {
    alertSettings.systemSound = elements.systemSoundToggle.checked;
    persistAlertSettings();
  });
  elements.testSignal.addEventListener("click", testNotification);
  elements.copyDonationCard.addEventListener("click", copyDonationCardNumber);
  elements.quickLocationAdd.addEventListener("click", openQuickLocationDialog);
  elements.closeQuickLocationDialog.addEventListener("click", () => elements.quickLocationDialog.close());
  elements.quickLocationDialog.addEventListener("click", (event) => {
    if (event.target === elements.quickLocationDialog) elements.quickLocationDialog.close();
  });
  elements.quickLocationDialog.querySelector(".quick-location-presets").addEventListener("click", (event) => {
    const preset = event.target.closest("[data-quick-location-name]");
    if (!preset) return;
    elements.quickLocationIcon.value = preset.dataset.quickLocationIcon;
    elements.quickLocationName.value = preset.dataset.quickLocationName;
    elements.quickLocationName.setCustomValidity("");
    elements.quickLocationName.focus();
  });
  elements.quickLocationName.addEventListener("input", () => {
    if (elements.quickLocationName.value.trim()) elements.quickLocationName.setCustomValidity("");
  });
  elements.quickLocationForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = elements.quickLocationName.value.trim();
    elements.quickLocationName.setCustomValidity(name ? "" : "Вкажіть назву локації.");
    if (!elements.quickLocationForm.reportValidity() || quickLocations.length >= 3 || !schedules) return;

    quickLocations.push({
      icon: elements.quickLocationIcon.value,
      name,
      provider: elements.operatorSelect.value,
      queue: selectedQueue,
    });
    if (!persistQuickLocations()) {
      quickLocations.pop();
      return;
    }
    renderQuickLocations();
    elements.quickLocationDialog.close();
    showToast("Локацію збережено");
  });
  elements.quickLocationList.addEventListener("click", (event) => {
    const removeButton = event.target.closest("[data-remove-quick-location]");
    if (removeButton) {
      const index = Number(removeButton.dataset.removeQuickLocation);
      if (!Number.isInteger(index) || !quickLocations[index]) return;
      const [removed] = quickLocations.splice(index, 1);
      if (!persistQuickLocations()) {
        quickLocations.splice(index, 0, removed);
        return;
      }
      renderQuickLocations();
      return;
    }

    const chip = event.target.closest("[data-quick-location-index]");
    if (!chip) return;
    const location = quickLocations[Number(chip.dataset.quickLocationIndex)];
    if (!location || !schedules) return;
    elements.operatorSelect.value = location.provider;
    elements.operatorBadge.textContent = location.provider;
    selectedQueue = location.queue;
    saveSelectedQueue(location.queue, location.provider);
    renderSchedule();
  });
  elements.addressSearchTrigger.addEventListener("click", openAddressSearch);
  elements.closeAddressDialog.addEventListener("click", () => elements.addressDialog.close());
  elements.addressDialog.addEventListener("click", (event) => {
    if (event.target === elements.addressDialog) elements.addressDialog.close();
  });
  elements.addressStreetInput.addEventListener("input", () => {
    const exactStreet = findExactAddressStreet(elements.addressStreetInput.value);
    if (exactStreet !== selectedAddressStreet) {
      selectedAddressStreet = exactStreet;
      populateAddressHouses(exactStreet);
    }
    renderStreetSuggestions();
    renderAddressResult();
  });
  elements.addressStreetInput.addEventListener("keydown", (event) => {
    const firstSuggestion = elements.addressStreetSuggestions.querySelector(".address-street-option");
    if (event.key === "ArrowDown" && firstSuggestion) {
      event.preventDefault();
      firstSuggestion.focus();
    } else if (event.key === "Enter" && firstSuggestion) {
      event.preventDefault();
      firstSuggestion.click();
    }
  });
  elements.addressHouseInput.addEventListener("input", renderAddressResult);
  elements.addressSelectQueue.addEventListener("click", () => {
    if (!currentAddressResult) return;
    const { provider, queue } = currentAddressResult;
    if (!queueIdsForOperator(provider).includes(queue)) {
      console.error("Знайдено невідому чергу в addresses.json:", provider, queue);
      elements.addressSearchHint.textContent = "Для адреси знайдено некоректну чергу.";
      return;
    }
    elements.operatorSelect.value = provider;
    elements.operatorBadge.textContent = provider;
    selectedQueue = queue;
    saveSelectedQueue(queue, provider);
    renderSchedule();
    elements.addressDialog.close();
  });
  elements.complaintToggle.addEventListener("click", () => {
    const expanded = elements.complaintToggle.getAttribute("aria-expanded") !== "true";
    elements.complaintToggle.setAttribute("aria-expanded", String(expanded));
    elements.complaintProviders.classList.toggle("is-open", expanded);
    elements.complaintProviders.setAttribute("aria-hidden", String(!expanded));
    elements.complaintProviders.inert = !expanded;
  });
  elements.supportLink.addEventListener("click", (event) => {
    const telegram = getTelegramWebApp();
    if (telegram && typeof telegram.openTelegramLink === "function") {
      event.preventDefault();
      telegram.openTelegramLink("https://t.me/MrJackq");
    }
  });
  document.querySelectorAll(".app-download-link").forEach((link) => {
    link.addEventListener("click", (event) => {
      const telegram = getTelegramWebApp();
      if (!telegram || typeof telegram.openLink !== "function") return;
      event.preventDefault();
      telegram.openLink(new URL("SvitloDnipro.apk", window.location.href).href);
    });
  });
  document.querySelectorAll(".app-install-help-button").forEach((button) => {
    button.addEventListener("click", () => {
      const helpId = button.getAttribute("aria-controls");
      const help = helpId ? document.getElementById(helpId) : null;
      if (!help) {
        console.error("Не знайдено підказку встановлення для iPhone:", helpId);
        return;
      }
      const expanded = button.getAttribute("aria-expanded") !== "true";
      button.setAttribute("aria-expanded", String(expanded));
      help.hidden = !expanded;
    });
  });
  document.addEventListener("click", openServiceLink);

  elements.chartsTab.addEventListener("click", () => switchTab("charts"));
  elements.settingsTab.addEventListener("click", () => switchTab("settings"));

  elements.operatorSelect.addEventListener("change", () => {
    elements.operatorBadge.textContent = elements.operatorSelect.value;
    selectedQueue = readStoredQueue(elements.operatorSelect.value);
    renderQueueButtons();
    renderQuickLocations();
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
    if (elements.addressDialog.open && currentAddressResult) renderAddressResult();
  }, 1000);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js").catch((error) => {
        console.error("Не вдалося зареєструвати service worker:", error);
      });
    });
  }
})();
