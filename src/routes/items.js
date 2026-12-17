const express = require('express');
const db = require('../db');
const { KATEGORI, isServiceKategori, requireRole } = require('../helpers');

const router = express.Router();

// Endpoint pencarian bengkel terdekat berdasarkan Haversine formula
router.get('/nearest-bengkel', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);

    const [rows] = await db.query(
      `SELECT id, nama_bengkel, alamat, nomor_wa, latitude, longitude, created_at
       FROM bengkel
       WHERE status = 'active'`
    );

    let list = rows.map((b) => {
      let distance = null;
      if (!isNaN(lat) && !isNaN(lng) && b.latitude !== null && b.longitude !== null) {
        const R = 6371;
        const dLat = ((b.latitude - lat) * Math.PI) / 180;
        const dLon = ((b.longitude - lng) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos((lat * Math.PI) / 180) *
            Math.cos((b.latitude * Math.PI) / 180) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        distance = Number((R * c).toFixed(1));
      }
      return { ...b, distance };
    });

    list.sort((a, b) => {
      if (a.distance !== null && b.distance !== null) return a.distance - b.distance;
      if (a.distance !== null) return -1;
      if (b.distance !== null) return 1;
      return a.id - b.id;
    });

    res.json({ bengkel: list });
  } catch (err) {
    res.status(500).json({ error: 'Gagal mencari bengkel terdekat.' });
  }
});

// Endpoint publik daftar bengkel active beserta latitude & longitude untuk Haversine
router.get('/bengkel-list', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT id, nama_bengkel, alamat, nomor_wa, latitude, longitude, created_at
       FROM bengkel
       WHERE status = 'active'
       ORDER BY id ASC`
    );
    res.json({ bengkel: rows });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat daftar bengkel.' });
  }
});

// Bengkel mitra terlama (paling terpercaya) untuk tombol Panggil Darurat
router.get('/emergency-bengkel', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT b.nama_bengkel, b.nomor_wa, b.alamat, b.created_at
       FROM bengkel b
       WHERE b.status = 'active'
       ORDER BY b.created_at ASC, b.id ASC
       LIMIT 1`
    );
    if (!rows.length) return res.status(404).json({ error: 'Belum ada mitra bengkel aktif.' });
    res.json({ bengkel: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat bengkel darurat.' });
  }
});

