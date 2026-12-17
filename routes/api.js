const express = require("express");
const fs = require("fs");
const path = require("path");
const { getDB } = require("../db");

const router = express.Router();
const UPLOAD_PROGRESS_DIR = path.join(__dirname, "..", "public", "uploads", "progress");
fs.mkdirSync(UPLOAD_PROGRESS_DIR, { recursive: true });

function saveBase64Photo(idProgress, dataUri) {
  if (!dataUri || typeof dataUri !== "string") {
    return null;
  }
  const match = dataUri.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) {
    return null;
  }
  const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const filename = `${idProgress}_${Date.now()}.${ext}`;
  const fullPath = path.join(UPLOAD_PROGRESS_DIR, filename);
  fs.writeFileSync(fullPath, Buffer.from(match[2], "base64"));
  return `/uploads/progress/${filename}`;
}

function nextId(prefix, docs, field, padLen) {
  let maxNum = 0;
  for (const d of docs) {
    const val = String(d[field] || "");
    const num = parseInt(val.replace(prefix, ""), 10);
    if (!Number.isNaN(num) && num > maxNum) {
      maxNum = num;
    }
  }
  return prefix + String(maxNum + 1).padStart(padLen, "0");
}

router.get("/dashboard", async (req, res) => {
  try {
    const db = getDB();
    const [
      totalPelanggan,
      totalKendaraan,
      totalTeknisi,
      totalSupplier,
      penerimaanAktif,
      pendapatanAgg,
      statusPenerimaanAgg,
      metodeBayarAgg,
      stokMenipis,
      progressAktif
    ] = await Promise.all([
      db.collection("pelanggan").countDocuments(),
      db.collection("kendaraan").countDocuments(),
      db.collection("teknisi").countDocuments(),
      db.collection("supplier").countDocuments(),
      db.collection("penerimaan").countDocuments({ status: { $in: ["Estimasi", "Disetujui", "Dikerjakan"] } }),
      db.collection("pembayaran").aggregate([
        { $group: { _id: null, total: { $sum: "$jumlah_bayar" } } }
      ]).toArray(),
      db.collection("penerimaan").aggregate([
        { $group: { _id: "$status", jumlah: { $sum: 1 } } },
        { $sort: { jumlah: -1 } }
      ]).toArray(),
      db.collection("pembayaran").aggregate([
        { $group: { _id: "$metode", jumlah_transaksi: { $sum: 1 }, total_bayar: { $sum: "$jumlah_bayar" } } },
        { $sort: { total_bayar: -1 } }
      ]).toArray(),
      db.collection("v_stok_kritis_supplier").find({}).toArray(),
      db.collection("v_ringkasan_order_lengkap").find({ status: "Dikerjakan" }).sort({ persentase_progress: -1 }).toArray()
    ]);

    res.json({
      kpi: {
        total_pelanggan: totalPelanggan,
        total_kendaraan: totalKendaraan,
        total_teknisi: totalTeknisi,
        total_supplier: totalSupplier,
        penerimaan_aktif: penerimaanAktif,
        total_pendapatan: pendapatanAgg[0] ? pendapatanAgg[0].total : 0,
        jumlah_stok_menipis: stokMenipis.length
      },
      status_penerimaan: statusPenerimaanAgg,
      metode_bayar: metodeBayarAgg,
      stok_menipis: stokMenipis,
      progress_aktif: progressAktif
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/pelanggan", async (req, res) => {
  try {
    const db = getDB();
    const q = (req.query.q || "").trim();
    const filter = q
      ? {
          $or: [
            { id_pelanggan: { $regex: q, $options: "i" } },
            { nama: { $regex: q, $options: "i" } },
            { kota: { $regex: q, $options: "i" } },
            { no_telepon: { $regex: q, $options: "i" } }
          ]
        }
      : {};
    const data = await db.collection("pelanggan").find(filter, { projection: { _id: 0 } }).sort({ id_pelanggan: 1 }).toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/pelanggan", async (req, res) => {
  try {
    const db = getDB();
    const existing = await db.collection("pelanggan").find({}, { projection: { id_pelanggan: 1 } }).toArray();
    const id_pelanggan = req.body.id_pelanggan || nextId("PLG", existing, "id_pelanggan", 3);
    const doc = {
      id_pelanggan,
      nama: req.body.nama,
      no_telepon: req.body.no_telepon,
      email: req.body.email || null,
      alamat_jalan: req.body.alamat_jalan,
      kota: req.body.kota,
      kode_pos: req.body.kode_pos || null
    };
    await db.collection("pelanggan").insertOne(doc);
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put("/pelanggan/:id", async (req, res) => {
  try {
    const db = getDB();
    const update = {
      nama: req.body.nama,
      no_telepon: req.body.no_telepon,
      email: req.body.email || null,
      alamat_jalan: req.body.alamat_jalan,
      kota: req.body.kota,
      kode_pos: req.body.kode_pos || null
    };
    const result = await db.collection("pelanggan").updateOne({ id_pelanggan: req.params.id }, { $set: update });
    if (!result.matchedCount) {
      return res.status(404).json({ message: "Pelanggan tidak ditemukan." });
    }
    res.json({ id_pelanggan: req.params.id, ...update });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete("/pelanggan/:id", async (req, res) => {
  try {
    const db = getDB();
    const result = await db.collection("pelanggan").deleteOne({ id_pelanggan: req.params.id });
    if (!result.deletedCount) {
      return res.status(404).json({ message: "Pelanggan tidak ditemukan." });
    }
    res.json({ deleted: true, id_pelanggan: req.params.id });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get("/kendaraan", async (req, res) => {
  try {
    const db = getDB();
    const q = (req.query.q || "").trim();
    const pipeline = [
      {
        $lookup: {
          from: "pelanggan",
          localField: "id_pelanggan",
          foreignField: "id_pelanggan",
          as: "pemilik"
        }
      },
      { $unwind: { path: "$pemilik", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          id_kendaraan: 1,
          no_polisi: 1,
          merek: 1,
          tipe: 1,
          tahun: 1,
          warna: 1,
          id_pelanggan: 1,
          nama_pelanggan: "$pemilik.nama"
        }
      }
    ];
    if (q) {
      pipeline.push({
        $match: {
          $or: [
            { no_polisi: { $regex: q, $options: "i" } },
            { merek: { $regex: q, $options: "i" } },
            { tipe: { $regex: q, $options: "i" } },
            { nama_pelanggan: { $regex: q, $options: "i" } }
          ]
        }
      });
    }
    pipeline.push({ $sort: { id_kendaraan: 1 } });
    const data = await db.collection("kendaraan").aggregate(pipeline).toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/kendaraan", async (req, res) => {
  try {
    const db = getDB();
    const existing = await db.collection("kendaraan").find({}, { projection: { id_kendaraan: 1 } }).toArray();
    const id_kendaraan = req.body.id_kendaraan || nextId("KND", existing, "id_kendaraan", 3);
    const doc = {
      id_kendaraan,
      no_polisi: req.body.no_polisi,
      merek: req.body.merek,
      tipe: req.body.tipe,
      tahun: Number(req.body.tahun),
      warna: req.body.warna,
      id_pelanggan: req.body.id_pelanggan
    };
    await db.collection("kendaraan").insertOne(doc);
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put("/kendaraan/:id", async (req, res) => {
  try {
    const db = getDB();
    const update = {
      no_polisi: req.body.no_polisi,
      merek: req.body.merek,
      tipe: req.body.tipe,
      tahun: Number(req.body.tahun),
      warna: req.body.warna,
      id_pelanggan: req.body.id_pelanggan
    };
    const result = await db.collection("kendaraan").updateOne({ id_kendaraan: req.params.id }, { $set: update });
    if (!result.matchedCount) {
      return res.status(404).json({ message: "Kendaraan tidak ditemukan." });
    }
    res.json({ id_kendaraan: req.params.id, ...update });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete("/kendaraan/:id", async (req, res) => {
  try {
    const db = getDB();
    const result = await db.collection("kendaraan").deleteOne({ id_kendaraan: req.params.id });
    if (!result.deletedCount) {
      return res.status(404).json({ message: "Kendaraan tidak ditemukan." });
    }
    res.json({ deleted: true, id_kendaraan: req.params.id });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get("/penerimaan", async (req, res) => {
  try {
    const db = getDB();
    const status = (req.query.status || "").trim();
    const match = status ? { status } : {};
    const data = await db.collection("penerimaan").aggregate([
      { $match: match },
      {
        $lookup: {
          from: "kendaraan",
          localField: "id_kendaraan",
          foreignField: "id_kendaraan",
          as: "kendaraan"
        }
      },
      { $unwind: { path: "$kendaraan", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "pelanggan",
          localField: "kendaraan.id_pelanggan",
          foreignField: "id_pelanggan",
          as: "pelanggan"
        }
      },
      { $unwind: { path: "$pelanggan", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "progress_perbaikan",
          let: { idp: "$id_penerimaan" },
          pipeline: [
            { $match: { $expr: { $eq: ["$id_penerimaan", "$$idp"] } } },
            { $sort: { persentase: -1, tanggal_update: -1 } },
            { $limit: 1 }
          ],
          as: "progress"
        }
      },
      {
        $project: {
          _id: 0,
          id_penerimaan: 1,
          id_kendaraan: 1,
          tanggal_masuk: 1,
          keluhan: 1,
          estimasi_biaya: 1,
          status: 1,
          tanggal_selesai: 1,
          no_polisi: "$kendaraan.no_polisi",
          merek: "$kendaraan.merek",
          tipe: "$kendaraan.tipe",
          nama_pelanggan: "$pelanggan.nama",
          tahap_terakhir: { $ifNull: [{ $arrayElemAt: ["$progress.tahap", 0] }, "Belum Dimulai"] },
          persentase_progress: { $ifNull: [{ $arrayElemAt: ["$progress.persentase", 0] }, 0] }
        }
      },
      { $sort: { id_penerimaan: -1 } }
    ]).toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/penerimaan", async (req, res) => {
  try {
    const db = getDB();
    const existing = await db.collection("penerimaan").find({}, { projection: { id_penerimaan: 1 } }).toArray();
    const id_penerimaan = req.body.id_penerimaan || nextId("PR", existing, "id_penerimaan", 4);
    const doc = {
      id_penerimaan,
      id_kendaraan: req.body.id_kendaraan,
      tanggal_masuk: req.body.tanggal_masuk,
      keluhan: req.body.keluhan,
      estimasi_biaya: Number(req.body.estimasi_biaya),
      status: req.body.status || "Estimasi",
      tanggal_selesai: req.body.tanggal_selesai || null
    };
    await db.collection("penerimaan").insertOne(doc);
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put("/penerimaan/:id", async (req, res) => {
  try {
    const db = getDB();
    const update = {
      id_kendaraan: req.body.id_kendaraan,
      tanggal_masuk: req.body.tanggal_masuk,
      keluhan: req.body.keluhan,
      estimasi_biaya: Number(req.body.estimasi_biaya),
      status: req.body.status,
      tanggal_selesai: req.body.tanggal_selesai || null
    };
    const result = await db.collection("penerimaan").updateOne({ id_penerimaan: req.params.id }, { $set: update });
    if (!result.matchedCount) {
      return res.status(404).json({ message: "Penerimaan tidak ditemukan." });
    }
    res.json({ id_penerimaan: req.params.id, ...update });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete("/penerimaan/:id", async (req, res) => {
  try {
    const db = getDB();
    const result = await db.collection("penerimaan").deleteOne({ id_penerimaan: req.params.id });
    if (!result.deletedCount) {
      return res.status(404).json({ message: "Penerimaan tidak ditemukan." });
    }
    await db.collection("progress_perbaikan").deleteMany({ id_penerimaan: req.params.id });
    res.json({ deleted: true, id_penerimaan: req.params.id });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get("/progress", async (req, res) => {
  try {
    const db = getDB();
    const id_penerimaan = (req.query.id_penerimaan || "").trim();
    const match = id_penerimaan ? { id_penerimaan } : {};
    const data = await db.collection("progress_perbaikan").aggregate([
      { $match: match },
      {
        $lookup: {
          from: "penerimaan",
          localField: "id_penerimaan",
          foreignField: "id_penerimaan",
          as: "penerimaan"
        }
      },
      { $unwind: { path: "$penerimaan", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "kendaraan",
          localField: "penerimaan.id_kendaraan",
          foreignField: "id_kendaraan",
          as: "kendaraan"
        }
      },
      { $unwind: { path: "$kendaraan", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "teknisi",
          localField: "id_teknisi",
          foreignField: "id_teknisi",
          as: "teknisi"
        }
      },
      { $unwind: { path: "$teknisi", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          id_progress: 1,
          id_penerimaan: 1,
          id_teknisi: 1,
          tahap: 1,
          persentase: 1,
          status_tahap: 1,
          tanggal_update: 1,
          catatan: 1,
          foto_url: 1,
          no_polisi: "$kendaraan.no_polisi",
          kendaraan_info: { $concat: [{ $ifNull: ["$kendaraan.merek", ""] }, " ", { $ifNull: ["$kendaraan.tipe", ""] }] },
          nama_teknisi: "$teknisi.nama"
        }
      },
      { $sort: { tanggal_update: -1, id_progress: -1 } }
    ]).toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/progress", async (req, res) => {
  try {
    const db = getDB();
    const existing = await db.collection("progress_perbaikan").find({}, { projection: { id_progress: 1 } }).toArray();
    const id_progress = req.body.id_progress || nextId("PRG", existing, "id_progress", 3);
    const persentase = Number(req.body.persentase);
    const foto_url = saveBase64Photo(id_progress, req.body.foto_base64) || req.body.foto_url || null;
    const doc = {
      id_progress,
      id_penerimaan: req.body.id_penerimaan,
      id_teknisi: req.body.id_teknisi,
      tahap: req.body.tahap,
      persentase,
      status_tahap: req.body.status_tahap || (persentase >= 100 ? "Selesai" : "Sedang Dikerjakan"),
      tanggal_update: req.body.tanggal_update,
      catatan: req.body.catatan || "",
      foto_url
    };
    await db.collection("progress_perbaikan").insertOne(doc);
    if (persentase >= 100 || doc.tahap === "Selesai") {
      await db.collection("penerimaan").updateOne(
        { id_penerimaan: doc.id_penerimaan },
        { $set: { status: "Selesai", tanggal_selesai: doc.tanggal_update } }
      );
    } else {
      await db.collection("penerimaan").updateOne(
        { id_penerimaan: doc.id_penerimaan, status: { $in: ["Estimasi", "Disetujui"] } },
        { $set: { status: "Dikerjakan" } }
      );
    }
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete("/progress/:id", async (req, res) => {
  try {
    const db = getDB();
    const result = await db.collection("progress_perbaikan").deleteOne({ id_progress: req.params.id });
    if (!result.deletedCount) {
      return res.status(404).json({ message: "Progress tidak ditemukan." });
    }
    res.json({ deleted: true, id_progress: req.params.id });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get("/teknisi", async (req, res) => {
  try {
    const db = getDB();
    const data = await db.collection("teknisi").aggregate([
      {
        $lookup: {
          from: "teknisi_keahlian",
          localField: "id_teknisi",
          foreignField: "id_teknisi",
          as: "keahlian"
        }
      },
      {
        $lookup: {
          from: "teknisi_sertifikasi",
          localField: "id_teknisi",
          foreignField: "id_teknisi",
          as: "sertifikasi"
        }
      },
      {
        $project: {
          _id: 0,
          id_teknisi: 1,
          nama: 1,
          no_telepon: 1,
          alamat_jalan: 1,
          kota: 1,
          tanggal_masuk: 1,
          keahlian: {
            $map: {
              input: "$keahlian",
              as: "k",
              in: { keahlian: "$$k.keahlian", tingkat_keahlian: "$$k.tingkat_keahlian" }
            }
          },
          jumlah_sertifikasi: { $size: "$sertifikasi" }
        }
      },
      { $sort: { id_teknisi: 1 } }
    ]).toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/teknisi", async (req, res) => {
  try {
    const db = getDB();
    const existing = await db.collection("teknisi").find({}, { projection: { id_teknisi: 1 } }).toArray();
    const id_teknisi = req.body.id_teknisi || nextId("TKN", existing, "id_teknisi", 3);
    const doc = {
      id_teknisi,
      nama: req.body.nama,
      no_telepon: req.body.no_telepon,
      alamat_jalan: req.body.alamat_jalan,
      kota: req.body.kota,
      tanggal_masuk: req.body.tanggal_masuk
    };
    await db.collection("teknisi").insertOne(doc);
    if (req.body.keahlian_awal) {
      await db.collection("teknisi_keahlian").insertOne({
        id_teknisi,
        keahlian: req.body.keahlian_awal,
        tingkat_keahlian: req.body.tingkat_keahlian || "Menengah",
        tahun_diperoleh: new Date().getFullYear()
      });
    }
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put("/teknisi/:id", async (req, res) => {
  try {
    const db = getDB();
    const update = {
      nama: req.body.nama,
      no_telepon: req.body.no_telepon,
      alamat_jalan: req.body.alamat_jalan,
      kota: req.body.kota,
      tanggal_masuk: req.body.tanggal_masuk
    };
    const result = await db.collection("teknisi").updateOne({ id_teknisi: req.params.id }, { $set: update });
    if (!result.matchedCount) {
      return res.status(404).json({ message: "Teknisi tidak ditemukan." });
    }
    res.json({ id_teknisi: req.params.id, ...update });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete("/teknisi/:id", async (req, res) => {
  try {
    const db = getDB();
    const result = await db.collection("teknisi").deleteOne({ id_teknisi: req.params.id });
    if (!result.deletedCount) {
      return res.status(404).json({ message: "Teknisi tidak ditemukan." });
    }
    await db.collection("teknisi_keahlian").deleteMany({ id_teknisi: req.params.id });
    await db.collection("teknisi_sertifikasi").deleteMany({ id_teknisi: req.params.id });
    res.json({ deleted: true, id_teknisi: req.params.id });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get("/absensi", async (req, res) => {
  try {
    const db = getDB();
    const tanggal = (req.query.tanggal || "").trim();
    const match = tanggal ? { tanggal } : {};
    const data = await db.collection("absensi_teknisi").aggregate([
      { $match: match },
      {
        $lookup: {
          from: "teknisi",
          localField: "id_teknisi",
          foreignField: "id_teknisi",
          as: "teknisi"
        }
      },
      { $unwind: { path: "$teknisi", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          id_absensi: 1,
          id_teknisi: 1,
          nama_teknisi: "$teknisi.nama",
          tanggal: 1,
          jam_masuk: 1,
          jam_keluar: 1,
          status_kehadiran: 1,
          keterangan: 1
        }
      },
      { $sort: { tanggal: -1, id_teknisi: 1 } }
    ]).toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/absensi", async (req, res) => {
  try {
    const db = getDB();
    const existing = await db.collection("absensi_teknisi").find({}, { projection: { id_absensi: 1 } }).toArray();
    const id_absensi = req.body.id_absensi || nextId("ABS", existing, "id_absensi", 3);
    const doc = {
      id_absensi,
      id_teknisi: req.body.id_teknisi,
      tanggal: req.body.tanggal,
      jam_masuk: req.body.jam_masuk || null,
      jam_keluar: req.body.jam_keluar || null,
      status_kehadiran: req.body.status_kehadiran,
      keterangan: req.body.keterangan || ""
    };
    await db.collection("absensi_teknisi").insertOne(doc);
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete("/absensi/:id", async (req, res) => {
  try {
    const db = getDB();
    const result = await db.collection("absensi_teknisi").deleteOne({ id_absensi: req.params.id });
    if (!result.deletedCount) {
      return res.status(404).json({ message: "Data absensi tidak ditemukan." });
    }
    res.json({ deleted: true, id_absensi: req.params.id });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get("/material", async (req, res) => {
  try {
    const db = getDB();
    const jenis = (req.query.jenis || "").trim();
    const onlyLow = req.query.low_stock === "true";
    const filter = {};
    if (jenis) {
      filter.jenis = jenis;
    }
    if (onlyLow) {
      filter.$expr = { $lte: ["$stok", "$stok_minimum"] };
    }
    const data = await db.collection("material").find(filter, { projection: { _id: 0 } }).sort({ id_material: 1 }).toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/material", async (req, res) => {
  try {
    const db = getDB();
    const existing = await db.collection("material").find({}, { projection: { id_material: 1 } }).toArray();
    const id_material = req.body.id_material || nextId("MTL", existing, "id_material", 3);
    const doc = {
      id_material,
      kode_material: req.body.kode_material,
      nama_material: req.body.nama_material,
      jenis: req.body.jenis,
      kode_warna: req.body.kode_warna || null,
      ukuran_kemasan: req.body.ukuran_kemasan || "1 unit",
      satuan: req.body.satuan,
      harga_satuan: Number(req.body.harga_satuan),
      stok: Number(req.body.stok),
      stok_minimum: Number(req.body.stok_minimum || 5)
    };
    await db.collection("material").insertOne(doc);
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put("/material/:id", async (req, res) => {
  try {
    const db = getDB();
    const update = {
      kode_material: req.body.kode_material,
      nama_material: req.body.nama_material,
      jenis: req.body.jenis,
      kode_warna: req.body.kode_warna || null,
      ukuran_kemasan: req.body.ukuran_kemasan || "1 unit",
      satuan: req.body.satuan,
      harga_satuan: Number(req.body.harga_satuan),
      stok: Number(req.body.stok),
      stok_minimum: Number(req.body.stok_minimum || 5)
    };
    const result = await db.collection("material").updateOne({ id_material: req.params.id }, { $set: update });
    if (!result.matchedCount) {
      return res.status(404).json({ message: "Material tidak ditemukan." });
    }
    res.json({ id_material: req.params.id, ...update });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete("/material/:id", async (req, res) => {
  try {
    const db = getDB();
    const result = await db.collection("material").deleteOne({ id_material: req.params.id });
    if (!result.deletedCount) {
      return res.status(404).json({ message: "Material tidak ditemukan." });
    }
    res.json({ deleted: true, id_material: req.params.id });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get("/supplier", async (req, res) => {
  try {
    const db = getDB();
    const data = await db.collection("supplier").aggregate([
      {
        $lookup: {
          from: "supplier_material",
          localField: "id_supplier",
          foreignField: "id_supplier",
          as: "katalog"
        }
      },
      {
        $project: {
          _id: 0,
          id_supplier: 1,
          nama_supplier: 1,
          kontak_person: 1,
          no_telepon: 1,
          email: 1,
          alamat_jalan: 1,
          kota: 1,
          jumlah_item_dipasok: { $size: "$katalog" }
        }
      },
      { $sort: { id_supplier: 1 } }
    ]).toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/supplier", async (req, res) => {
  try {
    const db = getDB();
    const existing = await db.collection("supplier").find({}, { projection: { id_supplier: 1 } }).toArray();
    const id_supplier = req.body.id_supplier || nextId("SUP", existing, "id_supplier", 3);
    const doc = {
      id_supplier,
      nama_supplier: req.body.nama_supplier,
      kontak_person: req.body.kontak_person,
      no_telepon: req.body.no_telepon,
      email: req.body.email || null,
      alamat_jalan: req.body.alamat_jalan,
      kota: req.body.kota
    };
    await db.collection("supplier").insertOne(doc);
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put("/supplier/:id", async (req, res) => {
  try {
    const db = getDB();
    const update = {
      nama_supplier: req.body.nama_supplier,
      kontak_person: req.body.kontak_person,
      no_telepon: req.body.no_telepon,
      email: req.body.email || null,
      alamat_jalan: req.body.alamat_jalan,
      kota: req.body.kota
    };
    const result = await db.collection("supplier").updateOne({ id_supplier: req.params.id }, { $set: update });
    if (!result.matchedCount) {
      return res.status(404).json({ message: "Supplier tidak ditemukan." });
    }
    res.json({ id_supplier: req.params.id, ...update });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete("/supplier/:id", async (req, res) => {
  try {
    const db = getDB();
    const result = await db.collection("supplier").deleteOne({ id_supplier: req.params.id });
    if (!result.deletedCount) {
      return res.status(404).json({ message: "Supplier tidak ditemukan." });
    }
    res.json({ deleted: true, id_supplier: req.params.id });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get("/pasokan", async (req, res) => {
  try {
    const db = getDB();
    const data = await db.collection("pasokan_material").aggregate([
      {
        $lookup: {
          from: "supplier",
          localField: "id_supplier",
          foreignField: "id_supplier",
          as: "supplier"
        }
      },
      { $unwind: { path: "$supplier", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "material",
          localField: "id_material",
          foreignField: "id_material",
          as: "material"
        }
      },
      { $unwind: { path: "$material", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          id_pasokan: 1,
          id_supplier: 1,
          nama_supplier: "$supplier.nama_supplier",
          id_material: 1,
          nama_material: "$material.nama_material",
          kode_warna: "$material.kode_warna",
          tanggal_pasok: 1,
          jumlah_masuk: 1,
          harga_beli_satuan: 1,
          total_nilai: { $multiply: ["$jumlah_masuk", "$harga_beli_satuan"] },
          no_faktur: 1,
          keterangan: 1
        }
      },
      { $sort: { tanggal_pasok: -1, id_pasokan: -1 } }
    ]).toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/pasokan", async (req, res) => {
  try {
    const db = getDB();
    const existing = await db.collection("pasokan_material").find({}, { projection: { id_pasokan: 1 } }).toArray();
    const id_pasokan = req.body.id_pasokan || nextId("PSK", existing, "id_pasokan", 3);
    const jumlah_masuk = Number(req.body.jumlah_masuk);
    const doc = {
      id_pasokan,
      id_supplier: req.body.id_supplier,
      id_material: req.body.id_material,
      tanggal_pasok: req.body.tanggal_pasok,
      jumlah_masuk,
      harga_beli_satuan: Number(req.body.harga_beli_satuan),
      no_faktur: req.body.no_faktur,
      keterangan: req.body.keterangan || ""
    };
    await db.collection("pasokan_material").insertOne(doc);
    await db.collection("material").updateOne(
      { id_material: doc.id_material },
      { $inc: { stok: jumlah_masuk } }
    );
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get("/pembayaran", async (req, res) => {
  try {
    const db = getDB();
    const data = await db.collection("pembayaran").aggregate([
      {
        $lookup: {
          from: "penerimaan",
          localField: "id_penerimaan",
          foreignField: "id_penerimaan",
          as: "penerimaan"
        }
      },
      { $unwind: { path: "$penerimaan", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "kendaraan",
          localField: "penerimaan.id_kendaraan",
          foreignField: "id_kendaraan",
          as: "kendaraan"
        }
      },
      { $unwind: { path: "$kendaraan", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          id_pembayaran: 1,
          id_penerimaan: 1,
          no_polisi: "$kendaraan.no_polisi",
          tanggal_bayar: 1,
          metode: 1,
          jumlah_bayar: 1,
          keterangan: 1
        }
      },
      { $sort: { tanggal_bayar: -1, id_pembayaran: -1 } }
    ]).toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/pembayaran", async (req, res) => {
  try {
    const db = getDB();
    const existing = await db.collection("pembayaran").find({}, { projection: { id_pembayaran: 1 } }).toArray();
    const id_pembayaran = req.body.id_pembayaran || nextId("BYR", existing, "id_pembayaran", 3);
    const doc = {
      id_pembayaran,
      id_penerimaan: req.body.id_penerimaan,
      tanggal_bayar: req.body.tanggal_bayar,
      metode: req.body.metode,
      jumlah_bayar: Number(req.body.jumlah_bayar),
      keterangan: req.body.keterangan || ""
    };
    await db.collection("pembayaran").insertOne(doc);
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete("/pembayaran/:id", async (req, res) => {
  try {
    const db = getDB();
    const result = await db.collection("pembayaran").deleteOne({ id_pembayaran: req.params.id });
    if (!result.deletedCount) {
      return res.status(404).json({ message: "Pembayaran tidak ditemukan." });
    }
    res.json({ deleted: true, id_pembayaran: req.params.id });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get("/laporan/agregasi", async (req, res) => {
  try {
    const db = getDB();
    const [
      pendapatanMetode,
      peringatanStok,
      rekapTeknisi,
      materialTerbanyak,
      pasokanSupplier,
      kerusakanTerbanyak,
      omzetKumulatif,
      durasiPerbaikan
    ] = await Promise.all([
      db.collection("pembayaran").aggregate([
        {
          $group: {
            _id: "$metode",
            jumlah_transaksi: { $sum: 1 },
            total_pendapatan: { $sum: "$jumlah_bayar" },
            rata_rata_bayar: { $avg: "$jumlah_bayar" }
          }
        },
        { $sort: { total_pendapatan: -1 } }
      ]).toArray(),
      db.collection("v_stok_kritis_supplier").find({}).toArray(),
      db.collection("v_performa_teknisi").find({}).toArray(),
      db.collection("penggunaan_material").aggregate([
        {
          $group: {
            _id: "$id_material",
            total_terpakai: { $sum: "$jumlah" },
            total_biaya_material: { $sum: { $multiply: ["$jumlah", "$harga_satuan"] } }
          }
        },
        {
          $lookup: {
            from: "material",
            localField: "_id",
            foreignField: "id_material",
            as: "mat"
          }
        },
        { $unwind: "$mat" },
        {
          $project: {
            _id: 0,
            id_material: "$_id",
            nama_material: "$mat.nama_material",
            jenis: "$mat.jenis",
            satuan: "$mat.satuan",
            total_terpakai: 1,
            total_biaya_material: 1
          }
        },
        { $sort: { total_biaya_material: -1 } },
        { $limit: 8 }
      ]).toArray(),
      db.collection("pasokan_material").aggregate([
        {
          $group: {
            _id: "$id_supplier",
            jumlah_pengiriman: { $sum: 1 },
            total_unit_masuk: { $sum: "$jumlah_masuk" },
            total_nilai_pasokan: { $sum: { $multiply: ["$jumlah_masuk", "$harga_beli_satuan"] } }
          }
        },
        {
          $lookup: {
            from: "supplier",
            localField: "_id",
            foreignField: "id_supplier",
            as: "sup"
          }
        },
        { $unwind: "$sup" },
        {
          $project: {
            _id: 0,
            id_supplier: "$_id",
            nama_supplier: "$sup.nama_supplier",
            kota: "$sup.kota",
            jumlah_pengiriman: 1,
            total_unit_masuk: 1,
            total_nilai_pasokan: 1
          }
        },
        { $sort: { total_nilai_pasokan: -1 } }
      ]).toArray(),
      db.collection("pemeriksaan").aggregate([
        {
          $group: {
            _id: "$id_kerusakan",
            frekuensi: { $sum: 1 }
          }
        },
        {
          $lookup: {
            from: "jenis_kerusakan",
            localField: "_id",
            foreignField: "id_kerusakan",
            as: "jk"
          }
        },
        { $unwind: "$jk" },
        {
          $project: {
            _id: 0,
            id_kerusakan: "$_id",
            nama_kerusakan: "$jk.nama_kerusakan",
            bagian_bodi: "$jk.bagian_bodi",
            kategori_perbaikan: "$jk.kategori_perbaikan",
            frekuensi: 1
          }
        },
        { $sort: { frekuensi: -1 } },
        { $limit: 6 }
      ]).toArray(),
      db.collection("pembayaran").aggregate([
        { $match: { tanggal_bayar: { $gte: "2026-01-01" } } },
        {
          $group: {
            _id: { $substrBytes: ["$tanggal_bayar", 0, 7] },
            pendapatan_bulan: { $sum: "$jumlah_bayar" },
            jumlah_transaksi: { $sum: 1 }
          }
        },
        {
          $setWindowFields: {
            sortBy: { _id: 1 },
            output: {
              pendapatan_kumulatif: {
                $sum: "$pendapatan_bulan",
                window: { documents: ["unbounded", "current"] }
              }
            }
          }
        }
      ]).toArray(),
      db.collection("penerimaan").aggregate([
        { $match: { status: "Selesai", tanggal_selesai: { $ne: null } } },
        {
          $project: {
            durasi_hari: {
              $dateDiff: {
                startDate: { $dateFromString: { dateString: "$tanggal_masuk" } },
                endDate: { $dateFromString: { dateString: "$tanggal_selesai" } },
                unit: "day"
              }
            }
          }
        },
        {
          $group: {
            _id: null,
            jumlah_order_selesai: { $sum: 1 },
            rata_rata_hari: { $avg: "$durasi_hari" },
            tercepat_hari: { $min: "$durasi_hari" },
            terlama_hari: { $max: "$durasi_hari" }
          }
        }
      ]).toArray()
    ]);

    res.json({
      pendapatan_metode: pendapatanMetode,
      peringatan_stok: peringatanStok,
      rekap_teknisi: rekapTeknisi,
      material_terbanyak: materialTerbanyak,
      pasokan_supplier: pasokanSupplier,
      kerusakan_terbanyak: kerusakanTerbanyak,
      omzet_kumulatif: omzetKumulatif,
      durasi_perbaikan: durasiPerbaikan[0] || null
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
