/* =========================================================
   SLEEP MAXXING — calculator + canvas wallpaper
   ========================================================= */
(() => {
  "use strict";

  const CYCLE_MINUTES = 90;
  const SLEEP_LATENCY = 15;
  const CAFFEINE_HALF_LIFE = 5;
  const CAFFEINE_THRESHOLD = 50;
  const METER_MAX = 200;

  const CYCLE_OPTIONS = [
    { cycles: 6, label: "Full reset" },
    { cycles: 5, label: "The sweet spot" },
    { cycles: 4, label: "Minimum viable" },
  ];

  const state = {
    mode: "wake",
    wake: "07:00",
    caffeineTime: "16:00",
    dose: 160,
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const el = {
    wakeInput: $("#wakeTime"),
    wakeLabel: $("#wakeLabel"),
    wakeBadge: $("#wakeBadge"),
    nowDisplay: $("#nowDisplay"),
    nowDisplayTime: $("#nowDisplayTime"),
    quickRow: $("#quickRow"),
    nowReadout: $("#nowReadout"),
    nowReadoutText: $("#nowReadoutText"),
    refreshNow: $("#refreshNow"),
    caffeineInput: $("#caffeineTime"),
    doseSelect: $("#caffeineDose"),
    doseBadge: $("#doseBadge"),
    doseHint: $("#doseHint"),
    planDate: $("#planDate"),
    resultsKicker: $("#resultsKicker"),
    resultsNote: $("#resultsNote"),
    planAlert: $("#planAlert"),
    cycleList: $("#cycleList"),
    caffeinePanel: $("#caffeinePanel"),
    caffeineTitle: $("#caffeineTitle"),
    caffeineDesc: $("#caffeineDesc"),
    caffeinePill: $("#caffeinePill"),
    meterFill: $("#meterFill"),
    caffeineNow: $("#caffeineNow"),
    caffeineCutoff: $("#caffeineCutoff"),
    caffeineAtBed: $("#caffeineAtBed"),
    wallpaperCanvas: $("#wallpaperPreview"),
    phonePreview: $("#phonePreview"),
    openWallpaper: $("#openWallpaper"),
    copyCaption: $("#copyCaption"),
    modal: $("#wallpaperModal"),
    closeModal: $("#closeModal"),
    wallpaperImage: $("#wallpaperImage"),
    downloadWallpaper: $("#downloadWallpaper"),
    shareWallpaper: $("#shareWallpaper"),
    copyCaptionModal: $("#copyCaptionModal"),
    toast: $("#toast"),
    year: $("#year"),
  };

  const ctx = el.wallpaperCanvas.getContext("2d");
  const W = el.wallpaperCanvas.width;
  const H = el.wallpaperCanvas.height;
  const PAD = 96;

  const CANVAS_SANS = '"DM Sans", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
  const CANVAS_SERIF = '"Instrument Serif", Georgia, "Times New Roman", serif';
  const CANVAS_TEXT = "#f2efe7";
  const CANVAS_MUTED = "rgba(242, 239, 231, 0.52)";
  const CANVAS_DIM = "rgba(242, 239, 231, 0.29)";
  const CANVAS_LIME = "#d8ff5f";
  const CANVAS_CORAL = "#ff8377";
  const CANVAS_LINE = "rgba(255, 255, 255, 0.085)";

  let modalLastFocus = null;
  let toastTimer = 0;
  let wallpaperFrame = 0;
  let lastMinuteKey = "";

  /* -------------------------------------------------------
     Time & number helpers
     ------------------------------------------------------- */
  function parseTime(value, fallback = 7 * 60) {
    if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) return fallback;
    const [hours, minutes] = value.split(":").map(Number);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return fallback;
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return fallback;
    return hours * 60 + minutes;
  }

  function isValidTime(value) {
    return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  }

  function minutesToInput(minutes) {
    const h = Math.floor(minutes / 60) % 24;
    const m = Math.round(minutes % 60);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  function atTime(base, minutes) {
    const date = new Date(base);
    date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    return date;
  }

  function addMinutes(date, minutes) {
    return new Date(date.getTime() + minutes * 60_000);
  }

  function roundMinute(date) {
    const rounded = new Date(date);
    const seconds = rounded.getSeconds();
    rounded.setSeconds(0, 0);
    if (seconds >= 30) rounded.setMinutes(rounded.getMinutes() + 1);
    return rounded;
  }

  function timeParts(date) {
    const parts = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).formatToParts(date);

    return {
      hour: parts.find((part) => part.type === "hour")?.value || "0",
      minute: parts.find((part) => part.type === "minute")?.value || "00",
      period: parts.find((part) => part.type === "dayPeriod")?.value || "",
    };
  }

  function formatTime(date) {
    const { hour, minute, period } = timeParts(date);
    return `${hour}:${minute} ${period}`;
  }

  function formatDateLong(date) {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    }).format(date);
  }

  function weekdayShort(date) {
    return new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(date).toUpperCase();
  }

  function formatDuration(minutes) {
    const wholeHours = Math.floor(minutes / 60);
    const remainder = Math.round(minutes % 60);
    return remainder === 0 ? `${wholeHours}h` : `${wholeHours}h ${remainder}m`;
  }

  function formatDelta(minutes) {
    const rounded = Math.max(0, Math.round(minutes));
    if (rounded < 1) return "under a minute";
    const hours = Math.floor(rounded / 60);
    const remainder = rounded % 60;
    if (hours === 0) return `${remainder}m`;
    return remainder === 0 ? `${hours}h` : `${hours}h ${remainder}m`;
  }

  function dateKey(date) {
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  }

  function defaultCaffeineTime(now) {
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    if (nowMinutes >= 16 * 60) return "16:00";
    const earlier = Math.max(0, nowMinutes - 60);
    return minutesToInput(Math.floor(earlier / 15) * 15);
  }

  /* -------------------------------------------------------
     Caffeine math
     ------------------------------------------------------- */
  function caffeineAt(dose, intakeDate, targetDate) {
    if (dose <= 0) return 0;
    const hours = Math.max(0, (targetDate.getTime() - intakeDate.getTime()) / 3_600_000);
    return dose * Math.pow(0.5, hours / CAFFEINE_HALF_LIFE);
  }

  function mgText(value) {
    if (value <= 0) return "0 mg";
    if (value < 1) return "<1 mg";
    return `${Math.round(value)} mg`;
  }

  function mgApprox(value) {
    if (value <= 1) return mgText(value);
    return `~${mgText(value)}`;
  }

  /* -------------------------------------------------------
     Build the whole plan
     ------------------------------------------------------- */
  function buildPlan() {
    const now = new Date();
    const wakeMinutes = parseTime(state.wake);
    const caffeineMinutes = parseTime(state.caffeineTime, 16 * 60);
    const dose = Number(state.dose) || 0;

    let wakeDate = atTime(now, wakeMinutes);
    // A wake-up less than three hours away belongs to the next night, not
    // to a planning session for tonight.
    if (wakeDate.getTime() < now.getTime() + 3 * 60 * 60_000) {
      wakeDate = addMinutes(wakeDate, 24 * 60);
    }

    let intakeDate = atTime(now, caffeineMinutes);
    if (intakeDate.getTime() > now.getTime()) {
      intakeDate = addMinutes(intakeDate, -24 * 60);
    }

    const items = CYCLE_OPTIONS.map((option) => {
      let bed;
      let wake;

      if (state.mode === "wake") {
        wake = wakeDate;
        bed = addMinutes(wake, -(option.cycles * CYCLE_MINUTES + SLEEP_LATENCY));
      } else {
        bed = new Date(now);
        wake = addMinutes(now, option.cycles * CYCLE_MINUTES + SLEEP_LATENCY);
      }

      return {
        ...option,
        bed,
        wake,
        passed: state.mode === "wake" && bed.getTime() < now.getTime() - 60_000,
      };
    });

    const prime = items.find((item) => item.cycles === 5);
    const floor = items.find((item) => item.cycles === 4);
    const best = state.mode === "wake" && prime.passed ? floor : prime;
    const allPassed = state.mode === "wake" && items.every((item) => item.passed);
    const targetIsNow = state.mode === "now" || best.passed;
    const target = targetIsNow ? now : best.bed;

    const currentMg = caffeineAt(dose, intakeDate, now);
    const targetMg = caffeineAt(dose, intakeDate, target);
    const cutoff =
      dose > CAFFEINE_THRESHOLD
        ? addMinutes(
            target,
            -(CAFFEINE_HALF_LIFE * Math.log2(dose / CAFFEINE_THRESHOLD) * 60)
          )
        : null;

    const lateMinutes = cutoff ? (intakeDate.getTime() - cutoff.getTime()) / 60_000 : null;
    const earlyMinutes = cutoff ? (cutoff.getTime() - intakeDate.getTime()) / 60_000 : null;
    const mainTime = targetIsNow ? now : best.bed;
    const mainCycles = best.passed ? null : best.cycles;

    const mainLabel =
      state.mode === "now" ? "LIGHTS OUT" : best.passed ? "GET IN BED NOW" : "IN BED BY";

    let mainSub = "EVERY MINUTE COUNTS";
    if (mainCycles) {
      mainSub =
        state.mode === "now"
          ? `${mainCycles} CYCLES · WAKE ${formatTime(best.wake).toUpperCase()}`
          : `${mainCycles} CYCLES · ${formatDuration(
              mainCycles * CYCLE_MINUTES
            ).toUpperCase()} ASLEEP`;
    }

    return {
      now,
      wakeDate,
      wakeMinutes,
      caffeineMinutes,
      intakeDate,
      items,
      prime,
      floor,
      best,
      allPassed,
      target,
      targetIsNow,
      currentMg,
      targetMg,
      cutoff: cutoff ? roundMinute(cutoff) : null,
      cutoffExact: cutoff,
      lateMinutes,
      earlyMinutes,
      dose,
      status: dose === 0 ? "free" : targetMg > CAFFEINE_THRESHOLD ? "warn" : "ok",
      mainTime,
      mainLabel,
      mainCycles,
      mainSub,
      wakeMain: state.mode === "now" ? best.wake : wakeDate,
    };
  }

  /* -------------------------------------------------------
     Rendering
     ------------------------------------------------------- */
  function syncModeUI() {
    const isNow = state.mode === "now";
    document.body.classList.toggle("is-now-mode", isNow);

    $$(".mode-btn").forEach((button) => {
      const active = button.dataset.mode === state.mode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    el.wakeLabel.textContent = isNow ? "Lights out" : "Tomorrow's wake-up";
    el.wakeBadge.textContent = isNow ? "LIVE" : "ALARM";
    el.nowDisplay.setAttribute("aria-hidden", String(!isNow));

    if (isNow) {
      el.nowReadout.hidden = false;
    } else {
      el.nowReadout.hidden = true;
    }
  }

  function syncQuickChips() {
    $$(".quick-chip", el.quickRow).forEach((chip) => {
      chip.classList.toggle("is-active", chip.dataset.time === state.wake);
    });
  }

  function updateDoseUI() {
    const dose = Number(state.dose) || 0;
    el.doseBadge.textContent = `${dose} MG`;

    const hints = {
      160: "≈ 5 h half-life · 80 mg left after 5 h",
      95: "≈ 5 h half-life · 48 mg left after 5 h",
      40: "Below the 50 mg line on its own",
      0: "No caffeine to metabolize tonight",
    };

    el.doseHint.textContent = hints[dose] || "≈ 5 h half-life in a typical adult";
  }

  function updateNowDisplay(now) {
    const parts = timeParts(now);
    el.nowDisplayTime.innerHTML = `${parts.hour}:${parts.minute}<span>${parts.period}</span>`;
    el.nowReadoutText.textContent = `Live · ${formatTime(now)}`;
  }

  function cycleCard(item, plan) {
    const isBest = item.cycles === plan.best.cycles && !plan.best.passed;
    const time = state.mode === "wake" ? item.bed : item.wake;
    const parts = timeParts(time);
    const mg = caffeineAt(plan.dose, plan.intakeDate, item.bed);
    const sub =
      state.mode === "wake"
        ? `Asleep by ${formatTime(addMinutes(item.bed, SLEEP_LATENCY))}`
        : `Wake up ${weekdayShort(item.wake)}`;

    let badge = "";
    if (isBest) {
      badge = `<span class="cycle-badge">${
        state.mode === "now" ? "BEST WAKE-UP" : "BEST TONIGHT"
      }</span>`;
    } else if (item.passed) {
      badge = '<span class="cycle-badge is-muted">PASSED</span>';
    }

    const statTwo =
      state.mode === "wake"
        ? `<div><strong>${mgApprox(mg)}</strong><span>caffeine</span></div>`
        : `<div><strong>${weekdayShort(item.wake)}</strong><span>wake day</span></div>`;

    return `
      <div class="cycle-card${isBest ? " is-primary" : ""}${item.passed ? " is-passed" : ""}">
        <div class="cycle-count"><strong>${item.cycles}</strong><span>cycles</span></div>
        <div class="cycle-info">
          <div class="cycle-kicker"><span>${item.label}</span>${badge}</div>
          <div class="cycle-time">${parts.hour}:${parts.minute}<small>${parts.period}</small></div>
          <div class="cycle-sub">${sub}</div>
        </div>
        <div class="cycle-stats">
          <div><strong>${formatDuration(item.cycles * CYCLE_MINUTES)}</strong><span>asleep</span></div>
          ${statTwo}
        </div>
      </div>
    `;
  }

  function renderPlan(plan) {
    updateNowDisplay(plan.now);
    syncModeUI();

    const isNow = state.mode === "now";

    el.planDate.textContent = isNow
      ? `Lights out now · ${formatTime(plan.now)}`
      : `For ${formatDateLong(plan.wakeDate)}`;

    el.resultsKicker.textContent = isNow ? "YOUR WAKE-UP OPTIONS" : "YOUR THREE WINDOWS";
    el.resultsNote.textContent = isNow ? "Wake up at" : "In bed by";

    if (state.mode === "wake" && plan.allPassed) {
      el.planAlert.hidden = false;
      el.planAlert.className = "plan-alert is-urgent";
      el.planAlert.textContent = `Every full-cycle window for a ${formatTime(
        plan.wakeDate
      )} wake-up has passed. Get in bed now, or move your alarm later.`;
    } else if (state.mode === "wake" && plan.best.cycles === 4) {
      el.planAlert.hidden = false;
      el.planAlert.className = "plan-alert";
      el.planAlert.textContent =
        "The 7.5-hour window has passed. The 4-cycle minimum is still available — aim for 5+ cycles tomorrow.";
    } else {
      el.planAlert.hidden = true;
      el.planAlert.textContent = "";
    }

    el.cycleList.innerHTML = plan.items.map((item) => cycleCard(item, plan)).join("");
    renderCaffeine(plan);
  }

  function renderCaffeine(plan) {
    const panel = el.caffeinePanel;
    panel.classList.remove("is-warn", "is-ok", "is-free");
    panel.classList.add(`is-${plan.status}`);

    const targetPhrase = plan.targetIsNow ? "right now" : `at ${formatTime(plan.target)}`;
    const cutoffText = plan.cutoff
      ? formatTime(plan.cutoff)
      : plan.dose > 0
        ? "None needed"
        : "—";

    let title;
    let description;

    if (plan.dose === 0) {
      title = "Caffeine-free night";
      description = "No caffeine to metabolize. Your sleep window is yours.";
    } else {
      title =
        plan.status === "warn"
          ? `${mgApprox(plan.targetMg)} caffeine ${targetPhrase}`
          : `${mgApprox(plan.targetMg)} caffeine ${targetPhrase} — under the line`;

      if (plan.status === "warn") {
        description = "That's above the 50 mg sleep threshold.";
        if (plan.cutoff) {
          if (plan.lateMinutes > 0.5) {
            description += ` Your ${formatTime(
              plan.intakeDate
            )} cup landed ${formatDelta(plan.lateMinutes)} after the ideal ${cutoffText} cutoff.`;
          } else {
            description += ` For 50 mg or less at lights-out, finish your last cup by ${cutoffText}.`;
          }
        }
        if (plan.targetIsNow) {
          description +=
            " Even getting into bed right now leaves enough caffeine to fragment deep sleep.";
        }
      } else {
        description = "Under the 50 mg line — caffeine shouldn't be what keeps you up.";
        if (plan.cutoff) {
          if (plan.earlyMinutes > 0.5) {
            description += ` Your last cup was ${formatDelta(
              plan.earlyMinutes
            )} before the ${cutoffText} cutoff.`;
          } else {
            description += ` Your cutoff for ${plan.dose} mg is ${cutoffText}.`;
          }
        } else {
          description += ` A ${plan.dose} mg serving stays under the threshold on its own.`;
        }
      }
    }

    el.caffeineTitle.textContent = title;
    el.caffeineDesc.textContent = description;
    el.caffeinePill.textContent =
      plan.status === "warn" ? "WATCH" : plan.status === "ok" ? "CLEAR" : "FREE";
    el.caffeineNow.textContent = mgApprox(plan.currentMg);
    el.caffeineCutoff.textContent = cutoffText;
    el.caffeineAtBed.textContent = mgApprox(plan.targetMg);
    el.meterFill.style.width = `${Math.min(100, (plan.targetMg / METER_MAX) * 100)}%`;
    panel.setAttribute("aria-label", `${title}. ${description}`);

    // Keep the meter's 50 mg marker aligned to the 0–200 scale (25%).
    const threshold = $(".meter-threshold", panel);
    if (threshold) threshold.style.left = `${(CAFFEINE_THRESHOLD / METER_MAX) * 100}%`;
  }

  function render() {
    const plan = buildPlan();
    renderPlan(plan);
    scheduleWallpaper(plan);
    if (state.mode === "now") {
      lastMinuteKey = minuteKey(plan.now);
    }
  }

  function minuteKey(date) {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}-${date.getHours()}-${date.getMinutes()}`;
  }

  /* -------------------------------------------------------
     Canvas wallpaper
     ------------------------------------------------------- */
  function mulberry32(seed) {
    let a = seed;
    return function random() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function roundRectPath(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function drawLine(x1, y1, x2, y2, color = CANVAS_LINE, width = 1) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  function canvasText(text, x, y, options = {}) {
    const {
      size = 24,
      weight = 500,
      color = CANVAS_TEXT,
      align = "left",
      family = CANVAS_SANS,
      spacing = 0,
      style = "normal",
    } = options;

    ctx.save();
    ctx.font = `${style} ${weight} ${size}px ${family}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = `${spacing}px`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function spacedText(text, x, y, options = {}) {
    const {
      size = 20,
      weight = 500,
      color = CANVAS_TEXT,
      align = "left",
      family = CANVAS_SANS,
      spacing = 4,
    } = options;

    ctx.save();
    ctx.font = `${weight} ${size}px ${family}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    ctx.fillStyle = color;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    const characters = Array.from(text);
    const widths = characters.map((character) => ctx.measureText(character).width);
    const total =
      widths.reduce((sum, width) => sum + width, 0) +
      spacing * Math.max(0, characters.length - 1);

    let cursor =
      align === "center" ? x - total / 2 : align === "right" ? x - total : x;

    characters.forEach((character, index) => {
      ctx.fillText(character, cursor, y);
      cursor += widths[index] + spacing;
    });

    ctx.restore();
  }

  function drawBigTime(date, x, baseline) {
    const parts = timeParts(date);
    const timeString = `${parts.hour}:${parts.minute}`;
    let size = 250;

    ctx.save();
    ctx.font = `400 ${size}px ${CANVAS_SANS}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = "-12px";

    while (
      ctx.measureText(timeString).width > W - PAD * 2 - 105 &&
      size > 135
    ) {
      size -= 5;
      ctx.font = `400 ${size}px ${CANVAS_SANS}`;
    }

    ctx.fillStyle = CANVAS_TEXT;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(timeString, x, baseline);
    const timeWidth = ctx.measureText(timeString).width;
    ctx.restore();

    canvasText(parts.period, x + timeWidth + 17, baseline, {
      size: 35,
      weight: 500,
      color: CANVAS_LIME,
      spacing: 1,
    });
  }

  function drawBackground() {
    const background = ctx.createLinearGradient(0, 0, 0, H);
    background.addColorStop(0, "#12101b");
    background.addColorStop(0.38, "#0a0910");
    background.addColorStop(1, "#050508");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, W, H);

    let glow = ctx.createRadialGradient(W * 0.18, H * 0.08, 0, W * 0.18, H * 0.08, W * 0.78);
    glow.addColorStop(0, "rgba(116, 88, 255, 0.32)");
    glow.addColorStop(0.42, "rgba(78, 55, 170, 0.09)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H * 0.7);

    glow = ctx.createRadialGradient(W * 0.9, H * 0.72, 0, W * 0.9, H * 0.72, W * 0.7);
    glow.addColorStop(0, "rgba(216, 255, 95, 0.07)");
    glow.addColorStop(0.55, "rgba(100, 230, 197, 0.025)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, H * 0.35, W, H * 0.65);

    // Faint planning grid.
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.016)";
    ctx.lineWidth = 1;
    for (let y = 180; y < H; y += 120) {
      ctx.beginPath();
      ctx.moveTo(PAD, y);
      ctx.lineTo(W - PAD, y);
      ctx.stroke();
    }
    ctx.restore();

    // Stars.
    const starRandom = mulberry32(19);
    for (let i = 0; i < 120; i += 1) {
      const x = starRandom() * W;
      const y = starRandom() * H * 0.72;
      const radius = starRandom() * 1.7 + 0.35;
      const alpha = starRandom() * 0.42 + 0.05;
      ctx.beginPath();
      ctx.fillStyle = `rgba(242, 239, 231, ${alpha})`;
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // A few brighter accents.
    const accents = [
      [W * 0.17, 390, 2.4],
      [W * 0.63, 250, 1.7],
      [W * 0.9, 610, 2],
    ];
    accents.forEach(([x, y, radius]) => {
      ctx.beginPath();
      ctx.fillStyle = "rgba(216, 255, 95, 0.55)";
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    });

    // Grain.
    const grainRandom = mulberry32(71);
    for (let i = 0; i < 2800; i += 1) {
      const x = grainRandom() * W;
      const y = grainRandom() * H;
      ctx.fillStyle = `rgba(255, 255, 255, ${grainRandom() * 0.033})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  function drawOrbit() {
    const cx = W * 0.81;
    const cy = 405;
    const radius = 245;

    ctx.save();
    ctx.strokeStyle = "rgba(216, 255, 95, 0.17)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, Math.PI * 0.23, Math.PI * 1.15);
    ctx.stroke();

    ctx.strokeStyle = "rgba(242, 239, 231, 0.055)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 68, Math.PI * 0.38, Math.PI * 0.98);
    ctx.stroke();

    const dotAngle = Math.PI * 0.92;
    ctx.beginPath();
    ctx.fillStyle = "rgba(216, 255, 95, 0.85)";
    ctx.arc(
      cx + Math.cos(dotAngle) * radius,
      cy + Math.sin(dotAngle) * radius,
      5,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
  }

  function drawWallpaper(plan) {
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawBackground();
    drawOrbit();

    const dateParts = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).formatToParts(plan.now);
    const month = (dateParts.find((part) => part.type === "month")?.value || "").toUpperCase();
    const day = dateParts.find((part) => part.type === "day")?.value || "";
    const year = dateParts.find((part) => part.type === "year")?.value || "";

    // Brand / date.
    ctx.save();
    ctx.strokeStyle = "rgba(216, 255, 95, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(PAD + 10, 158, 7, -Math.PI * 0.45, Math.PI * 1.2);
    ctx.stroke();
    ctx.restore();

    spacedText("SLEEPMAXXING", PAD + 24, 166, {
      size: 21,
      weight: 600,
      spacing: 6.5,
      color: "rgba(242, 239, 231, 0.82)",
    });

    spacedText(`${month} ${day} / ${year}`, W - PAD, 166, {
      size: 14,
      weight: 500,
      spacing: 4,
      color: "rgba(242, 239, 231, 0.4)",
      align: "right",
    });

    drawLine(PAD, 218, W - PAD, 218, "rgba(255, 255, 255, 0.1)", 1);

    // Main plan.
    spacedText("YOUR SLEEP PLAN", PAD, 700, {
      size: 17,
      weight: 600,
      spacing: 5.5,
      color: CANVAS_LIME,
    });

    spacedText(plan.mainLabel, PAD, 775, {
      size: 23,
      weight: 500,
      spacing: 6,
      color: CANVAS_MUTED,
    });

    drawBigTime(plan.mainTime, PAD, 963);

    spacedText(plan.mainSub, PAD, 1030, {
      size: 19,
      weight: 500,
      spacing: 3.5,
      color: CANVAS_MUTED,
    });

    drawLine(PAD, 1090, W - PAD, 1090, CANVAS_LINE, 1);

    // Wake / caffeine numbers.
    spacedText("WAKE UP", PAD, 1173, {
      size: 15,
      weight: 600,
      spacing: 4.5,
      color: CANVAS_DIM,
    });

    const wakeText = formatTime(plan.wakeMain);
    canvasText(wakeText, PAD, 1249, {
      size: 56,
      weight: 400,
      spacing: -1.5,
      color: CANVAS_TEXT,
    });

    const cutoffLabelX = W * 0.555;
    spacedText("CAFFEINE CUTOFF", cutoffLabelX, 1173, {
      size: 15,
      weight: 600,
      spacing: 4.5,
      color: CANVAS_DIM,
    });

    let cutoffValue = "NONE NEEDED";
    if (plan.dose === 0) cutoffValue = "CAFFEINE-FREE";
    else if (plan.cutoff) cutoffValue = formatTime(plan.cutoff);

    canvasText(cutoffValue, cutoffLabelX, 1249, {
      size: 52,
      weight: 400,
      spacing: -1.5,
      color: plan.status === "warn" ? CANVAS_CORAL : CANVAS_TEXT,
    });

    drawLine(W * 0.515, 1135, W * 0.515, 1290, "rgba(255, 255, 255, 0.07)", 1);

    let caffeineSub = "CAFFEINE-FREE NIGHT";
    if (plan.dose > 0) {
      caffeineSub = `${plan.dose} MG LAST CUP  /  ${mgApprox(plan.targetMg)} AT ${
        plan.targetIsNow ? "NOW" : "LIGHTS OUT"
      }`;
    }

    spacedText(caffeineSub, PAD, 1313, {
      size: 12.5,
      weight: 500,
      spacing: 2.2,
      color: plan.status === "warn" ? CANVAS_CORAL : CANVAS_DIM,
    });

    drawLine(PAD, 1352, W - PAD, 1352, CANVAS_LINE, 1);

    // Three cycle cards.
    spacedText("THE NIGHT, IN CYCLES", PAD, 1393, {
      size: 13,
      weight: 600,
      spacing: 4,
      color: CANVAS_DIM,
    });

    const gap = 18;
    const cardWidth = (W - PAD * 2 - gap * 2) / 3;
    const cardY = 1424;
    const cardHeight = 214;

    plan.items.forEach((item, index) => {
      const x = PAD + index * (cardWidth + gap);
      const isBest = item.cycles === plan.best.cycles && !plan.best.passed;
      const time = state.mode === "wake" ? item.bed : item.wake;

      ctx.save();
      roundRectPath(x, cardY, cardWidth, cardHeight, 24);
      ctx.fillStyle = isBest ? "rgba(216, 255, 95, 0.075)" : "rgba(255, 255, 255, 0.024)";
      ctx.fill();
      ctx.strokeStyle = isBest ? "rgba(216, 255, 95, 0.33)" : "rgba(255, 255, 255, 0.075)";
      ctx.lineWidth = isBest ? 1.5 : 1.2;
      ctx.stroke();
      ctx.restore();

      spacedText(`${item.cycles} CYCLES`, x + 22, cardY + 46, {
        size: 13.5,
        weight: 600,
        spacing: 3,
        color: isBest ? CANVAS_LIME : CANVAS_MUTED,
      });

      if (isBest) {
        ctx.beginPath();
        ctx.fillStyle = CANVAS_LIME;
        ctx.arc(x + cardWidth - 24, cardY + 42, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      canvasText(formatTime(time), x + 22, cardY + 125, {
        size: 39,
        weight: 400,
        spacing: -1.6,
        color: CANVAS_TEXT,
      });

      canvasText(`${formatDuration(item.cycles * CYCLE_MINUTES)} asleep`, x + 22, cardY + 174, {
        size: 16,
        weight: 400,
        color: CANVAS_DIM,
      });
    });

    // Quote.
    spacedText("THE ONLY FREE PERFORMANCE HACK", PAD, 1772, {
      size: 11,
      weight: 600,
      spacing: 3.2,
      color: CANVAS_DIM,
    });

    canvasText("Protect the night.", PAD, 1853, {
      size: 62,
      weight: 400,
      family: CANVAS_SERIF,
      style: "italic",
      color: CANVAS_TEXT,
      spacing: -1,
    });

    canvasText("Own the morning.", PAD, 1921, {
      size: 62,
      weight: 400,
      family: CANVAS_SERIF,
      style: "italic",
      color: CANVAS_LIME,
      spacing: -1,
    });

    // Footer.
    drawLine(PAD, 2100, W - PAD, 2100, "rgba(255, 255, 255, 0.07)", 1);

    spacedText("SLEEPMAXXING", PAD, 2165, {
      size: 14,
      weight: 600,
      spacing: 4.5,
      color: "rgba(242, 239, 231, 0.5)",
    });

    spacedText("90 / 15 / 5", W - PAD, 2165, {
      size: 10.5,
      weight: 600,
      spacing: 2.5,
      color: "rgba(242, 239, 231, 0.28)",
      align: "right",
    });

    canvasText("Tomorrow is built tonight.", PAD, 2215, {
      size: 20,
      weight: 400,
      family: CANVAS_SERIF,
      style: "italic",
      color: "rgba(242, 239, 231, 0.34)",
      spacing: 0,
    });

    spacedText("NOT MEDICAL ADVICE", W - PAD, 2215, {
      size: 9,
      weight: 500,
      spacing: 2,
      color: "rgba(242, 239, 231, 0.24)",
      align: "right",
    });
  }

  function scheduleWallpaper(plan) {
    if (wallpaperFrame) cancelAnimationFrame(wallpaperFrame);
    wallpaperFrame = requestAnimationFrame(() => {
      drawWallpaper(plan);
      wallpaperFrame = 0;
    });
  }

  /* -------------------------------------------------------
     Caption / export / share
     ------------------------------------------------------- */
  function buildCaption(plan) {
    const bedtime = plan.mainLabel === "GET IN BED NOW" ? "now" : formatTime(plan.mainTime);
    const cycles = plan.mainCycles
      ? `${plan.mainCycles} full sleep cycles`
      : "as much sleep as possible";
    const caffeine =
      plan.dose === 0
        ? "caffeine-free"
        : `${plan.dose} mg last cup, ${mgApprox(plan.targetMg)} by bedtime`;

    return `Tonight's Sleep Maxxing plan: lights out ${bedtime} → wake ${formatTime(
      plan.wakeMain
    )}. ${cycles}; ${caffeine}. #SleepMaxxing #SleepTok #Caffeine #SleepHygiene`;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.top = "-1000px";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        textarea.remove();
        return copied;
      } catch {
        return false;
      }
    }
  }

  async function handleCopyCaption() {
    const plan = buildPlan();
    const copied = await copyText(buildCaption(plan));
    showToast(copied ? "Caption copied — paste it with your wallpaper." : "Copy isn't available in this browser.");
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      el.toast.classList.remove("is-visible");
    }, 3000);
  }

  function canvasBlob() {
    return new Promise((resolve, reject) => {
      el.wallpaperCanvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Canvas export failed."));
      }, "image/png");
    });
  }

  async function downloadWallpaper() {
    const button = el.downloadWallpaper;
    const original = button.textContent;
    button.disabled = true;
    button.textContent = "Preparing…";

    try {
      const plan = buildPlan();
      drawWallpaper(plan);
      const blob = await canvasBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `sleepmaxxing-${dateKey(plan.now)}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast("Wallpaper downloaded.");
    } catch {
      showToast("Couldn't create the PNG. Try another browser.");
    } finally {
      button.disabled = false;
      button.textContent = original;
    }
  }

  async function shareWallpaper() {
    const plan = buildPlan();
    drawWallpaper(plan);

    try {
      const blob = await canvasBlob();
      const file = new File([blob], `sleepmaxxing-${dateKey(plan.now)}.png`, {
        type: "image/png",
      });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "Sleep Maxxing",
          text: buildCaption(plan),
        });
        return;
      }

      const copied = await copyText(buildCaption(plan));
      showToast(
        copied
          ? "Sharing isn't supported here — caption copied. Download the PNG to post it."
          : "Sharing isn't supported in this browser."
      );
    } catch (error) {
      if (error && error.name === "AbortError") return;
      const copied = await copyText(buildCaption(plan));
      if (copied) showToast("Caption copied — paste it with your wallpaper.");
    }
  }

  /* -------------------------------------------------------
     Modal
     ------------------------------------------------------- */
  function openWallpaperModal() {
    const plan = buildPlan();
    drawWallpaper(plan);
    el.wallpaperImage.src = el.wallpaperCanvas.toDataURL("image/png");
    el.wallpaperImage.alt = `Sleep Maxxing plan: ${plan.mainLabel.toLowerCase()} ${formatTime(
      plan.mainTime
    )}, wake up ${formatTime(plan.wakeMain)}.`;

    modalLastFocus = document.activeElement;
    el.modal.classList.add("is-open");
    el.modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    window.requestAnimationFrame(() => el.closeModal.focus());
  }

  function closeWallpaperModal() {
    if (!el.modal.classList.contains("is-open")) return;
    el.modal.classList.remove("is-open");
    el.modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
    if (modalLastFocus && typeof modalLastFocus.focus === "function") {
      modalLastFocus.focus();
    }
  }

  function trapModalFocus(event) {
    if (!el.modal.classList.contains("is-open")) return;

    if (event.key === "Escape") {
      event.preventDefault();
      closeWallpaperModal();
      return;
    }

    if (event.key !== "Tab") return;

    const focusable = $$(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      el.modal
    ).filter((node) => !node.disabled && node.offsetParent !== null);

    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* -------------------------------------------------------
     Events + boot
     ------------------------------------------------------- */
  function init() {
    el.year.textContent = new Date().getFullYear();

    const now = new Date();
    state.caffeineTime = defaultCaffeineTime(now);
    el.caffeineInput.value = state.caffeineTime;

    const params = new URLSearchParams(window.location.search);
    const queryWake = params.get("wake");
    const queryCaffeine = params.get("caffeine");
    const queryDose = Number(params.get("dose"));

    if (isValidTime(queryWake)) {
      state.wake = queryWake;
      el.wakeInput.value = queryWake;
    }

    if (isValidTime(queryCaffeine)) {
      state.caffeineTime = queryCaffeine;
      el.caffeineInput.value = queryCaffeine;
    }

    if ([0, 40, 95, 160].includes(queryDose) && params.has("dose")) {
      state.dose = queryDose;
      el.doseSelect.value = String(queryDose);
    }

    if (params.get("mode") === "now") {
      state.mode = "now";
    }

    syncModeUI();
    syncQuickChips();
    updateDoseUI();
    render();

    $$(".mode-btn").forEach((button) => {
      button.addEventListener("click", () => {
        if (state.mode === button.dataset.mode) return;
        state.mode = button.dataset.mode;
        render();
      });
    });

    el.quickRow.addEventListener("click", (event) => {
      const chip = event.target.closest(".quick-chip");
      if (!chip) return;
      state.wake = chip.dataset.time;
      el.wakeInput.value = state.wake;
      syncQuickChips();
      render();
    });

    el.wakeInput.addEventListener("input", () => {
      if (!isValidTime(el.wakeInput.value)) return;
      state.wake = el.wakeInput.value;
      syncQuickChips();
      render();
    });

    el.caffeineInput.addEventListener("input", () => {
      if (!isValidTime(el.caffeineInput.value)) return;
      state.caffeineTime = el.caffeineInput.value;
      render();
    });

    el.doseSelect.addEventListener("change", () => {
      state.dose = Number(el.doseSelect.value) || 0;
      updateDoseUI();
      render();
    });

    el.refreshNow.addEventListener("click", () => {
      render();
      showToast("Plan refreshed to the current time.");
    });

    $$("[data-time-picker]").forEach((button) => {
      button.addEventListener("click", () => {
        const input = document.getElementById(button.dataset.timePicker);
        if (!input) return;

        input.focus({ preventScroll: true });
        if (typeof input.showPicker === "function") {
          try {
            input.showPicker();
            return;
          } catch {
            // Fall through to focus-only behavior on unsupported browsers.
          }
        }
      });
    });

    el.phonePreview.addEventListener("click", openWallpaperModal);
    el.phonePreview.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      openWallpaperModal();
    });

    el.openWallpaper.addEventListener("click", openWallpaperModal);
    el.closeModal.addEventListener("click", closeWallpaperModal);
    el.modal.addEventListener("click", (event) => {
      if (event.target.closest("[data-close-modal]")) closeWallpaperModal();
    });

    el.downloadWallpaper.addEventListener("click", downloadWallpaper);
    el.shareWallpaper.addEventListener("click", shareWallpaper);
    el.copyCaption.addEventListener("click", handleCopyCaption);
    el.copyCaptionModal.addEventListener("click", handleCopyCaption);

    document.addEventListener("keydown", trapModalFocus);

    window.setInterval(() => {
      if (document.hidden) return;
      const current = new Date();
      updateNowDisplay(current);
      if (state.mode !== "now") return;
      const key = minuteKey(current);
      if (key === lastMinuteKey) return;
      lastMinuteKey = key;
      render();
    }, 15_000);

    document.fonts?.ready?.then(() => render());
  }

  init();
})();
