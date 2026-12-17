const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireRole, normalizeWa, waValid, BENGKEL_STATUS } = require('../helpers');

const router = express.Router();

// Daftar bengkel + statistik — HANYA admin
router.get('/bengkel', requireRole('admin'), async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT b.id, b.nama_bengkel, b.nomor_wa, b.alamat, b.status, b.created_at,
              u.nama AS nama_akun, u.email, COUNT(l.id) AS total_layanan,
              COALESCE(SUM(CASE WHEN l.kategori NOT IN ('Jasa Bengkel', 'Kunci Serep') THEN l.stok ELSE 0 END), 0) AS total_stok
       FROM bengkel b
       JOIN users u ON u.id = b.user_id
       LEFT JOIN layanan l ON l.bengkel_id = b.id
       GROUP BY b.id, u.nama, u.email
       ORDER BY CASE b.status
         WHEN 'pending' THEN 1
         WHEN 'active' THEN 2
         WHEN 'rejected' THEN 3
         ELSE 4
       END, b.id DESC`
    );
    res.json({ bengkel: rows });
  } catch (err) {
    console.error('[ADMIN GET /bengkel ERROR]', err);
    res.status(500).json({ error: 'Gagal memuat data bengkel.' });
  }
});

// Tambah bengkel — HANYA admin
router.post('/bengkel', requireRole('admin'), async (req, res) => {
  try {
    const { nama_akun, email, password, nama_bengkel, nomor_wa, alamat, latitude, longitude } = req.body || {};
    if (!nama_akun || !nama_akun.trim()) return res.status(400).json({ error: 'Nama akun wajib diisi.' });
    if (!nama_bengkel || !nama_bengkel.trim()) return res.status(400).json({ error: 'Nama bengkel wajib diisi.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '')) return res.status(400).json({ error: 'Email tidak valid.' });
    if (!password || password.length < 6) return res.status(400).json({ error: 'Password minimal 6 karakter.' });
    const wa = normalizeWa(nomor_wa);
    if (!waValid(wa)) return res.status(400).json({ error: 'Nomor WhatsApp tidak valid (contoh: 6281234567890).' });

    const [exists] = await db.query('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
    if (exists.length) return res.status(409).json({ error: 'Email sudah terdaftar.' });

    const lat = latitude !== '' && latitude != null ? parseFloat(latitude) : null;
    const lng = longitude !== '' && longitude != null ? parseFloat(longitude) : null;

    const hash = await bcrypt.hash(password, 10);
    const [u] = await db.query(
        "INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, 'bengkel') RETURNING id",
      [nama_akun.trim(), email.toLowerCase(), hash]
    );
    await db.query(
        "INSERT INTO bengkel (user_id, nama_bengkel, nomor_wa, alamat, latitude, longitude, status) VALUES (?, ?, ?, ?, ?, ?, 'active') RETURNING id",
      [u.insertId, nama_bengkel.trim(), wa, String(alamat || '').trim(), isNaN(lat) ? null : lat, isNaN(lng) ? null : lng]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Gagal menambah bengkel.' });
  }
});

// Setujui / tolak / ajukan ulang status bengkel — HANYA admin
router.put('/bengkel/:id/status', requireRole('admin'), async (req, res) => {
  try {
    const status = req.body && req.body.status;
    if (!BENGKEL_STATUS.includes(status)) {
      return res.status(400).json({ error: 'Status tidak valid.' });
    }

    const [bInfo] = await db.query('SELECT b.nama_bengkel, b.nomor_wa, u.email FROM bengkel b JOIN users u ON u.id = b.user_id WHERE b.id = ?', [req.params.id]);
    
    if (status === 'rejected') {
      let waUrl = null;
      if (bInfo.length && bInfo[0].nomor_wa) {
        const wa = bInfo[0].nomor_wa;
        const namaBengkel = bInfo[0].nama_bengkel;
        const text = `Halo ${namaBengkel}, mohon maaf pendaftaran mitra bengkel Anda di BENGKELIN! belum dapat disetujui (ditolak).`;
        waUrl = `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
      }

      if (bInfo.length) {
        const [b] = await db.query('SELECT user_id FROM bengkel WHERE id = ?', [req.params.id]);
        if (b.length) {
          await db.query('DELETE FROM users WHERE id = ? AND role = \'bengkel\'', [b[0].user_id]);
        }
      } else {
        return res.status(404).json({ error: 'Bengkel tidak ditemukan.' });
      }
      return res.json({ ok: true, deleted: true, waUrl, message: 'Pendaftaran bengkel ditolak dan dihapus.' });
    }

    const [r] = await db.query('UPDATE bengkel SET status = ? WHERE id = ?', [status, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Bengkel tidak ditemukan.' });

    let waUrl = null;
    if (bInfo.length && bInfo[0].nomor_wa) {
      const wa = bInfo[0].nomor_wa;
      const namaBengkel = bInfo[0].nama_bengkel;
      let text = '';
      if (status === 'active') {
        text = `Halo ${namaBengkel}, pendaftaran mitra bengkel Anda di BENGKELIN! telah DISETUJUI oleh Admin. Silakan login ke dashboard bengkel Anda.`;
      } else if (status === 'suspended') {
        text = `Halo ${namaBengkel}, status kemitraan bengkel Anda di BENGKELIN! telah dinonaktifkan sementara oleh Admin.`;
      }
      waUrl = `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
    }

    res.json({ ok: true, waUrl });
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengubah status bengkel.' });
  }
});

// Hapus bengkel (beserta akun & katalognya) — HANYA admin (hanya jika bengkel status suspended / nonaktif)
router.delete('/bengkel/:id', requireRole('admin'), async (req, res) => {
  try {
    const [b] = await db.query('SELECT user_id, status FROM bengkel WHERE id = ?', [req.params.id]);
    if (!b.length) return res.status(404).json({ error: 'Bengkel tidak ditemukan.' });
    if (b[0].status !== 'suspended') {
      return res.status(400).json({ error: 'Bengkel hanya dapat dihapus jika statusnya sudah Nonaktif (suspended).' });
    }
    await db.query('DELETE FROM users WHERE id = ? AND role = \'bengkel\'', [b[0].user_id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus bengkel.' });
  }
});

// Statistik global — HANYA admin
router.get('/stats', requireRole('admin'), async (req, res) => {
  try {
    const [[stats]] = await db.query(
      `SELECT
        (SELECT COUNT(*) FROM bengkel WHERE status='active') AS total_bengkel,
        (SELECT COUNT(*) FROM bengkel WHERE status='pending') AS total_pending,
        (SELECT COUNT(*) FROM layanan) AS total_layanan,
        (SELECT COALESCE(SUM(stok), 0) FROM layanan WHERE kategori NOT IN ('Jasa Bengkel', 'Kunci Serep')) AS total_stok`
    );
    res.json({ stats });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat statistik.' });
  }
});

module.exports = router;
