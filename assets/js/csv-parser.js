function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) throw new Error("CSV terlalu pendek");

  const header = splitCSVLine(lines[0]).map((h) =>
    h.replace(/"/g, "").trim().toLowerCase(),
  );
  const timeIdx = header.findIndex((h) => h === "time");

  if (timeIdx === -1) throw new Error('Kolom "Time" tidak ditemukan di CSV');

  const times = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCSVLine(lines[i]);
    const t = parseFloat(cols[timeIdx]);
    if (!isNaN(t)) {
      times.push(t);
    }
  }

  if (times.length < 2) throw new Error("Data tidak cukup (minimal 2 paket)");

  const deltaTime = [];
  for (let i = 1; i < times.length; i++) {
    deltaTime.push(times[i] - times[i - 1]);
  }

  const totalDelay = deltaTime.reduce((a, b) => a + b, 0);
  const jumlahPaket = times.length;

  const deltaJitter = [];
  for (let i = 0; i < deltaTime.length - 1; i++) {
    deltaJitter.push(Math.abs(deltaTime[i + 1] - deltaTime[i]));
  }

  const totalJitter = deltaJitter.reduce((a, b) => a + b, 0);

  return { totalDelay, jumlahPaket, totalJitter };
}

function splitCSVLine(line) {
  const result = [];
  let cur = "";
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuote = !inQuote;
    } else if (ch === "," && !inQuote) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function applyCSVResult(result) {
  const { totalDelay, jumlahPaket, totalJitter } = result;

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) {
      el.value = val;
      el.classList.add("autofilled");
    }
  };

  setVal("dl-total", totalDelay.toFixed(6));
  setVal("dl-paket", jumlahPaket);
  setVal("jt-total", totalJitter.toFixed(6));
  setVal("jt-paket", jumlahPaket);

  document.getElementById("dl-autofill").classList.add("show");
  document.getElementById("jt-autofill").classList.add("show");

  hitungDelay();
  hitungJitter();
}

function showStatus(type, msg) {
  const status = document.getElementById("csv-status");
  const ikonMap = {
    success: `<i class="bi bi-check-circle-fill"></i>`,
    error: `<i class="bi bi-x-circle-fill"></i>`,
    info: `<i class="bi bi-arrow-repeat csv-spinner"></i>`,
  };
  const ikon = ikonMap[type] ?? "";
  status.className = `csv-status show ${type}`;
  status.innerHTML = `${ikon}<span>${msg}</span>`;
}

function initCSV() {
  const dropArea = document.getElementById("csv-drop");
  const fileInput = document.getElementById("csv-file");

  const autofillGroups = [
    { ids: ["dl-total", "dl-paket"], badgeId: "dl-autofill" },
    { ids: ["jt-total", "jt-paket"], badgeId: "jt-autofill" },
  ];

  autofillGroups.forEach(({ ids, badgeId }) => {
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", () => {
        ids.forEach((groupId) =>
          document.getElementById(groupId)?.classList.remove("autofilled"),
        );
        document.getElementById(badgeId)?.classList.remove("show");
      });
    });
  });

  function processFile(file) {
    if (!file || !/\.csv$/i.test(file.name)) {
      showStatus("error", "File harus berformat .csv");
      return;
    }

    // tampilkan loading spinner
    showStatus("info", "Membaca CSV...");

    const reader = new FileReader();
    reader.onload = (e) => {
      // delay kecil supaya spinner sempat terlihat
      setTimeout(() => {
        try {
          const result = parseCSV(e.target.result);
          applyCSVResult(result);
          showStatus(
            "success",
            `Berhasil membaca <strong>${result.jumlahPaket}</strong> paket — Delay & Jitter telah dihitung otomatis`,
          );
        } catch (err) {
          showStatus("error", err.message);
        }
      }, 600);
    };
    reader.onerror = () => {
      showStatus("error", "Gagal membaca file CSV");
    };
    reader.readAsText(file);
  }

  dropArea.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", (e) => {
    processFile(e.target.files[0]);
    fileInput.value = "";
  });

  dropArea.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropArea.classList.add("drag-over");
  });

  dropArea.addEventListener("dragleave", () =>
    dropArea.classList.remove("drag-over"),
  );

  dropArea.addEventListener("drop", (e) => {
    e.preventDefault();
    dropArea.classList.remove("drag-over");
    processFile(e.dataTransfer.files[0]);
  });
}