// Katalog publik (tanpa login) — hanya bengkel berstatus active
router.get('/items', async (req, res) => {
  try {
    const { q, kategori, sort, lat, lng } = req.query;
    let sql = `
      SELECT l.id, l.bengkel_id, l.nama, l.kategori, l.harga, l.stok, l.deskripsi,
             l.image_url, b.nama_bengkel, b.nomor_wa, b.alamat, b.latitude, b.longitude
      FROM layanan l
      JOIN bengkel b ON b.id = l.bengkel_id
      WHERE b.status = 'active'`;
    const params = [];

    if (q) {
      sql += ' AND (l.nama LIKE ? OR l.deskripsi LIKE ? OR l.kategori LIKE ?)';
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (kategori && KATEGORI.includes(kategori)) {
      sql += ' AND l.kategori = ?';
      params.push(kategori);
    }
    sql += ' ORDER BY l.id ASC';

    const [rows] = await db.query(sql, params);

    let items = rows.map((item) => {
      let distance = null;
      const userLat = parseFloat(lat);
      const userLng = parseFloat(lng);
      if (!isNaN(userLat) && !isNaN(userLng) && item.latitude !== null && item.longitude !== null) {
        const R = 6371;
        const dLat = ((item.latitude - userLat) * Math.PI) / 180;
        const dLon = ((item.longitude - userLng) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos((userLat * Math.PI) / 180) *
            Math.cos((item.latitude * Math.PI) / 180) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        distance = Number((R * c).toFixed(1));
      }
      return { ...item, distance };
    });

    if (sort === 'nearest') {
      items.sort((a, b) => {
        if (a.distance !== null && b.distance !== null) return a.distance - b.distance;
        if (a.distance !== null) return -1;
        if (b.distance !== null) return 1;
        return a.id - b.id;
      });
    } else if (sort === 'price-asc') items.sort((a, b) => a.harga - b.harga);
    else if (sort === 'price-desc') items.sort((a, b) => b.harga - a.harga);
    else if (sort === 'stock-desc') items.sort((a, b) => b.stok - a.stok);

    res.json({ items, kategori: KATEGORI });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat katalog.' });
  }
});

// Katalog milik bengkel yang sedang login (termasuk bengkel non-aktif)
router.get('/my-items', requireRole('bengkel'), async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT l.* FROM layanan l
       JOIN bengkel b ON b.id = l.bengkel_id
       WHERE b.user_id = ?
       ORDER BY l.id DESC`,
      [req.session.user.id]
    );
    res.json({ items: rows, kategori: KATEGORI });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat layanan.' });
  }
});

// Tambah layanan â€” HANYA bengkel
router.post('/items', requireRole('bengkel'), async (req, res) => {
  try {
    const { nama, kategori, harga, stok, deskripsi, image_url } = req.body || {};
    const err = validateItem({ nama, kategori, harga, stok, deskripsi });
    if (err) return res.status(400).json({ error: err });

    const [b] = await db.query('SELECT id FROM bengkel WHERE user_id = ?', [req.session.user.id]);
    if (!b.length) return res.status(403).json({ error: 'Profil bengkel tidak ditemukan.' });

    const stokFinal = normalizeStok(kategori, stok);
    await db.query(
      `INSERT INTO layanan (bengkel_id, nama, kategori, harga, stok, deskripsi, image_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        b[0].id,
        nama.trim(),
        kategori,
        Math.max(0, Math.floor(Number(harga) || 0)),
        stokFinal,
        deskripsi.trim(),
        image_url || null,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Gagal menambah layanan.' });
  }
});

// Update layanan â€” HANYA pemilik bengkel
router.put('/items/:id', requireRole('bengkel'), async (req, res) => {
  try {
    const { nama, kategori, harga, stok, deskripsi, image_url } = req.body || {};
    const err = validateItem({ nama, kategori, harga, stok, deskripsi });
    if (err) return res.status(400).json({ error: err });

    const [own] = await db.query(
      `SELECT l.id FROM layanan l JOIN bengkel b ON b.id = l.bengkel_id
       WHERE l.id = ? AND b.user_id = ?`,
      [req.params.id, req.session.user.id]
    );
    if (!own.length) return res.status(404).json({ error: 'Layanan tidak ditemukan.' });

    const stokFinal = normalizeStok(kategori, stok);
    await db.query(
      `UPDATE layanan SET nama=?, kategori=?, harga=?, stok=?, deskripsi=?, image_url=?
       WHERE id = ?`,
      [
        nama.trim(),
        kategori,
        Math.max(0, Math.floor(Number(harga) || 0)),
        stokFinal,
        deskripsi.trim(),
        image_url || null,
        req.params.id,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memperbarui layanan.' });
  }
});

// Hapus layanan HANYA pemilik bengkel
router.delete('/items/:id', requireRole('bengkel'), async (req, res) => {
  try {
    const [own] = await db.query(
      `SELECT l.id FROM layanan l JOIN bengkel b ON b.id = l.bengkel_id
       WHERE l.id = ? AND b.user_id = ?`,
      [req.params.id, req.session.user.id]
    );
    if (!own.length) return res.status(404).json({ error: 'Layanan tidak ditemukan.' });

    await db.query('DELETE FROM layanan WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus layanan.' });
  }
});

function validateItem({ nama, kategori, harga, stok, deskripsi }) {
  if (!nama || !nama.trim()) return 'Nama layanan wajib diisi.';
  if (!KATEGORI.includes(kategori)) return 'Kategori tidak valid.';
  const h = Number(harga);
  if (!Number.isFinite(h) || h < 0) return 'Harga harus angka >= 0.';
  const s = Number(stok);
  if (!Number.isFinite(s) || s < 0) return 'Ketersediaan/stok tidak valid.';
  if (isServiceKategori(kategori) && s > 1) return 'Layanan jasa hanya bisa Tersedia (1) atau Tidak (0).';
  if (!isServiceKategori(kategori) && !Number.isInteger(s)) return 'Stok harus bilangan bulat >= 0.';
  if (!deskripsi || !deskripsi.trim()) return 'Deskripsi wajib diisi.';
  return null;
}

// Kategori jasa hanya mengenal "tersedia (1)" atau "tidak (0)", bukan jumlah stok
function normalizeStok(kategori, stok) {
  const s = Number(stok) || 0;
  if (isServiceKategori(kategori)) return s > 0 ? 1 : 0;
  return Math.max(0, Math.floor(s));
}

module.exports = router;
