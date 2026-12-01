document.addEventListener("DOMContentLoaded", () => {
  initCSV();

  const tiphonToggle = document.getElementById("tiphon-toggle");
  const resultAreas = document.querySelectorAll(".result-area");

  function applyTiphonToggle() {
    resultAreas.forEach((area) => {
      area.classList.toggle("tiphon-hidden", !tiphonToggle.checked);
    });
  }

  tiphonToggle.addEventListener("change", applyTiphonToggle);
  applyTiphonToggle();

  const allPopovers = document.querySelectorAll(".info-popover");
  const allBtns = document.querySelectorAll(".info-btn");
  let lastPointerType = "mouse";

  function positionPopover(btn, popover) {
    const rect = btn.getBoundingClientRect();
    const popWidth = popover.offsetWidth || 300;
    const popHeight = popover.offsetHeight;
    const gap = 10;
    const margin = 8;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    let top, left;
    if (spaceBelow >= popHeight + gap || spaceBelow >= spaceAbove) {
      top = rect.bottom + gap;
      popover.classList.remove("arrow-bottom");
      popover.classList.add("arrow-top");
    } else {
      top = rect.top - popHeight - gap;
      popover.classList.remove("arrow-top");
      popover.classList.add("arrow-bottom");
    }
    top = Math.max(margin, Math.min(top, window.innerHeight - popHeight - margin));
    left = rect.right - popWidth;
    if (left < margin) left = margin;
    if (left + popWidth > window.innerWidth - margin)
      left = window.innerWidth - popWidth - margin;

    const btnCenterX = rect.left + rect.width / 2;
    const arrowRight = Math.max(
      12,
      Math.min(popWidth - 26, left + popWidth - btnCenterX - 6),
    );
    popover.style.setProperty("--pop-arrow-right", arrowRight + "px");
    popover.style.top = top + "px";
    popover.style.left = left + "px";
  }

  function closeAll(exceptPopover) {
    allPopovers.forEach((p) => {
      if (p !== exceptPopover) {
        p.classList.remove("show");
        delete p.dataset.pinned;
      }
    });
    allBtns.forEach((b) => {
      if (document.getElementById(b.dataset.popover) !== exceptPopover)
        b.classList.remove("active");
    });
  }

  function openPopover(btn, popover, pinned = false) {
    closeAll(popover);
    popover.classList.add("show");
    if (pinned) popover.dataset.pinned = "true";
    positionPopover(btn, popover);
    btn.classList.add("active");
  }

  allBtns.forEach((btn) => {
    const popover = document.getElementById(btn.dataset.popover);
    const accent = btn.dataset.accent;
    popover.style.setProperty("--pop-accent", accent);

    btn.addEventListener("pointerdown", (e) => {
      lastPointerType = e.pointerType || "mouse";
    });

    btn.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      openPopover(btn, popover, popover.dataset.pinned === "true");
    });

    btn.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "mouse") return;
      if (popover.dataset.pinned === "true") return;
      if (!popover.contains(e.relatedTarget)) {
        popover.classList.remove("show");
        btn.classList.remove("active");
      }
    });

    popover.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "mouse") return;
      if (popover.dataset.pinned === "true") return;
      if (e.relatedTarget !== btn) {
        popover.classList.remove("show");
        btn.classList.remove("active");
      }
    });

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const isOpen = popover.classList.contains("show");
      const isPinned = popover.dataset.pinned === "true";
      if (lastPointerType === "mouse") {
        if (isOpen && isPinned) {
          closeAll();
        } else {
          openPopover(btn, popover, true);
        }
      } else {
        if (isOpen) {
          closeAll();
        } else {
          openPopover(btn, popover, true);
        }
      }
    });
  });

  allPopovers.forEach((popover) => {
    popover.addEventListener("click", (e) => e.stopPropagation());
  });

  document.addEventListener("click", () => {
    closeAll();
  });

  updateDownloadAllState();

  window.addEventListener(
    "scroll",
    () => {
      const openPopover = document.querySelector(".info-popover.show");
      if (!openPopover) return;
      const activeBtn = document.querySelector(".info-btn.active");
      if (activeBtn) positionPopover(activeBtn, openPopover);
    },
    { passive: true },
  );

  window.addEventListener("resize", () => {
    const openPopover = document.querySelector(".info-popover.show");
    if (!openPopover) return;
    const activeBtn = document.querySelector(".info-btn.active");
    if (activeBtn) positionPopover(activeBtn, openPopover);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const id = document.activeElement?.id || "";
    if (id.startsWith("tp-")) hitungThroughput();
    else if (id.startsWith("dl-")) hitungDelay();
    else if (id.startsWith("jt-")) hitungJitter();
    else if (id.startsWith("pl-")) hitungPacketLoss();
  });
});

