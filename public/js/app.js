const state = {
  pelanggan: [],
  kendaraan: [],
  penerimaan: [],
  teknisi: [],
  material: [],
  supplier: [],
  progressAktif: [],
  stageFilter: "",
  chartMetode: null
};

const titles = {
  dashboard: "Dashboard Operasional & Peringatan",
  pelanggan: "Manajemen Pelanggan & Kendaraan",
  penerimaan: "Penerimaan Servis & Progress Kendaraan",
  teknisi: "Manajemen Teknisi & Absensi",
  material: "Inventaris Material, Supplier & Peringatan Stok",
  pembayaran: "Transaksi Pembayaran",
  laporan: "Laporan & Statistik Aggregation Pipeline"
};

function rp(val) {
  return "Rp " + Number(val || 0).toLocaleString("id-ID");
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function showAlert(message, type = "success") {
  const container = document.getElementById("alertContainer");
  const el = document.createElement("div");
  el.className = `alert alert-${type} alert-dismissible fade show py-2`;
  el.innerHTML = `${message}<button type="button" class="btn-close" data-bs-dismiss="alert"></button>`;
  container.innerHTML = "";
  container.appendChild(el);
  setTimeout(() => {
    if (el.parentNode) {
      el.remove();
    }
  }, 4500);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || "Terjadi kesalahan pada server.");
  }
  return data;
}

function switchSection(name) {
  document.querySelectorAll(".section-view").forEach((s) => s.classList.remove("active"));
  document.getElementById(`section-${name}`).classList.add("active");
  document.querySelectorAll(".rail-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.section === name);
  });
  document.getElementById("pageTitle").textContent = titles[name] || "Bengkel Toyota 86";

  if (name === "dashboard") loadDashboard();
  if (name === "pelanggan") {
    loadPelanggan();
    loadKendaraan();
  }
  if (name === "penerimaan") {
    loadPenerimaan();
    loadProgress();
  }
  if (name === "teknisi") {
    loadTeknisi();
    loadAbsensi();
  }
  if (name === "material") {
    loadMaterial();
    loadSupplier();
    loadPasokan();
  }
  if (name === "pembayaran") loadPembayaran();
  if (name === "laporan") loadLaporanAgregasi();
}

window.switchSection = switchSection;

function setTheme(mode) {
  document.documentElement.setAttribute("data-theme", mode);
  localStorage.setItem("bt86_theme", mode);
  const icon = document.getElementById("themeIcon");
  if (icon) {
    icon.className = mode === "dark" ? "bi bi-sun-fill" : "bi bi-moon-stars-fill";
  }
}

async function checkHealth() {
  const badge = document.getElementById("dbStatusBadge");
  try {
    const h = await api("/api/health");
    badge.textContent = `Aktif · ${h.total_collections} objek`;
  } catch (err) {
    badge.textContent = "Terputus";
  }
}

function paintDotColor(kodeWarna) {
  const s = String(kodeWarna || "").toLowerCase();
  if (s.includes("red") || s.includes("3r3")) return "#dc2626";
  if (s.includes("black") || s.includes("202")) return "#111827";
  if (s.includes("white") || s.includes("040")) return "#e5e7eb";
  if (s.includes("clear")) return "#38bdf8";
  return "#64748b";
}

let photoHoverTimer = null;
let photoHoverActive = false;

