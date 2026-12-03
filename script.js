(() => {
  "use strict";

  const ENTRIES_STORAGE_KEY = "moodboard_entries_v1";
  const THEME_STORAGE_KEY = "moodboard_theme";
  const MAX_NOTE_LENGTH = 200;
  const STATUS_TIMEOUT_MS = 2800;

  const MOODS = [
    { id: "radiant", label: "Radiant" },
    { id: "good", label: "Good" },
    { id: "neutral", label: "Neutral" },
    { id: "stressed", label: "Stressed" },
    { id: "low", label: "Low" }
  ];

  const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const VALID_MOODS = new Set(MOODS.map((m) => m.id));

  const dom = {
    root: document.documentElement,
    themeToggleBtn: document.getElementById("theme-toggle-btn"),
    themeLabel: document.getElementById("theme-label"),
    sampleDataBtn: document.getElementById("sample-data-btn"),
    exportJsonBtn: document.getElementById("export-json-btn"),
    clearDataBtn: document.getElementById("clear-data-btn"),

    calendarHeading: document.getElementById("calendar-heading"),
    prevMonthBtn: document.getElementById("prev-month-btn"),
    todayBtn: document.getElementById("today-btn"),
    nextMonthBtn: document.getElementById("next-month-btn"),
    legendList: document.getElementById("legend-list"),
    legendButtons: Array.from(document.querySelectorAll(".legend-btn")),
    calendarGrid: document.getElementById("calendar-grid"),

    insightsMonthLabel: document.getElementById("insights-month-label"),
    statTotalEntries: document.getElementById("stat-total-entries"),
    statDominantMood: document.getElementById("stat-dominant-mood"),
    statStreak: document.getElementById("stat-streak"),
    distributionBar: document.getElementById("distribution-bar"),
    distributionList: document.getElementById("distribution-list"),
    notesEmpty: document.getElementById("notes-empty"),
    notesFeed: document.getElementById("notes-feed"),

    logPanel: document.getElementById("log-panel"),
    entryStateBadge: document.getElementById("entry-state-badge"),
    moodForm: document.getElementById("mood-form"),
    entryDateInput: document.getElementById("entry-date"),
    dateError: document.getElementById("date-error"),
    moodSelector: document.getElementById("mood-selector"),
    moodButtons: Array.from(document.querySelectorAll(".mood-option")),
    moodError: document.getElementById("mood-error"),
    entryNoteInput: document.getElementById("entry-note"),
    noteCounter: document.getElementById("note-counter"),
    entryUpdatedAt: document.getElementById("entry-updated-at"),
    saveEntryBtn: document.getElementById("save-entry-btn"),
    deleteEntryBtn: document.getElementById("delete-entry-btn"),
    statusMessage: document.getElementById("status-message"),

    confirmModal: document.getElementById("confirm-modal"),
    modalTitle: document.getElementById("modal-title"),
    modalMessage: document.getElementById("modal-message"),
    modalCancelBtn: document.getElementById("modal-cancel-btn"),
    modalConfirmBtn: document.getElementById("modal-confirm-btn")
  };

  const today = new Date();
  const state = {
    displayedYear: today.getFullYear(),
    displayedMonth: today.getMonth(),
    selectedDate: formatLocalDateKey(today),
    selectedMood: "",
    activeFilter: "",
    entries: loadEntries(),
    pendingConfirmAction: null,
    lastFocusedElement: null,
    statusTimerId: null
  };

  function buildDateKey(year, monthIndex, day) {
    const mm = String(monthIndex + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    return `${year}-${mm}-${dd}`;
  }

  function formatLocalDateKey(date) {
    return buildDateKey(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function getTodayKey() {
    return formatLocalDateKey(new Date());
  }

  function parseDateKey(dateKey) {
    if (typeof dateKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      return null;
    }
    const [year, month, day] = dateKey.split("-").map(Number);
    const monthIndex = month - 1;
    // Construct from local numeric parts so UTC offsets never shift the date.
    const candidate = new Date(year, monthIndex, day);
    if (
      candidate.getFullYear() !== year ||
      candidate.getMonth() !== monthIndex ||
      candidate.getDate() !== day
    ) {
      return null;
    }
    return { year, monthIndex, day };
  }

  function formatReadableDate(dateKey) {
    const parsed = parseDateKey(dateKey);
    if (!parsed) {
      return dateKey;
    }
    return `${parsed.day} ${MONTH_NAMES[parsed.monthIndex]} ${parsed.year}`;
  }

  function getMoodLabel(moodId) {
    const found = MOODS.find((mood) => mood.id === moodId);
    return found ? found.label : "";
  }

  function loadEntries() {
    try {
      const raw = localStorage.getItem(ENTRIES_STORAGE_KEY);
      if (!raw) {
        return {};
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return {};
      }
      const cleanEntries = {};
      for (const [dateKey, entry] of Object.entries(parsed)) {
        if (!parseDateKey(dateKey) || !entry || typeof entry !== "object") {
          continue;
        }
        if (!VALID_MOODS.has(entry.mood)) {
          continue;
        }
        const note = typeof entry.note === "string"
          ? entry.note.trim().slice(0, MAX_NOTE_LENGTH)
          : "";
        const updatedAt = typeof entry.updatedAt === "string" ? entry.updatedAt : "";
        cleanEntries[dateKey] = { mood: entry.mood, note, updatedAt };
      }
      return cleanEntries;
    } catch {
      return {};
    }
  }

  function saveEntries(entries) {
    try {
      localStorage.setItem(ENTRIES_STORAGE_KEY, JSON.stringify(entries));
      return true;
    } catch {
      return false;
    }
  }

  function loadTheme() {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  }

  function applyTheme(theme) {
    const nextTheme = theme === "dark" ? "dark" : "light";
    dom.root.setAttribute("data-theme", nextTheme);
    const isDark = nextTheme === "dark";
    dom.themeToggleBtn.setAttribute("aria-pressed", String(isDark));
    dom.themeToggleBtn.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
    dom.themeLabel.textContent = isDark ? "Light" : "Dark";
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage write errors for theme preference.
    }
  }

  function getMonthEntries(year, monthIndex) {
    const prefix = buildDateKey(year, monthIndex, 1).slice(0, 8);
    return Object.entries(state.entries)
      .filter(([dateKey]) => dateKey.startsWith(prefix))
      .sort(([dateA], [dateB]) => dateB.localeCompare(dateA));
  }

  function calculateCurrentStreak() {
    const cursor = new Date();
    let key = formatLocalDateKey(cursor);
    // Start from yesterday if today has not been logged yet so an active streak remains visible.
    if (!state.entries[key]) {
      cursor.setDate(cursor.getDate() - 1);
      key = formatLocalDateKey(cursor);
    }
    let streak = 0;
    while (state.entries[key]) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
      key = formatLocalDateKey(cursor);
    }
    return streak;
  }

  function showStatus(message, isError = false) {
    if (state.statusTimerId !== null) {
      window.clearTimeout(state.statusTimerId);
      state.statusTimerId = null;
    }
    dom.statusMessage.textContent = message;
    dom.statusMessage.classList.remove("is-visible", "is-error");
    dom.statusMessage.classList.add(isError ? "is-error" : "is-visible");

    state.statusTimerId = window.setTimeout(() => {
      dom.statusMessage.textContent = "";
      dom.statusMessage.classList.remove("is-visible", "is-error");
      state.statusTimerId = null;
    }, STATUS_TIMEOUT_MS);
  }

  function showError(element, message) {
    element.textContent = message;
    element.hidden = false;
  }

  function clearError(element) {
    element.textContent = "";
    element.hidden = true;
  }

  function setSelectedMood(moodId) {
    state.selectedMood = VALID_MOODS.has(moodId) ? moodId : "";
    dom.moodButtons.forEach((button) => {
      const pressed = button.dataset.mood === state.selectedMood;
      button.setAttribute("aria-pressed", String(pressed));
    });
    if (state.selectedMood) {
      clearError(dom.moodError);
    }
  }

  function updateNoteCounter() {
    dom.noteCounter.textContent = `${dom.entryNoteInput.value.length} / ${MAX_NOTE_LENGTH}`;
  }

  function formatTimestamp(isoString) {
    if (!isoString) {
      return "";
    }
    const parsed = new Date(isoString);
    if (Number.isNaN(parsed.getTime())) {
      return "";
    }
    return parsed.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function syncSidePanel(dateKey) {
    state.selectedDate = dateKey;
    dom.entryDateInput.value = dateKey;
    clearError(dom.dateError);
    clearError(dom.moodError);

    const existing = state.entries[dateKey];
    if (existing) {
      setSelectedMood(existing.mood);
      dom.entryNoteInput.value = existing.note;
      dom.entryStateBadge.hidden = false;
      dom.saveEntryBtn.textContent = "Update Entry";
      dom.deleteEntryBtn.hidden = false;
      const formattedTime = formatTimestamp(existing.updatedAt);
      if (formattedTime) {
        dom.entryUpdatedAt.textContent = `Last updated: ${formattedTime}`;
        dom.entryUpdatedAt.hidden = false;
      } else {
        dom.entryUpdatedAt.hidden = true;
      }
    } else {
      setSelectedMood("");
      dom.entryNoteInput.value = "";
      dom.entryStateBadge.hidden = true;
      dom.saveEntryBtn.textContent = "Save Entry";
      dom.deleteEntryBtn.hidden = true;
      dom.entryUpdatedAt.hidden = true;
    }
    updateNoteCounter();
  }

  function renderLegend() {
    dom.legendButtons.forEach((button) => {
      const isActive = button.dataset.mood === state.activeFilter;
      button.setAttribute("aria-pressed", String(isActive));
    });
  }

  function renderCalendar() {
    const year = state.displayedYear;
    const monthIndex = state.displayedMonth;
    const todayKey = getTodayKey();

    dom.calendarHeading.textContent = `${MONTH_NAMES[monthIndex]} ${year}`;

    const firstWeekday = new Date(year, monthIndex, 1).getDay();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const trailingBlanks = (7 - ((firstWeekday + daysInMonth) % 7)) % 7;
    const fragment = document.createDocumentFragment();

    const makeBlank = () => {
      const blank = document.createElement("span");
      blank.className = "calendar-blank";
      blank.setAttribute("aria-hidden", "true");
      return blank;
    };

    for (let i = 0; i < firstWeekday; i += 1) {
      fragment.appendChild(makeBlank());
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateKey = buildDateKey(year, monthIndex, day);
      const entry = state.entries[dateKey];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "calendar-day";
      button.dataset.date = dateKey;

      const dayNumber = document.createElement("span");
      dayNumber.textContent = String(day);
      button.appendChild(dayNumber);

      if (dateKey === todayKey) {
        button.classList.add("is-today");
      }
      if (dateKey === state.selectedDate) {
        button.classList.add("is-selected");
      }

      const readable = formatReadableDate(dateKey);
      if (entry) {
        button.dataset.mood = entry.mood;
        if (entry.note) {
          const dot = document.createElement("span");
          dot.className = "note-dot";
          dot.setAttribute("aria-hidden", "true");
          button.appendChild(dot);
        }
        if (state.activeFilter && entry.mood !== state.activeFilter) {
          button.classList.add("is-filtered-out");
        }
        const noteLabel = entry.note ? ", has note" : "";
        button.setAttribute("aria-label", `${readable}, ${getMoodLabel(entry.mood)}${noteLabel}`);
      } else {
        if (state.activeFilter) {
          button.classList.add("is-filtered-out");
        }
        button.setAttribute("aria-label", `${readable}, no entry`);
      }

      if (dateKey > todayKey) {
        button.disabled = true;
      }

      fragment.appendChild(button);
    }

    for (let i = 0; i < trailingBlanks; i += 1) {
      fragment.appendChild(makeBlank());
    }

    dom.calendarGrid.replaceChildren(fragment);
  }

  function renderInsights(monthEntries) {
    const year = state.displayedYear;
    const monthIndex = state.displayedMonth;
    dom.insightsMonthLabel.textContent = `${MONTH_NAMES[monthIndex]} ${year}`;

    const total = monthEntries.length;
    dom.statTotalEntries.textContent = String(total);

    const streak = calculateCurrentStreak();
    dom.statStreak.textContent = `${streak} ${streak === 1 ? "day" : "days"}`;

    const counts = new Map(MOODS.map((mood) => [mood.id, 0]));
    monthEntries.forEach(([, entry]) => {
      counts.set(entry.mood, (counts.get(entry.mood) || 0) + 1);
    });

    const maxCount = Math.max(...counts.values());
    if (maxCount === 0) {
      dom.statDominantMood.textContent = "None yet";
    } else {
      const topMoods = MOODS
        .filter((mood) => counts.get(mood.id) === maxCount)
        .map((mood) => mood.label);
      dom.statDominantMood.textContent = topMoods.join(", ");
    }

    const barFragment = document.createDocumentFragment();
    const listFragment = document.createDocumentFragment();

    MOODS.forEach((mood) => {
      const count = counts.get(mood.id) || 0;
      const percent = total > 0 ? Math.round((count / total) * 100) : 0;

      if (count > 0) {
        const segment = document.createElement("span");
        segment.className = "bar-segment";
        segment.dataset.mood = mood.id;
        segment.style.flexBasis = `${(count / total) * 100}%`;
        segment.title = `${mood.label}: ${percent}% (${count})`;
        barFragment.appendChild(segment);
      }

      const item = document.createElement("li");
      item.className = "distribution-item";

      const labelWrap = document.createElement("span");
      labelWrap.className = "distribution-label";

      const swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.dataset.mood = mood.id;
      swatch.setAttribute("aria-hidden", "true");

      const name = document.createElement("span");
      name.textContent = mood.label;

      const value = document.createElement("span");
      value.className = "distribution-value";
      value.textContent = `${percent}% (${count})`;

      labelWrap.append(swatch, name);
      item.append(labelWrap, value);
      listFragment.appendChild(item);
    });

    dom.distributionBar.replaceChildren(barFragment);
    dom.distributionList.replaceChildren(listFragment);
  }

  function renderNotesFeed(monthEntries) {
    if (monthEntries.length === 0) {
      dom.notesEmpty.hidden = false;
      dom.notesFeed.replaceChildren();
      return;
    }

    dom.notesEmpty.hidden = true;
    const fragment = document.createDocumentFragment();

    monthEntries.forEach(([dateKey, entry]) => {
      const readableDate = formatReadableDate(dateKey);
      const item = document.createElement("li");
      item.className = "note-feed-item";

      const body = document.createElement("div");
      body.className = "note-feed-body";

      const meta = document.createElement("div");
      meta.className = "note-feed-meta";

      const dateLabel = document.createElement("span");
      dateLabel.className = "note-feed-date";
      dateLabel.textContent = readableDate;

      const pill = document.createElement("span");
      pill.className = "mood-pill";
      pill.dataset.mood = entry.mood;
      pill.textContent = getMoodLabel(entry.mood);

      meta.append(dateLabel, pill);

      const noteText = document.createElement("p");
      noteText.className = "note-feed-text";
      if (entry.note) {
        noteText.textContent = entry.note;
      } else {
        noteText.textContent = "No note recorded.";
        noteText.classList.add("is-empty");
      }

      body.append(meta, noteText);

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "secondary-btn";
      openBtn.dataset.date = dateKey;
      openBtn.textContent = "View / Edit";
      openBtn.setAttribute("aria-label", `View or edit entry for ${readableDate}`);

      item.append(body, openBtn);
      fragment.appendChild(item);
    });

    dom.notesFeed.replaceChildren(fragment);
  }

  function renderAll() {
    const monthEntries = getMonthEntries(state.displayedYear, state.displayedMonth);
    renderLegend();
    renderCalendar();
    renderInsights(monthEntries);
    renderNotesFeed(monthEntries);
  }

  function focusSidePanel() {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    dom.logPanel.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
    if (dom.moodButtons.length > 0) {
      dom.moodButtons[0].focus({ preventScroll: true });
    }
  }

  function handleFormSubmit(event) {
    event.preventDefault();

    const todayKey = getTodayKey();
    dom.entryDateInput.max = todayKey;
    const selectedDate = dom.entryDateInput.value;
    let hasError = false;

    if (!parseDateKey(selectedDate)) {
      showError(dom.dateError, "Please choose a valid date.");
      hasError = true;
    } else if (selectedDate > todayKey) {
      showError(dom.dateError, "Future dates cannot be logged.");
      hasError = true;
    } else {
      clearError(dom.dateError);
    }

    if (!state.selectedMood) {
      showError(dom.moodError, "Please select a mood level.");
      hasError = true;
    } else {
      clearError(dom.moodError);
    }

    if (hasError) {
      return;
    }

    const isUpdate = Boolean(state.entries[selectedDate]);
    const nextEntries = {
      ...state.entries,
      [selectedDate]: {
        mood: state.selectedMood,
        note: dom.entryNoteInput.value.trim().slice(0, MAX_NOTE_LENGTH),
        updatedAt: new Date().toISOString()
      }
    };

    if (!saveEntries(nextEntries)) {
      showStatus("Unable to save to browser storage.", true);
      return;
    }

    state.entries = nextEntries;
    const parsed = parseDateKey(selectedDate);
    if (parsed) {
      state.displayedYear = parsed.year;
      state.displayedMonth = parsed.monthIndex;
    }

    syncSidePanel(selectedDate);
    renderAll();
    showStatus(isUpdate ? "Entry updated." : "Mood logged.");
  }

  function handleDateInputChange() {
    const todayKey = getTodayKey();
    dom.entryDateInput.max = todayKey;
    const selectedDate = dom.entryDateInput.value;

    if (!parseDateKey(selectedDate)) {
      showError(dom.dateError, "Please enter a valid date.");
      return;
    }
    if (selectedDate > todayKey) {
      showError(dom.dateError, "Future dates cannot be logged.");
      return;
    }

    const parsed = parseDateKey(selectedDate);
    state.displayedYear = parsed.year;
    state.displayedMonth = parsed.monthIndex;
    syncSidePanel(selectedDate);
    renderAll();
  }

  function changeMonth(delta) {
    let nextMonth = state.displayedMonth + delta;
    let nextYear = state.displayedYear;

    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }

    state.displayedYear = nextYear;
    state.displayedMonth = nextMonth;
    renderAll();
  }

  function jumpToToday() {
    const now = new Date();
    const todayKey = formatLocalDateKey(now);
    state.displayedYear = now.getFullYear();
    state.displayedMonth = now.getMonth();
    syncSidePanel(todayKey);
    renderAll();
  }

  function openConfirmModal({ title, message, confirmText, trigger, onConfirm }) {
    state.lastFocusedElement = trigger;
    state.pendingConfirmAction = onConfirm;
    dom.modalTitle.textContent = title;
    dom.modalMessage.textContent = message;
    dom.modalConfirmBtn.textContent = confirmText;
    dom.confirmModal.showModal();
  }

  function closeConfirmModal() {
    const trigger = state.lastFocusedElement;
    state.pendingConfirmAction = null;
    state.lastFocusedElement = null;
    if (dom.confirmModal.open) {
      dom.confirmModal.close();
    }
    if (trigger && trigger.isConnected) {
      trigger.focus();
    }
  }

  function loadSampleData() {
    const year = state.displayedYear;
    const monthIndex = state.displayedMonth;
    const todayKey = getTodayKey();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const sampleTemplates = [
      { mood: "good", note: "Steady focus during morning lectures." },
      { mood: "radiant", note: "Finished prototype ahead of schedule and went for a run." },
      { mood: "neutral", note: "Quiet routine day catching up on reading." },
      { mood: "stressed", note: "Tight lab deadline kept me busy all afternoon." },
      { mood: "good", note: "Group study session cleared up tricky concepts." },
      { mood: "low", note: "Slept poorly and felt drained by evening." },
      { mood: "radiant", note: "Great feedback from mentor and relaxed evening walk." },
      { mood: "neutral", note: "Average day, wrapped up weekly chores." },
      { mood: "good", note: "Enjoyed cooking dinner and listening to music." }
    ];

    const nextEntries = { ...state.entries };
    let addedCount = 0;

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateKey = buildDateKey(year, monthIndex, day);
      if (dateKey > todayKey) {
        break;
      }
      // Leave a few gaps in sample data so streak and empty cells look realistic.
      if (day % 4 === 0) {
        continue;
      }
      const template = sampleTemplates[(day - 1) % sampleTemplates.length];
      nextEntries[dateKey] = {
        mood: template.mood,
        note: template.note,
        updatedAt: new Date().toISOString()
      };
      addedCount += 1;
    }

    if (addedCount === 0) {
      showStatus("No past dates in this month to populate.", true);
      return;
    }

    if (!saveEntries(nextEntries)) {
      showStatus("Unable to store sample data.", true);
      return;
    }

    state.entries = nextEntries;
    syncSidePanel(state.selectedDate);
    renderAll();
    showStatus(`Loaded ${addedCount} sample entries for ${MONTH_NAMES[monthIndex]}.`);
  }

  function exportEntriesAsJson() {
    const count = Object.keys(state.entries).length;
    if (count === 0) {
      showStatus("No entries to export yet.", true);
      return;
    }
    const blob = new Blob([JSON.stringify(state.entries, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `moodboard-export-${getTodayKey()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showStatus("Exported entries as JSON.");
  }

  function bindEvents() {
    dom.themeToggleBtn.addEventListener("click", () => {
      const current = dom.root.getAttribute("data-theme");
      applyTheme(current === "dark" ? "light" : "dark");
    });

    dom.sampleDataBtn.addEventListener("click", loadSampleData);
    dom.exportJsonBtn.addEventListener("click", exportEntriesAsJson);

    dom.clearDataBtn.addEventListener("click", () => {
      if (Object.keys(state.entries).length === 0) {
        showStatus("There are no saved entries to clear.", true);
        return;
      }
      openConfirmModal({
        title: "Clear all data?",
        message: "This will permanently remove all saved mood entries from this browser.",
        confirmText: "Clear All",
        trigger: dom.clearDataBtn,
        onConfirm: () => {
          state.entries = {};
          saveEntries({});
          syncSidePanel(state.selectedDate);
          renderAll();
          showStatus("All entries cleared.");
        }
      });
    });

    dom.prevMonthBtn.addEventListener("click", () => changeMonth(-1));
    dom.nextMonthBtn.addEventListener("click", () => changeMonth(1));
    dom.todayBtn.addEventListener("click", jumpToToday);

    dom.legendList.addEventListener("click", (event) => {
      const btn = event.target.closest(".legend-btn");
      if (!btn) {
        return;
      }
      const moodId = btn.dataset.mood;
      state.activeFilter = state.activeFilter === moodId ? "" : moodId;
      renderLegend();
      renderCalendar();
    });

    dom.calendarGrid.addEventListener("click", (event) => {
      const dayBtn = event.target.closest(".calendar-day");
      if (!dayBtn || dayBtn.disabled) {
        return;
      }
      const dateKey = dayBtn.dataset.date;
      if (!dateKey || dateKey > getTodayKey()) {
        return;
      }
      syncSidePanel(dateKey);
      renderCalendar();
      focusSidePanel();
    });

    dom.notesFeed.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-date]");
      if (!btn) {
        return;
      }
      const dateKey = btn.dataset.date;
      syncSidePanel(dateKey);
      renderCalendar();
      focusSidePanel();
    });

    dom.moodSelector.addEventListener("click", (event) => {
      const btn = event.target.closest(".mood-option");
      if (!btn) {
        return;
      }
      setSelectedMood(btn.dataset.mood);
    });

    dom.entryDateInput.addEventListener("change", handleDateInputChange);
    dom.entryNoteInput.addEventListener("input", updateNoteCounter);
    dom.moodForm.addEventListener("submit", handleFormSubmit);

    dom.deleteEntryBtn.addEventListener("click", () => {
      const dateKey = state.selectedDate;
      if (!state.entries[dateKey]) {
        return;
      }
      openConfirmModal({
        title: "Delete this entry?",
        message: `Remove your mood entry for ${formatReadableDate(dateKey)}?`,
        confirmText: "Delete",
        trigger: dom.deleteEntryBtn,
        onConfirm: () => {
          const nextEntries = { ...state.entries };
          delete nextEntries[dateKey];
          if (!saveEntries(nextEntries)) {
            showStatus("Unable to update browser storage.", true);
            return;
          }
          state.entries = nextEntries;
          syncSidePanel(dateKey);
          renderAll();
          showStatus("Entry deleted.");
        }
      });
    });

    dom.modalCancelBtn.addEventListener("click", closeConfirmModal);
    dom.confirmModal.addEventListener("cancel", (event) => {
      event.preventDefault();
      closeConfirmModal();
    });
    dom.modalConfirmBtn.addEventListener("click", () => {
      const action = state.pendingConfirmAction;
      closeConfirmModal();
      if (typeof action === "function") {
        action();
      }
    });
  }

  function init() {
    applyTheme(loadTheme());
    const todayKey = getTodayKey();
    dom.entryDateInput.max = todayKey;
    syncSidePanel(todayKey);
    renderAll();
    bindEvents();
  }

  init();
})();