// ─── Canvas-based download ───────────────────────────────────────────────────

const CARD_CONFIG = {
  "dl-result": { label: "Delay", accent: "#1a5c8a", dot: "#5aade0" },
  "jt-result": { label: "Jitter", accent: "#2a7a4a", dot: "#6fcf97" },
  "tp-result": { label: "Throughput", accent: "#b5541a", dot: "#e07a30" },
  "pl-result": { label: "Packet Loss", accent: "#7a1a4a", dot: "#c060a0" },
};

const SCALE = 2;
const CARD_W = 480;
const CARD_PAD = 28;
const FONT_MONO = "'DM Mono', 'Courier New', monospace";
const FONT_SERIF = "'DM Serif Display', Georgia, serif";
const FONT_SANS = "'DM Sans', sans-serif";

function readSteps(resultId) {
  const stepsEl = document.getElementById(resultId.replace("result", "steps"));
  if (!stepsEl) return [];
  const lines = stepsEl.querySelectorAll(".step-line");
  return Array.from(lines).map((l) => ({
    op: l.querySelector(".step-op")?.textContent?.trim() || "",
    val: l.querySelector(".step-val")?.textContent?.trim() || "",
    isFinal: l.classList.contains("step-final"),
  }));
}

function readTiphon(resultId) {
  const prefix = resultId.replace("-result", "");
  const el = document.getElementById(prefix + "-tiphon");
  if (!el) return null;
  const badge = el.querySelector(".tiphon-badge");
  if (!badge || getComputedStyle(badge).display === "none") return null;
  const kategori = el.querySelector(".tiphon-kategori")?.textContent?.trim();
  const label = el.querySelector(".tiphon-label")?.textContent?.trim();
  const indeks = el.querySelector(".tiphon-indeks")?.textContent?.trim();
  const lvlClass = Array.from(badge.classList).find((c) =>
    c.startsWith("tiphon-lvl-"),
  );
  const lvl = lvlClass ? parseInt(lvlClass.replace("tiphon-lvl-", "")) : 4;
  return { kategori, label, indeks, lvl };
}

const TIPHON_COLORS = {
  4: { bg: "#edfaf3", border: "#6fcf97", text: "#1a5c35", badge: "#6fcf97" },
  3: { bg: "#eaf4fb", border: "#5aade0", text: "#1a4a6e", badge: "#5aade0" },
  2: { bg: "#fef9ec", border: "#f0c040", text: "#7a5a00", badge: "#f0c040" },
  1: { bg: "#fff4ec", border: "#e07a30", text: "#7a3010", badge: "#e07a30" },
  0: { bg: "#fdecea", border: "#e05555", text: "#7a1010", badge: "#e05555" },
};

function measureCardHeight(steps, tiphon) {
  let h = CARD_PAD;
  h += 14; // label "HASIL"
  h += 10; // gap
  h += steps.length * 26; // step lines
  h += 16; // gap
  if (tiphon) {
    h += 72; // tiphon badge height
    h += 12;
  }
  h += CARD_PAD;
  return h;
}