function positionPhotoHover(ev) {
  const pop = document.getElementById("photoHoverPreview");
  const pad = 16;
  let left = ev.clientX + 18;
  let top = ev.clientY - 115;
  if (left + 290 > window.innerWidth) left = ev.clientX - 298;
  if (top < pad) top = pad;
  if (top + 235 > window.innerHeight) top = window.innerHeight - 240;
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

function showPhotoHover(ev, url, title, sub) {
  if (!url) return;
  positionPhotoHover(ev);
  if (photoHoverActive) return;
  if (photoHoverTimer) clearTimeout(photoHoverTimer);
  photoHoverTimer = setTimeout(() => {
    const pop = document.getElementById("photoHoverPreview");
    document.getElementById("hoverPreviewImg").src = url;
    document.getElementById("hoverPreviewTitle").textContent = title || "Foto Progress";
    document.getElementById("hoverPreviewSub").textContent = sub || "Klik untuk perbesar";
    pop.classList.add("visible");
    photoHoverActive = true;
  }, 260);
}

function hidePhotoHover() {
  if (photoHoverTimer) {
    clearTimeout(photoHoverTimer);
    photoHoverTimer = null;
  }
  photoHoverActive = false;
  document.getElementById("photoHoverPreview").classList.remove("visible");
}

function openPhotoLightbox(url, title, meta, catatan) {
  hidePhotoHover();
  if (!url) return;
  document.getElementById("lightboxImg").src = url;
  document.getElementById("lightboxTitle").textContent = title || "Foto Progress Kendaraan";
  document.getElementById("lightboxMeta").textContent = meta || "";
  document.getElementById("lightboxCatatan").textContent = catatan || "";
  bootstrap.Modal.getOrCreateInstance(document.getElementById("modalFotoProgress")).show();
}

window.showPhotoHover = showPhotoHover;
window.hidePhotoHover = hidePhotoHover;
window.openPhotoLightbox = openPhotoLightbox;

function renderDashboardCards() {
  const container = document.getElementById("dashboardVehicleCards");
  const filtered = state.stageFilter
    ? state.progressAktif.filter((p) => p.tahap_terakhir === state.stageFilter)
    : state.progressAktif;

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="text-center py-4">
        <div class="fw-semibold mb-1">Belum ada kendaraan pada tahap "${state.stageFilter || "aktif"}"</div>
        <div class="small text-muted mb-3">Pilih filter tahap lain untuk melihat seluruh kendaraan aktif.</div>
        <button class="btn-subtle" onclick="document.querySelector('#dashboardStageFilters .filter-pill-btn[data-stage=\"\"]').click()">Tampilkan Semua</button>
      </div>`;
    return;
  }

  container.innerHTML = `<div class="ref3-grid">${filtered
    .map((p) => {
      const pct = Number(p.persentase_progress || 0);
      const deltaCls = p.sisa_tagihan > 0 ? "ref3-delta-down" : "ref3-delta-up";
      const deltaTxt = p.sisa_tagihan > 0 ? `-${rp(p.sisa_tagihan)}` : "Lunas";
      const foto = p.foto_progress || "";
      const safeTitle = `${p.no_polisi} · ${p.merek} ${p.tipe}`.replace(/'/g, "");
      const safeMeta = `${p.id_penerimaan} · ${p.tahap_terakhir} (${pct}%) · ${p.nama_pelanggan}`.replace(/'/g, "");
      const safeCat = String(p.catatan_progress || p.keluhan || "").replace(/'/g, "");
      const hoverAttr = foto
        ? `style="cursor:pointer;" onmouseenter="showPhotoHover(event, '${foto}', '${safeTitle}', '${p.tahap_terakhir} (${pct}%) · Klik untuk perbesar')" onmousemove="showPhotoHover(event, '${foto}', '${safeTitle}', '${p.tahap_terakhir} (${pct}%) · Klik untuk perbesar')" onmouseleave="hidePhotoHover()" onclick="openPhotoLightbox('${foto}', '${safeTitle}', '${safeMeta}', '${safeCat}')"`
        : "";
      return `
        <div class="ref3-card" ${hoverAttr}>
          <div class="ref3-top">
            <span class="ref3-icon"><i class="bi ${foto ? "bi-camera-fill" : "bi-car-front-fill"}"></i></span>
            <div class="ref3-right">
              <span class="ref3-chip">${p.tahap_terakhir}</span>
              <div class="ref3-val">${pct}%</div>
            </div>
          </div>
          <div>
            <div class="ref3-title text-truncate" title="${p.merek} ${p.tipe}">${p.merek} ${p.tipe}</div>
            <div class="ref3-meta">
              <span>${p.no_polisi}</span>
              <span class="${deltaCls}">${deltaTxt}</span>
            </div>
          </div>
        </div>
      `;
    })
    .join("")}</div>`;
}

async function loadDashboard() {
  const container = document.getElementById("dashboardVehicleCards");
  container.innerHTML = `<div class="ref3-grid">${[1, 2, 3, 4]
    .map(() => `<div class="ref3-card"><div class="skeleton-line w-50"></div><div class="skeleton-line w-100"></div></div>`)
    .join("")}</div>`;
  try {
    const [data, agg] = await Promise.all([api("/api/dashboard"), api("/api/laporan/agregasi")]);
    document.getElementById("kpiPelanggan").textContent = `${data.kpi.total_pelanggan} / ${data.kpi.total_kendaraan}`;
    document.getElementById("kpiAktif").textContent = data.kpi.penerimaan_aktif;
    document.getElementById("kpiPendapatan").textContent = rp(data.kpi.total_pendapatan);
    document.getElementById("kpiStokKritis").textContent = data.kpi.jumlah_stok_menipis;
    document.getElementById("topLowStockCount").textContent = data.kpi.jumlah_stok_menipis;
    document.getElementById("heroActiveBadge").textContent = `${data.kpi.penerimaan_aktif} order aktif`;

    const dp = agg.durasi_perbaikan;
    document.getElementById("kpiDurasi").textContent = dp ? `${Number(dp.rata_rata_hari).toFixed(1)} hari` : "-";

    const omzetList = agg.omzet_kumulatif || [];
    const total2026 = omzetList.length ? omzetList[omzetList.length - 1].pendapatan_kumulatif : data.kpi.total_pendapatan;
    document.getElementById("overviewOmzet2026").textContent = rp(total2026);

    const warnList = document.getElementById("dashboardWarningList");
    if (data.stok_menipis.length > 0) {
      warnList.innerHTML = `<div class="ref3-grid">${data.stok_menipis
        .map((m) => {
          const dot = paintDotColor(m.kode_warna);
          const kode = m.kode_warna ? m.kode_warna.split(" - ")[0] : m.kode_material;
          const kurang = Math.max(0, Number(m.stok_minimum) - Number(m.stok));
          return `
            <div class="ref3-card">
              <div class="ref3-top">
                <span class="ref3-icon"><span class="color-dot" style="background:${dot}"></span></span>
                <div class="ref3-right">
                  <span class="ref3-chip">${kode}</span>
                  <div class="ref3-val">${m.stok} ${m.satuan}</div>
                </div>
              </div>
              <div>
                <div class="ref3-title text-truncate" title="${m.nama_material}">${m.nama_material}</div>
                <div class="ref3-meta">
                  <span>${m.ukuran_kemasan}</span>
                  <span class="ref3-delta-down">-${kurang} min</span>
                </div>
              </div>
            </div>
          `;
        })
        .join("")}</div>`;
    } else {
      warnList.innerHTML = `<div class="small text-success fw-semibold">Semua stok material dalam kondisi aman.</div>`;
    }

    state.progressAktif = data.progress_aktif || [];
    renderDashboardCards();

    const ctx = document.getElementById("chartOmzetBar");
    if (state.chartMetode) {
      state.chartMetode.destroy();
    }
    state.chartMetode = new Chart(ctx, {
      type: "bar",
      data: {
        labels: omzetList.map((m) => m._id),
        datasets: [
          {
            label: "Omzet Bulanan (Rp)",
            data: omzetList.map((m) => m.pendapatan_bulan),
            backgroundColor: ["#e5e7eb", "#e5e7eb", "#dc2626", "#e5e7eb"],
            hoverBackgroundColor: "#dc2626",
            borderRadius: 10,
            barThickness: 34
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            border: { display: false },
            ticks: {
              callback: (v) => "Rp " + (v / 1000000).toFixed(0) + "jt"
            }
          }
        }
      }
    });
  } catch (err) {
    showAlert(err.message, "danger");
  }
}

async function loadPelanggan() {
  const q = document.getElementById("searchPelanggan").value;
  state.pelanggan = await api(`/api/pelanggan?q=${encodeURIComponent(q)}`);
  const tbody = document.getElementById("tblPelanggan");
  tbody.innerHTML = state.pelanggan
    .map(
      (p) => `
      <tr>
        <td><strong>${p.id_pelanggan}</strong></td>
        <td>${p.nama}</td>
        <td>${p.no_telepon}</td>
        <td>${p.email || "-"}</td>
        <td>${p.alamat_jalan}</td>
        <td>${p.kota}</td>
        <td class="text-nowrap">
          <button class="btn btn-outline-primary btn-sm" onclick='editPelanggan(${JSON.stringify(p)})'><i class="bi bi-pencil"></i></button>
          <button class="btn btn-outline-danger btn-sm" onclick="deletePelanggan('${p.id_pelanggan}')"><i class="bi bi-trash"></i></button>
        </td>
      </tr>
    `
    )
    .join("");
}

function openPelangganModal() {
  document.getElementById("formPelanggan").reset();
  document.getElementById("plgId").value = "";
  document.getElementById("titlePelanggan").textContent = "Tambah Pelanggan";
}

function editPelanggan(p) {
  document.getElementById("plgId").value = p.id_pelanggan;
  document.getElementById("plgNama").value = p.nama;
  document.getElementById("plgTelp").value = p.no_telepon;
  document.getElementById("plgEmail").value = p.email || "";
  document.getElementById("plgAlamat").value = p.alamat_jalan;
  document.getElementById("plgKota").value = p.kota;
  document.getElementById("plgPos").value = p.kode_pos || "";
  document.getElementById("titlePelanggan").textContent = `Edit Pelanggan ${p.id_pelanggan}`;
  bootstrap.Modal.getOrCreateInstance(document.getElementById("modalPelanggan")).show();
}

async function deletePelanggan(id) {
  if (!confirm(`Hapus pelanggan ${id}?`)) return;
  try {
    await api(`/api/pelanggan/${id}`, { method: "DELETE" });
    showAlert(`Pelanggan ${id} berhasil dihapus.`);
    loadPelanggan();
  } catch (err) {
    showAlert(err.message, "danger");
  }
}

async function loadKendaraan() {
  const q = document.getElementById("searchKendaraan").value;
  state.kendaraan = await api(`/api/kendaraan?q=${encodeURIComponent(q)}`);
  const tbody = document.getElementById("tblKendaraan");
  tbody.innerHTML = state.kendaraan
    .map(
      (k) => `
      <tr>
        <td><strong>${k.id_kendaraan}</strong></td>
        <td><span class="badge bg-dark">${k.no_polisi}</span></td>
        <td>${k.merek} ${k.tipe}</td>
        <td>${k.tahun}</td>
        <td>${k.warna}</td>
        <td>${k.nama_pelanggan || k.id_pelanggan}</td>
        <td class="text-nowrap">
          <button class="btn btn-outline-primary btn-sm" onclick='editKendaraan(${JSON.stringify(k)})'><i class="bi bi-pencil"></i></button>
          <button class="btn btn-outline-danger btn-sm" onclick="deleteKendaraan('${k.id_kendaraan}')"><i class="bi bi-trash"></i></button>
        </td>
      </tr>
    `
    )
    .join("");
}

async function openKendaraanModal() {
  document.getElementById("formKendaraan").reset();
  document.getElementById("kndId").value = "";
  document.getElementById("titleKendaraan").textContent = "Tambah Kendaraan";
  if (state.pelanggan.length === 0) state.pelanggan = await api("/api/pelanggan");
  document.getElementById("kndPelanggan").innerHTML = state.pelanggan
    .map((p) => `<option value="${p.id_pelanggan}">${p.id_pelanggan} - ${p.nama}</option>`)
    .join("");
}

async function editKendaraan(k) {
  await openKendaraanModal();
  document.getElementById("kndId").value = k.id_kendaraan;
  document.getElementById("kndNopol").value = k.no_polisi;
  document.getElementById("kndMerek").value = k.merek;
  document.getElementById("kndTipe").value = k.tipe;
  document.getElementById("kndTahun").value = k.tahun;
  document.getElementById("kndWarna").value = k.warna;
  document.getElementById("kndPelanggan").value = k.id_pelanggan;
  document.getElementById("titleKendaraan").textContent = `Edit Kendaraan ${k.id_kendaraan}`;
  bootstrap.Modal.getOrCreateInstance(document.getElementById("modalKendaraan")).show();
}

async function deleteKendaraan(id) {
  if (!confirm(`Hapus kendaraan ${id}?`)) return;
  try {
    await api(`/api/kendaraan/${id}`, { method: "DELETE" });
    showAlert(`Kendaraan ${id} berhasil dihapus.`);
    loadKendaraan();
  } catch (err) {
    showAlert(err.message, "danger");
  }
}

async function loadPenerimaan() {
  const status = document.getElementById("filterStatusPenerimaan").value;
  state.penerimaan = await api(`/api/penerimaan?status=${encodeURIComponent(status)}`);
  const badgeMap = {
    Estimasi: "bg-secondary",
    Disetujui: "bg-info text-dark",
    Dikerjakan: "bg-warning text-dark",
    Selesai: "bg-success",
    Diambil: "bg-primary"
  };
  document.getElementById("tblPenerimaan").innerHTML = state.penerimaan
    .map(
      (p) => `
      <tr>
        <td><strong>${p.id_penerimaan}</strong></td>
        <td>${p.no_polisi || p.id_kendaraan}<br><small class="text-muted">${p.merek || ""} ${p.tipe || ""}</small></td>
        <td>${p.nama_pelanggan || "-"}</td>
        <td>${p.tanggal_masuk}</td>
        <td>${p.keluhan}</td>
        <td>${rp(p.estimasi_biaya)}</td>
        <td><span class="badge ${badgeMap[p.status] || "bg-secondary"}">${p.status}</span></td>
        <td style="min-width:130px;">
          <small class="d-block text-muted">${p.tahap_terakhir}</small>
          <div class="progress">
            <div class="progress-bar bg-primary" style="width:${p.persentase_progress}%">${p.persentase_progress}%</div>
          </div>
        </td>
        <td class="text-nowrap">
          <button class="btn btn-outline-primary btn-sm" onclick='editPenerimaan(${JSON.stringify(p)})'><i class="bi bi-pencil"></i></button>
          <button class="btn btn-outline-danger btn-sm" onclick="deletePenerimaan('${p.id_penerimaan}')"><i class="bi bi-trash"></i></button>
        </td>
      </tr>
    `
    )
    .join("");
}

async function openPenerimaanModal() {
  document.getElementById("formPenerimaan").reset();
  document.getElementById("prId").value = "";
  document.getElementById("prTglMasuk").value = todayISO();
  document.getElementById("titlePenerimaan").textContent = "Penerimaan Servis Baru";
  state.kendaraan = await api("/api/kendaraan");
  document.getElementById("prKendaraan").innerHTML = state.kendaraan
    .map((k) => `<option value="${k.id_kendaraan}">${k.no_polisi} - ${k.merek} ${k.tipe} (${k.nama_pelanggan})</option>`)
    .join("");
}

async function editPenerimaan(p) {
  await openPenerimaanModal();
  document.getElementById("prId").value = p.id_penerimaan;
  document.getElementById("prKendaraan").value = p.id_kendaraan;
  document.getElementById("prTglMasuk").value = p.tanggal_masuk;
  document.getElementById("prKeluhan").value = p.keluhan;
  document.getElementById("prBiaya").value = p.estimasi_biaya;
  document.getElementById("prStatus").value = p.status;
  document.getElementById("prTglSelesai").value = p.tanggal_selesai || "";
  document.getElementById("titlePenerimaan").textContent = `Edit Penerimaan ${p.id_penerimaan}`;
  bootstrap.Modal.getOrCreateInstance(document.getElementById("modalPenerimaan")).show();
}

async function deletePenerimaan(id) {
  if (!confirm(`Hapus penerimaan ${id}?`)) return;
  try {
    await api(`/api/penerimaan/${id}`, { method: "DELETE" });
    showAlert(`Penerimaan ${id} berhasil dihapus.`);
    loadPenerimaan();
    loadProgress();
  } catch (err) {
    showAlert(err.message, "danger");
  }
}

async function loadProgress() {
  const data = await api("/api/progress");
  document.getElementById("tblProgress").innerHTML = data
    .map((pr) => {
      const foto = pr.foto_url || "";
      const safeTitle = `${pr.no_polisi || pr.id_penerimaan} · ${pr.tahap}`.replace(/'/g, "");
      const safeMeta = `${pr.id_progress} · ${pr.tanggal_update} · Teknisi: ${pr.nama_teknisi || pr.id_teknisi} (${pr.persentase}%)`.replace(/'/g, "");
      const safeCat = String(pr.catatan || "").replace(/'/g, "");
      const fotoCell = foto
        ? `<button type="button" class="photo-pill-trigger" onmouseenter="showPhotoHover(event, '${foto}', '${safeTitle}', '${safeCat}')" onmousemove="showPhotoHover(event, '${foto}', '${safeTitle}', '${safeCat}')" onmouseleave="hidePhotoHover()" onclick="openPhotoLightbox('${foto}', '${safeTitle}', '${safeMeta}', '${safeCat}')"><i class="bi bi-image"></i>Lihat</button>`
        : `<span class="text-muted small">-</span>`;
      return `
      <tr>
        <td><strong>${pr.id_progress}</strong></td>
        <td>${pr.id_penerimaan}</td>
        <td>${pr.no_polisi || "-"} <small class="text-muted">${pr.kendaraan_info}</small></td>
        <td>${pr.nama_teknisi || pr.id_teknisi}</td>
        <td><span class="badge bg-dark">${pr.tahap}</span></td>
        <td style="min-width:120px;">
          <div class="progress">
            <div class="progress-bar ${pr.persentase >= 100 ? "bg-success" : "bg-danger"}" style="width:${pr.persentase}%">${pr.persentase}%</div>
          </div>
        </td>
        <td>${pr.tanggal_update}</td>
        <td>${fotoCell}</td>
        <td>${pr.catatan}</td>
        <td>
          <button class="btn btn-outline-danger btn-sm" onclick="deleteProgress('${pr.id_progress}')"><i class="bi bi-trash"></i></button>
        </td>
      </tr>
    `;
    })
    .join("");
}

let uploadedProgressPhotoBase64 = null;

async function openProgressModal() {
  document.getElementById("formProgress").reset();
  uploadedProgressPhotoBase64 = null;
  const prev = document.getElementById("prgFotoPreview");
  prev.src = "";
  prev.classList.add("d-none");
  document.getElementById("prgTanggal").value = todayISO();
  const [penerimaan, teknisi] = await Promise.all([api("/api/penerimaan"), api("/api/teknisi")]);
  document.getElementById("prgPenerimaan").innerHTML = penerimaan
    .map((p) => `<option value="${p.id_penerimaan}">${p.id_penerimaan} - ${p.no_polisi} (${p.status})</option>`)
    .join("");
  document.getElementById("prgTeknisi").innerHTML = teknisi
    .map((t) => `<option value="${t.id_teknisi}">${t.id_teknisi} - ${t.nama}</option>`)
    .join("");
}

async function deleteProgress(id) {
  if (!confirm(`Hapus catatan progress ${id}?`)) return;
  try {
    await api(`/api/progress/${id}`, { method: "DELETE" });
    showAlert(`Progress ${id} berhasil dihapus.`);
    loadProgress();
    loadPenerimaan();
  } catch (err) {
    showAlert(err.message, "danger");
  }
}

async function loadTeknisi() {
  state.teknisi = await api("/api/teknisi");
  document.getElementById("tblTeknisi").innerHTML = state.teknisi
    .map(
      (t) => `
      <tr>
        <td><strong>${t.id_teknisi}</strong></td>
        <td>${t.nama}</td>
        <td>${t.no_telepon}</td>
        <td>${t.alamat_jalan}, ${t.kota}</td>
        <td>${t.tanggal_masuk}</td>
        <td>${t.keahlian.map((k) => `<span class="badge bg-primary-subtle text-primary me-1">${k.keahlian} (${k.tingkat_keahlian})</span>`).join("")}</td>
        <td><span class="badge bg-secondary">${t.jumlah_sertifikasi} sertifikat</span></td>
        <td class="text-nowrap">
          <button class="btn btn-outline-primary btn-sm" onclick='editTeknisi(${JSON.stringify(t)})'><i class="bi bi-pencil"></i></button>
          <button class="btn btn-outline-danger btn-sm" onclick="deleteTeknisi('${t.id_teknisi}')"><i class="bi bi-trash"></i></button>
        </td>
      </tr>
    `
    )
    .join("");
}

function openTeknisiModal() {
  document.getElementById("formTeknisi").reset();
  document.getElementById("tknId").value = "";
  document.getElementById("tknTglMasuk").value = todayISO();
  document.getElementById("tknKeahlianGroup").classList.remove("d-none");
  document.getElementById("titleTeknisi").textContent = "Tambah Teknisi";
}

function editTeknisi(t) {
  document.getElementById("tknId").value = t.id_teknisi;
  document.getElementById("tknNama").value = t.nama;
  document.getElementById("tknTelp").value = t.no_telepon;
  document.getElementById("tknAlamat").value = t.alamat_jalan;
  document.getElementById("tknKota").value = t.kota;
  document.getElementById("tknTglMasuk").value = t.tanggal_masuk;
  document.getElementById("tknKeahlianGroup").classList.add("d-none");
  document.getElementById("titleTeknisi").textContent = `Edit Teknisi ${t.id_teknisi}`;
  bootstrap.Modal.getOrCreateInstance(document.getElementById("modalTeknisi")).show();
}

async function deleteTeknisi(id) {
  if (!confirm(`Hapus teknisi ${id}?`)) return;
  try {
    await api(`/api/teknisi/${id}`, { method: "DELETE" });
    showAlert(`Teknisi ${id} berhasil dihapus.`);
    loadTeknisi();
  } catch (err) {
    showAlert(err.message, "danger");
  }
}

async function loadAbsensi() {
  const tgl = document.getElementById("filterTanggalAbsensi").value;
  const data = await api(`/api/absensi?tanggal=${encodeURIComponent(tgl)}`);
  const statusColor = {
    Hadir: "bg-success",
    Lembur: "bg-primary",
    Izin: "bg-warning text-dark",
    Sakit: "bg-info text-dark",
    Alpa: "bg-danger"
  };
  document.getElementById("tblAbsensi").innerHTML = data
    .map(
      (a) => `
      <tr>
        <td><strong>${a.id_absensi}</strong></td>
        <td>${a.tanggal}</td>
        <td>${a.nama_teknisi || a.id_teknisi}</td>
        <td>${a.jam_masuk || "-"}</td>
        <td>${a.jam_keluar || "-"}</td>
        <td><span class="badge ${statusColor[a.status_kehadiran] || "bg-secondary"}">${a.status_kehadiran}</span></td>
        <td>${a.keterangan || "-"}</td>
        <td><button class="btn btn-outline-danger btn-sm" onclick="deleteAbsensi('${a.id_absensi}')"><i class="bi bi-trash"></i></button></td>
      </tr>
    `
    )
    .join("");
}

async function openAbsensiModal() {
  document.getElementById("formAbsensi").reset();
  document.getElementById("absTanggal").value = todayISO();
  if (state.teknisi.length === 0) state.teknisi = await api("/api/teknisi");
  document.getElementById("absTeknisi").innerHTML = state.teknisi
    .map((t) => `<option value="${t.id_teknisi}">${t.id_teknisi} - ${t.nama}</option>`)
    .join("");
}

async function deleteAbsensi(id) {
  if (!confirm(`Hapus absensi ${id}?`)) return;
  try {
    await api(`/api/absensi/${id}`, { method: "DELETE" });
    showAlert(`Absensi ${id} berhasil dihapus.`);
    loadAbsensi();
  } catch (err) {
    showAlert(err.message, "danger");
  }
}

async function loadMaterial() {
  const jenis = document.getElementById("filterJenisMaterial").value;
  const low = document.getElementById("chkOnlyLowStock").checked;
  state.material = await api(`/api/material?jenis=${encodeURIComponent(jenis)}&low_stock=${low}`);
  document.getElementById("tblMaterial").innerHTML = state.material
    .map((m) => {
      const isLow = m.stok <= m.stok_minimum;
      const statusBadge = isLow
        ? `<span class="badge badge-stock-low"><i class="bi bi-exclamation-triangle-fill me-1"></i>Stok Menipis</span>`
        : `<span class="badge badge-stock-ok">Aman</span>`;
      return `
        <tr class="${isLow ? "table-danger" : ""}">
          <td><strong>${m.kode_material}</strong></td>
          <td>${m.nama_material}</td>
          <td>${m.jenis}</td>
          <td>${m.kode_warna || "-"}</td>
          <td>${m.ukuran_kemasan}</td>
          <td>${rp(m.harga_satuan)}</td>
          <td><strong>${m.stok}</strong> / ${m.stok_minimum} ${m.satuan}</td>
          <td>${statusBadge}</td>
          <td class="text-nowrap">
            <button class="btn btn-outline-primary btn-sm" onclick='editMaterial(${JSON.stringify(m)})'><i class="bi bi-pencil"></i></button>
            <button class="btn btn-outline-danger btn-sm" onclick="deleteMaterial('${m.id_material}')"><i class="bi bi-trash"></i></button>
          </td>
        </tr>
      `;
    })
    .join("");
}

function openMaterialModal() {
  document.getElementById("formMaterial").reset();
  document.getElementById("mtlId").value = "";
  document.getElementById("titleMaterial").textContent = "Tambah Material";
}

function editMaterial(m) {
  document.getElementById("mtlId").value = m.id_material;
  document.getElementById("mtlKode").value = m.kode_material;
  document.getElementById("mtlNama").value = m.nama_material;
  document.getElementById("mtlJenis").value = m.jenis;
  document.getElementById("mtlWarna").value = m.kode_warna || "";
  document.getElementById("mtlKemasan").value = m.ukuran_kemasan;
  document.getElementById("mtlSatuan").value = m.satuan;
  document.getElementById("mtlHarga").value = m.harga_satuan;
  document.getElementById("mtlStok").value = m.stok;
  document.getElementById("mtlMin").value = m.stok_minimum;
  document.getElementById("titleMaterial").textContent = `Edit Material ${m.id_material}`;
  bootstrap.Modal.getOrCreateInstance(document.getElementById("modalMaterial")).show();
}

async function deleteMaterial(id) {
  if (!confirm(`Hapus material ${id}?`)) return;
  try {
    await api(`/api/material/${id}`, { method: "DELETE" });
    showAlert(`Material ${id} berhasil dihapus.`);
    loadMaterial();
    loadDashboard();
  } catch (err) {
    showAlert(err.message, "danger");
  }
}

async function loadSupplier() {
  state.supplier = await api("/api/supplier");
  document.getElementById("tblSupplier").innerHTML = state.supplier
    .map(
      (s) => `
      <tr>
        <td><strong>${s.id_supplier}</strong></td>
        <td>${s.nama_supplier}<br><small class="text-muted">${s.email || ""}</small></td>
        <td>${s.kontak_person}<br><small class="text-muted">${s.no_telepon}</small></td>
        <td>${s.kota}</td>
        <td><span class="badge bg-info text-dark">${s.jumlah_item_dipasok} item</span></td>
        <td class="text-nowrap">
          <button class="btn btn-outline-primary btn-sm" onclick='editSupplier(${JSON.stringify(s)})'><i class="bi bi-pencil"></i></button>
          <button class="btn btn-outline-danger btn-sm" onclick="deleteSupplier('${s.id_supplier}')"><i class="bi bi-trash"></i></button>
        </td>
      </tr>
    `
    )
    .join("");
}

function openSupplierModal() {
  document.getElementById("formSupplier").reset();
  document.getElementById("supId").value = "";
  document.getElementById("titleSupplier").textContent = "Tambah Supplier Bahan";
}

function editSupplier(s) {
  document.getElementById("supId").value = s.id_supplier;
  document.getElementById("supNama").value = s.nama_supplier;
  document.getElementById("supKontak").value = s.kontak_person;
  document.getElementById("supTelp").value = s.no_telepon;
  document.getElementById("supEmail").value = s.email || "";
  document.getElementById("supAlamat").value = s.alamat_jalan;
  document.getElementById("supKota").value = s.kota;
  document.getElementById("titleSupplier").textContent = `Edit Supplier ${s.id_supplier}`;
  bootstrap.Modal.getOrCreateInstance(document.getElementById("modalSupplier")).show();
}

async function deleteSupplier(id) {
  if (!confirm(`Hapus supplier ${id}?`)) return;
  try {
    await api(`/api/supplier/${id}`, { method: "DELETE" });
    showAlert(`Supplier ${id} berhasil dihapus.`);
    loadSupplier();
  } catch (err) {
    showAlert(err.message, "danger");
  }
}

async function loadPasokan() {
  const data = await api("/api/pasokan");
  document.getElementById("tblPasokan").innerHTML = data
    .map(
      (p) => `
      <tr>
        <td><small><strong>${p.no_faktur}</strong></small></td>
        <td>${p.tanggal_pasok}</td>
        <td>${p.nama_supplier || p.id_supplier}</td>
        <td>${p.nama_material || p.id_material}</td>
        <td><span class="badge bg-success">+${p.jumlah_masuk}</span></td>
        <td>${rp(p.total_nilai)}</td>
      </tr>
    `
    )
    .join("");
}

async function openPasokanModal() {
  document.getElementById("formPasokan").reset();
  document.getElementById("pskTanggal").value = todayISO();
  const [suppliers, materials] = await Promise.all([api("/api/supplier"), api("/api/material")]);
  document.getElementById("pskSupplier").innerHTML = suppliers
    .map((s) => `<option value="${s.id_supplier}">${s.id_supplier} - ${s.nama_supplier}</option>`)
    .join("");
  document.getElementById("pskMaterial").innerHTML = materials
    .map((m) => `<option value="${m.id_material}">${m.kode_material} - ${m.nama_material} (Stok: ${m.stok})</option>`)
    .join("");
}

async function loadPembayaran() {
  const data = await api("/api/pembayaran");
  document.getElementById("tblPembayaran").innerHTML = data
    .map(
      (b) => `
      <tr>
        <td><strong>${b.id_pembayaran}</strong></td>
        <td>${b.id_penerimaan}</td>
        <td>${b.no_polisi || "-"}</td>
        <td>${b.tanggal_bayar}</td>
        <td><span class="badge bg-secondary">${b.metode}</span></td>
        <td class="fw-semibold text-success">${rp(b.jumlah_bayar)}</td>
        <td>${b.keterangan || "-"}</td>
        <td><button class="btn btn-outline-danger btn-sm" onclick="deletePembayaran('${b.id_pembayaran}')"><i class="bi bi-trash"></i></button></td>
      </tr>
    `
    )
    .join("");
}

async function openPembayaranModal() {
  document.getElementById("formPembayaran").reset();
  document.getElementById("byrTanggal").value = todayISO();
  const penerimaan = await api("/api/penerimaan");
  document.getElementById("byrPenerimaan").innerHTML = penerimaan
    .map((p) => `<option value="${p.id_penerimaan}">${p.id_penerimaan} - ${p.no_polisi} (${rp(p.estimasi_biaya)})</option>`)
    .join("");
}

async function deletePembayaran(id) {
  if (!confirm(`Hapus pembayaran ${id}?`)) return;
  try {
    await api(`/api/pembayaran/${id}`, { method: "DELETE" });
    showAlert(`Pembayaran ${id} berhasil dihapus.`);
    loadPembayaran();
    loadDashboard();
  } catch (err) {
    showAlert(err.message, "danger");
  }
}

async function loadLaporanAgregasi() {
  try {
    const data = await api("/api/laporan/agregasi");
    document.getElementById("aggKumulatif").innerHTML = (data.omzet_kumulatif || [])
      .map((r) => `<tr><td><strong>${r._id}</strong></td><td>${r.jumlah_transaksi}</td><td>${rp(r.pendapatan_bulan)}</td><td class="fw-bold text-danger">${rp(r.pendapatan_kumulatif)}</td></tr>`)
      .join("");
    const dp = data.durasi_perbaikan;
    document.getElementById("aggDurasiBox").innerHTML = dp
      ? `<div class="d-flex justify-content-between text-center">
           <div><small class="text-muted d-block">Order Selesai</small><strong>${dp.jumlah_order_selesai} unit</strong></div>
           <div><small class="text-muted d-block">Rata-Rata Durasi</small><strong class="text-danger">${Number(dp.rata_rata_hari).toFixed(2)} hari</strong></div>
           <div><small class="text-muted d-block">Tercepat / Terlama</small><strong>${dp.tercepat_hari} / ${dp.terlama_hari} hari</strong></div>
         </div>`
      : "-";
    document.getElementById("aggPendapatan").innerHTML = data.pendapatan_metode
      .map((r) => `<tr><td><strong>${r._id}</strong></td><td>${r.jumlah_transaksi}</td><td>${rp(r.total_pendapatan)}</td><td>${rp(Math.round(r.rata_rata_bayar))}</td></tr>`)
      .join("");
    document.getElementById("aggStokKritis").innerHTML = data.peringatan_stok
      .map(
        (r) => `
        <tr>
          <td><strong class="text-danger">${r.pesan_peringatan || r.nama_material}</strong></td>
          <td><span class="badge rounded-pill text-bg-danger">${r.stok} / ${r.stok_minimum} ${r.satuan}</span></td>
          <td>${(r.daftar_supplier || []).filter(Boolean).join(", ") || "-"}</td>
        </tr>
      `
      )
      .join("");
    document.getElementById("aggTeknisi").innerHTML = data.rekap_teknisi
      .map((r) => `<tr><td>${r.nama}</td><td>${r.jumlah_penugasan}</td><td>${r.total_jam_kerja} jam</td><td><span class="badge text-bg-success">${r.hadir_atau_lembur}</span></td><td><span class="badge text-bg-warning">${r.tidak_hadir}</span></td></tr>`)
      .join("");
    document.getElementById("aggSupplier").innerHTML = data.pasokan_supplier
      .map((r) => `<tr><td>${r.nama_supplier}</td><td>${r.kota}</td><td>${r.jumlah_pengiriman}x</td><td>${r.total_unit_masuk}</td><td>${rp(r.total_nilai_pasokan)}</td></tr>`)
      .join("");
    document.getElementById("aggMaterial").innerHTML = data.material_terbanyak
      .map((r) => `<tr><td>${r.nama_material}</td><td>${r.jenis}</td><td>${r.total_terpakai} ${r.satuan}</td><td>${rp(r.total_biaya_material)}</td></tr>`)
      .join("");
    document.getElementById("aggKerusakan").innerHTML = data.kerusakan_terbanyak
      .map((r) => `<tr><td>${r.nama_kerusakan}</td><td>${r.bagian_bodi}</td><td>${r.kategori_perbaikan}</td><td><span class="badge text-bg-dark">${r.frekuensi} kasus</span></td></tr>`)
      .join("");
  } catch (err) {
    showAlert(err.message, "danger");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  setTheme(localStorage.getItem("bt86_theme") || "light");
  document.getElementById("btnToggleTheme").addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    setTheme(next);
  });

  document.querySelectorAll(".rail-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchSection(btn.dataset.section));
  });

  document.querySelectorAll("#dashboardStageFilters .filter-pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#dashboardStageFilters .filter-pill-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.stageFilter = btn.dataset.stage || "";
      renderDashboardCards();
    });
  });

  document.getElementById("btnRefreshAll").addEventListener("click", () => {
    const active = document.querySelector(".rail-btn.active").dataset.section;
    switchSection(active);
  });

  document.getElementById("searchPelanggan").addEventListener("input", loadPelanggan);
  document.getElementById("searchKendaraan").addEventListener("input", loadKendaraan);
  document.getElementById("filterStatusPenerimaan").addEventListener("change", loadPenerimaan);
  document.getElementById("filterTanggalAbsensi").addEventListener("change", loadAbsensi);
  document.getElementById("filterJenisMaterial").addEventListener("change", loadMaterial);
  document.getElementById("chkOnlyLowStock").addEventListener("change", loadMaterial);

  document.getElementById("formPelanggan").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("plgId").value;
    const payload = {
      nama: document.getElementById("plgNama").value,
      no_telepon: document.getElementById("plgTelp").value,
      email: document.getElementById("plgEmail").value || null,
      alamat_jalan: document.getElementById("plgAlamat").value,
      kota: document.getElementById("plgKota").value,
      kode_pos: document.getElementById("plgPos").value || null
    };
    try {
      await api(id ? `/api/pelanggan/${id}` : "/api/pelanggan", { method: id ? "PUT" : "POST", body: JSON.stringify(payload) });
      bootstrap.Modal.getInstance(document.getElementById("modalPelanggan")).hide();
      showAlert("Data pelanggan berhasil disimpan.");
      loadPelanggan();
    } catch (err) {
      showAlert(err.message, "danger");
    }
  });

  document.getElementById("formKendaraan").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("kndId").value;
    const payload = {
      no_polisi: document.getElementById("kndNopol").value,
      merek: document.getElementById("kndMerek").value,
      tipe: document.getElementById("kndTipe").value,
      tahun: Number(document.getElementById("kndTahun").value),
      warna: document.getElementById("kndWarna").value,
      id_pelanggan: document.getElementById("kndPelanggan").value
    };
    try {
      await api(id ? `/api/kendaraan/${id}` : "/api/kendaraan", { method: id ? "PUT" : "POST", body: JSON.stringify(payload) });
      bootstrap.Modal.getInstance(document.getElementById("modalKendaraan")).hide();
      showAlert("Data kendaraan berhasil disimpan.");
      loadKendaraan();
    } catch (err) {
      showAlert(err.message, "danger");
    }
  });

  document.getElementById("formPenerimaan").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("prId").value;
    const payload = {
      id_kendaraan: document.getElementById("prKendaraan").value,
      tanggal_masuk: document.getElementById("prTglMasuk").value,
      keluhan: document.getElementById("prKeluhan").value,
      estimasi_biaya: Number(document.getElementById("prBiaya").value),
      status: document.getElementById("prStatus").value,
      tanggal_selesai: document.getElementById("prTglSelesai").value || null
    };
    try {
      await api(id ? `/api/penerimaan/${id}` : "/api/penerimaan", { method: id ? "PUT" : "POST", body: JSON.stringify(payload) });
      bootstrap.Modal.getInstance(document.getElementById("modalPenerimaan")).hide();
      showAlert("Data penerimaan berhasil disimpan.");
      loadPenerimaan();
    } catch (err) {
      showAlert(err.message, "danger");
    }
  });

  document.getElementById("prgFoto").addEventListener("change", (e) => {
    const file = e.target.files[0];
    const prev = document.getElementById("prgFotoPreview");
    if (!file) {
      uploadedProgressPhotoBase64 = null;
      prev.classList.add("d-none");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      uploadedProgressPhotoBase64 = reader.result;
      prev.src = reader.result;
      prev.classList.remove("d-none");
    };
    reader.readAsDataURL(file);
  });

  document.getElementById("formProgress").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      id_penerimaan: document.getElementById("prgPenerimaan").value,
      id_teknisi: document.getElementById("prgTeknisi").value,
      tahap: document.getElementById("prgTahap").value,
      persentase: Number(document.getElementById("prgPersen").value),
      status_tahap: document.getElementById("prgStatusTahap").value,
      tanggal_update: document.getElementById("prgTanggal").value,
      catatan: document.getElementById("prgCatatan").value,
      foto_base64: uploadedProgressPhotoBase64
    };
    try {
      await api("/api/progress", { method: "POST", body: JSON.stringify(payload) });
      bootstrap.Modal.getInstance(document.getElementById("modalProgress")).hide();
      showAlert("Progress pengerjaan kendaraan berhasil diperbarui.");
      loadProgress();
      loadPenerimaan();
    } catch (err) {
      showAlert(err.message, "danger");
    }
  });

  document.getElementById("formTeknisi").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("tknId").value;
    const payload = {
      nama: document.getElementById("tknNama").value,
      no_telepon: document.getElementById("tknTelp").value,
      alamat_jalan: document.getElementById("tknAlamat").value,
      kota: document.getElementById("tknKota").value,
      tanggal_masuk: document.getElementById("tknTglMasuk").value,
      keahlian_awal: document.getElementById("tknKeahlian").value,
      tingkat_keahlian: document.getElementById("tknTingkat").value
    };
    try {
      await api(id ? `/api/teknisi/${id}` : "/api/teknisi", { method: id ? "PUT" : "POST", body: JSON.stringify(payload) });
      bootstrap.Modal.getInstance(document.getElementById("modalTeknisi")).hide();
      showAlert("Data teknisi berhasil disimpan.");
      loadTeknisi();
    } catch (err) {
      showAlert(err.message, "danger");
    }
  });

  document.getElementById("formAbsensi").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      id_teknisi: document.getElementById("absTeknisi").value,
      tanggal: document.getElementById("absTanggal").value,
      status_kehadiran: document.getElementById("absStatus").value,
      jam_masuk: document.getElementById("absMasuk").value || null,
      jam_keluar: document.getElementById("absKeluar").value || null,
      keterangan: document.getElementById("absKet").value
    };
    try {
      await api("/api/absensi", { method: "POST", body: JSON.stringify(payload) });
      bootstrap.Modal.getInstance(document.getElementById("modalAbsensi")).hide();
      showAlert("Data absensi teknisi berhasil dicatat.");
      loadAbsensi();
    } catch (err) {
      showAlert(err.message, "danger");
    }
  });

  document.getElementById("formMaterial").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("mtlId").value;
    const payload = {
      kode_material: document.getElementById("mtlKode").value,
      nama_material: document.getElementById("mtlNama").value,
      jenis: document.getElementById("mtlJenis").value,
      kode_warna: document.getElementById("mtlWarna").value || null,
      ukuran_kemasan: document.getElementById("mtlKemasan").value,
      satuan: document.getElementById("mtlSatuan").value,
      harga_satuan: Number(document.getElementById("mtlHarga").value),
      stok: Number(document.getElementById("mtlStok").value),
      stok_minimum: Number(document.getElementById("mtlMin").value)
    };
    try {
      await api(id ? `/api/material/${id}` : "/api/material", { method: id ? "PUT" : "POST", body: JSON.stringify(payload) });
      bootstrap.Modal.getInstance(document.getElementById("modalMaterial")).hide();
      showAlert("Data material berhasil disimpan.");
      loadMaterial();
      loadDashboard();
    } catch (err) {
      showAlert(err.message, "danger");
    }
  });

  document.getElementById("formSupplier").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("supId").value;
    const payload = {
      nama_supplier: document.getElementById("supNama").value,
      kontak_person: document.getElementById("supKontak").value,
      no_telepon: document.getElementById("supTelp").value,
      email: document.getElementById("supEmail").value || null,
      alamat_jalan: document.getElementById("supAlamat").value,
      kota: document.getElementById("supKota").value
    };
    try {
      await api(id ? `/api/supplier/${id}` : "/api/supplier", { method: id ? "PUT" : "POST", body: JSON.stringify(payload) });
      bootstrap.Modal.getInstance(document.getElementById("modalSupplier")).hide();
      showAlert("Data supplier berhasil disimpan.");
      loadSupplier();
    } catch (err) {
      showAlert(err.message, "danger");
    }
  });

  document.getElementById("formPasokan").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      id_supplier: document.getElementById("pskSupplier").value,
      id_material: document.getElementById("pskMaterial").value,
      tanggal_pasok: document.getElementById("pskTanggal").value,
      no_faktur: document.getElementById("pskFaktur").value,
      jumlah_masuk: Number(document.getElementById("pskJumlah").value),
      harga_beli_satuan: Number(document.getElementById("pskHarga").value),
      keterangan: document.getElementById("pskKet").value
    };
    try {
      await api("/api/pasokan", { method: "POST", body: JSON.stringify(payload) });
      bootstrap.Modal.getInstance(document.getElementById("modalPasokan")).hide();
      showAlert("Pasokan berhasil dicatat dan stok material otomatis bertambah.");
      loadPasokan();
      loadMaterial();
      loadDashboard();
    } catch (err) {
      showAlert(err.message, "danger");
    }
  });

  document.getElementById("formPembayaran").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      id_penerimaan: document.getElementById("byrPenerimaan").value,
      tanggal_bayar: document.getElementById("byrTanggal").value,
      metode: document.getElementById("byrMetode").value,
      jumlah_bayar: Number(document.getElementById("byrJumlah").value),
      keterangan: document.getElementById("byrKet").value
    };
    try {
      await api("/api/pembayaran", { method: "POST", body: JSON.stringify(payload) });
      bootstrap.Modal.getInstance(document.getElementById("modalPembayaran")).hide();
      showAlert("Transaksi pembayaran berhasil dicatat.");
      loadPembayaran();
      loadDashboard();
    } catch (err) {
      showAlert(err.message, "danger");
    }
  });

  checkHealth();
  loadDashboard();
});
