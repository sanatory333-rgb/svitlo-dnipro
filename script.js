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
  };

  let schedules = null;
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
    } catch (error) {
      console.error("Не вдалося завантажити графік:", error);
      elements.scheduleError.hidden = false;
      updateEmergencyMode();
      elements.powerStatus.textContent = "ГРАФІК НЕДОСТУПНИЙ";
      elements.powerStatus.classList.add("is-loading");
      elements.countdownLabel.hidden = true;
      elements.countdown.hidden = true;
      elements.nextSwitch.hidden = true;
    }
  }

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
  }, 1000);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js").catch((error) => {
        console.error("Не вдалося зареєструвати service worker:", error);
      });
    });
  }
})();