function measureStepOpWidth(ctx, steps) {
  ctx.font = `400 13px ${FONT_MONO}`;
  const maxOpW = steps.reduce(
    (max, s) => Math.max(max, ctx.measureText(s.op).width),
    0,
  );
  return Math.max(100, Math.ceil(maxOpW) + 14);
}

function measureCardWidth(ctx, steps) {
  const opW = measureStepOpWidth(ctx, steps);
  ctx.font = `500 13px ${FONT_MONO}`;
  const maxValW = steps.reduce(
    (max, s) => Math.max(max, ctx.measureText(s.val).width),
    0,
  );
  return Math.max(CARD_W, Math.ceil(CARD_PAD * 2 + opW + maxValW));
}

function drawCard(ctx, resultId, x, y, cardW, minCardH = 0) {
  const cfg = CARD_CONFIG[resultId];
  const steps = readSteps(resultId);
  const tiphon = readTiphon(resultId);
  const cardH = Math.max(measureCardHeight(steps, tiphon), minCardH);
  const opW = measureStepOpWidth(ctx, steps);

  // background
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, x, y, cardW, cardH, 12);
  ctx.fill();

  // accent top bar clipped to card's rounded top corners
  ctx.save();
  roundRect(ctx, x, y, cardW, cardH, 12);
  ctx.clip();
  ctx.fillStyle = cfg.accent;
  ctx.fillRect(x, y, cardW, 4);
  ctx.restore();

  // border
  ctx.strokeStyle = "#e0dbd0";
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, cardW, cardH, 12);
  ctx.stroke();

  let cy = y + CARD_PAD;

  // label "<METRIC> · HASIL"
  ctx.font = `600 11px ${FONT_SANS}`;
  ctx.fillStyle = cfg.accent;
  ctx.letterSpacing = "2px";
  ctx.fillText(`${cfg.label.toUpperCase()} · HASIL`, x + CARD_PAD, cy);
  ctx.letterSpacing = "0px";

  // divider line after label
  cy += 6;
  ctx.strokeStyle = "#e0dbd0";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + CARD_PAD, cy);
  ctx.lineTo(x + cardW - CARD_PAD, cy);
  ctx.stroke();
  cy += 14;

  // steps
  steps.forEach((s) => {
    ctx.font = `400 13px ${FONT_MONO}`;
    ctx.fillStyle = "#8a7f72";
    ctx.fillText(s.op, x + CARD_PAD, cy);

    ctx.font = s.isFinal ? `500 13px ${FONT_MONO}` : `400 13px ${FONT_MONO}`;
    ctx.fillStyle = s.isFinal ? cfg.accent : "#2c2520";
    ctx.fillText(s.val, x + CARD_PAD + opW, cy);
    cy += 26;
  });

  cy += 6;

  // tiphon badge (selalu sejajar rapi di bagian bawah kartu)
  if (tiphon) {
    const tc = TIPHON_COLORS[tiphon.lvl] || TIPHON_COLORS[4];
    const bx = x + CARD_PAD;
    const bw = cardW - CARD_PAD * 2;
    const bh = 60;
    const by = Math.max(cy, y + cardH - CARD_PAD - bh);

    // badge bg
    ctx.fillStyle = tc.bg;
    roundRect(ctx, bx, by, bw, bh, 7);
    ctx.fill();
    ctx.strokeStyle = tc.border;
    ctx.lineWidth = 1;
    roundRect(ctx, bx, by, bw, bh, 7);
    ctx.stroke();

    // dot
    ctx.fillStyle = tc.badge;
    ctx.beginPath();
    ctx.arc(bx + 20, by + bh / 2, 7, 0, Math.PI * 2);
    ctx.fill();

    // label text
    ctx.font = `600 10px ${FONT_SANS}`;
    ctx.fillStyle = tc.text;
    ctx.globalAlpha = 0.65;
    ctx.fillText(tiphon.label?.toUpperCase() || "", bx + 38, by + 20);
    ctx.globalAlpha = 1;

    // kategori text
    ctx.font = `400 15px ${FONT_SERIF}`;
    ctx.fillStyle = tc.text;
    ctx.fillText(tiphon.kategori || "", bx + 38, by + 39);

    // indeks badge (pill kanan)
    const indeksText = tiphon.indeks || "";
    ctx.font = `500 11px ${FONT_MONO}`;
    const iw = ctx.measureText(indeksText).width + 20;
    const ix = bx + bw - iw - 10;
    const iy = by + bh / 2 - 11;
    ctx.fillStyle = tc.badge;
    roundRect(ctx, ix, iy, iw, 22, 11);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(indeksText, ix + 10, iy + 15);
  }

  return cardH;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function buildCanvas(ids) {
  const GAP = 20;
  const PAD = 28;
  const COLS = ids.length === 1 ? 1 : 2;
  const ROWS = Math.ceil(ids.length / COLS);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  const cardW = Math.max(
    CARD_W,
    ...ids.map((id) => measureCardWidth(ctx, readSteps(id))),
  );

  // tinggi per baris = card tertinggi di baris itu
  const rowHeights = [];
  for (let r = 0; r < ROWS; r++) {
    const rowIds = ids.slice(r * COLS, r * COLS + COLS);
    const rowH = Math.max(
      ...rowIds.map((id) => {
        const steps = readSteps(id);
        const tiphon = readTiphon(id);
        return measureCardHeight(steps, tiphon);
      }),
    );
    rowHeights.push(rowH);
  }

  const totalW = PAD + COLS * cardW + (COLS - 1) * GAP + PAD;
  const totalH =
    PAD + rowHeights.reduce((a, b) => a + b, 0) + (ROWS - 1) * GAP + PAD + 20;

  canvas.width = totalW * SCALE;
  canvas.height = totalH * SCALE;
  ctx.scale(SCALE, SCALE);

  // background
  ctx.fillStyle = "#f4f1ec";
  ctx.fillRect(0, 0, totalW, totalH);

  // watermark
  ctx.font = `400 10px ${FONT_MONO}`;
  ctx.fillStyle = "#c8a96e";
  ctx.globalAlpha = 0.5;
  ctx.fillText("Network QoS Calculator · Wireshark Analysis", PAD, totalH - 10);
  ctx.globalAlpha = 1;

  ids.forEach((id, i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const x = PAD + col * (cardW + GAP);
    const y = PAD + rowHeights.slice(0, row).reduce((a, b) => a + b + GAP, 0);
    drawCard(ctx, id, x, y, cardW, rowHeights[row]);
  });

  return canvas;
}

function getVisibleResultIds() {
  return ["dl-result", "jt-result", "tp-result", "pl-result"].filter((id) =>
    document.getElementById(id)?.classList.contains("show"),
  );
}

function updateDownloadAllState() {
  const btn = document.querySelector(".btn-download-all");
  if (!btn) return;
  const hasResults = getVisibleResultIds().length > 0;
  btn.disabled = !hasResults;
  btn.title = hasResults
    ? "Download semua hasil yang sudah dihitung sebagai PNG"
    : "Hitung minimal satu parameter terlebih dahulu";
}

function downloadResult(resultId) {
  const el = document.getElementById(resultId);
  if (!el || !el.classList.contains("show")) return;

  const nameMap = {
    "dl-result": "delay",
    "jt-result": "jitter",
    "tp-result": "throughput",
    "pl-result": "packet-loss",
  };

  const canvas = buildCanvas([resultId]);
  const link = document.createElement("a");
  link.download = (nameMap[resultId] || resultId) + ".png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function downloadAllResults() {
  const ids = getVisibleResultIds();
  if (ids.length === 0) return;

  const canvas = buildCanvas(ids);
  const link = document.createElement("a");
  link.download = "semua-hasil-qos.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}
