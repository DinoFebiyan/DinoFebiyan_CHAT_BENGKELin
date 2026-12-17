require('dotenv').config();
const db = require('../src/db');
const bcrypt = require('bcryptjs');

const JATIM_BENGKEL = [
  {
    nama_akun: 'Eko Wahyudi (Bengkel Surya Surabaya)',
    email: 'surabaya@bengkelin.id',
    password: 'bengkel123',
    nama_bengkel: 'Bengkel Surya Surabaya',
    alamat: 'Jl. Pemuda No. 34, Gubeng, Surabaya, Jawa Timur',
    nomor_wa: '6281234567811',
    latitude: -7.2654,
    longitude: 112.7508,
  },
  {
    nama_akun: 'Agus Santoso (Cak Rokhim Motor Malang)',
    email: 'malang@bengkelin.id',
    password: 'bengkel123',
    nama_bengkel: 'Cak Rokhim Motor Malang',
    alamat: 'Jl. Ijen No. 88, Klojen, Malang, Jawa Timur',
    nomor_wa: '6281234567812',
    latitude: -7.9666,
    longitude: 112.6326,
  },
  {
    nama_akun: 'H. Slamet (Bengkel Mandiri Sidoarjo)',
    email: 'sidoarjo@bengkelin.id',
    password: 'bengkel123',
    nama_bengkel: 'Bengkel Mandiri Sidoarjo',
    alamat: 'Jl. Gajah Mada No. 12, Sidoarjo, Jawa Timur',
    nomor_wa: '6281234567813',
    latitude: -7.4478,
    longitude: 112.7183,
  },
  {
    nama_akun: 'Bambang Irawan (Banyuwangi Service Center)',
    email: 'banyuwangi@bengkelin.id',
    password: 'bengkel123',
    nama_bengkel: 'Banyuwangi Service Center',
    alamat: 'Jl. Brawijaya No. 45, Giri, Banyuwangi, Jawa Timur',
    nomor_wa: '6281234567814',
    latitude: -8.2192,
    longitude: 114.3691,
  },
  {
    nama_akun: 'Junaidi (Jember Jaya Motor)',
    email: 'jember@bengkelin.id',
    password: 'bengkel123',
    nama_bengkel: 'Jember Jaya Motor',
    alamat: 'Jl. Jend. Sudirman No. 102, Patrang, Jember, Jawa Timur',
    nomor_wa: '6281234567815',
    latitude: -8.1724,
    longitude: 113.7011,
  },
  {
    nama_akun: 'Wahyudi (Kediri Speed Workshop)',
    email: 'kediri@bengkelin.id',
    password: 'bengkel123',
    nama_bengkel: 'Kediri Speed Workshop',
    alamat: 'Jl. Dhoho No. 56, Kota Kediri, Jawa Timur',
    nomor_wa: '6281234567816',
    latitude: -7.8166,
    longitude: 112.0115,
  },
  {
    nama_akun: 'Suwarto (Madiun Raya Motor)',
    email: 'madiun@bengkelin.id',
    password: 'bengkel123',
    nama_bengkel: 'Madiun Raya Motor',
    alamat: 'Jl. Pahlawan No. 22, Kartoharjo, Madiun, Jawa Timur',
    nomor_wa: '6281234567817',
    latitude: -7.6298,
    longitude: 111.5239,
  },
  {
    nama_akun: 'Hadi Kusuma (Gresik Coastal Service)',
    email: 'gresik@bengkelin.id',
    password: 'bengkel123',
    nama_bengkel: 'Gresik Coastal Service',
    alamat: 'Jl. Veteran No. 14, Kebomas, Gresik, Jawa Timur',
    nomor_wa: '6281234567818',
    latitude: -7.1593,
    longitude: 112.6515,
  },
  {
    nama_akun: 'Sutrisno (Pasuruan Express Motor)',
    email: 'pasuruan@bengkelin.id',
    password: 'bengkel123',
    nama_bengkel: 'Pasuruan Express Motor',
    alamat: 'Jl. Soekarno Hatta No. 40, Panggungrejo, Pasuruan, Jawa Timur',
    nomor_wa: '6281234567819',
    latitude: -7.6453,
    longitude: 112.9075,
  },
  {
    nama_akun: 'Mulyono (Probolinggo Motor Care)',
    email: 'probolinggo@bengkelin.id',
    password: 'bengkel123',
    nama_bengkel: 'Probolinggo Motor Care',
    alamat: 'Jl. Panglima Sudirman No. 78, Mayangan, Probolinggo, Jawa Timur',
    nomor_wa: '6281234567820',
    latitude: -7.7543,
    longitude: 113.2156,
  },
  {
    nama_akun: 'Rian Hidayat (Lumajang Sejahtera)',
    email: 'lumajang@bengkelin.id',
    password: 'bengkel123',
    nama_bengkel: 'Lumajang Sejahtera',
    alamat: 'Jl. S. Parman No. 25, Lumajang, Jawa Timur',
    nomor_wa: '6281234567821',
    latitude: -8.1311,
    longitude: 113.2246,
  },
  {
    nama_akun: 'Fauzi Rahman (Situbondo Motor Service)',
    email: 'situbondo@bengkelin.id',
    password: 'bengkel123',
    nama_bengkel: 'Situbondo Motor Service',
    alamat: 'Jl. Ahmad Yani No. 11, Situbondo, Jawa Timur',
    nomor_wa: '6281234567822',
    latitude: -7.7077,
    longitude: 114.0044,
  },
  {
    nama_akun: 'Dani Prasetyo (Bondowoso Auto Care)',
    email: 'bondowoso@bengkelin.id',
    password: 'bengkel123',
    nama_bengkel: 'Bondowoso Auto Care',
    alamat: 'Jl. Diponegoro No. 15, Bondowoso, Jawa Timur',
    nomor_wa: '6281234567823',
    latitude: -7.9156,
    longitude: 113.8214,
  },
];

async function seedJatim() {
  console.log('[INFO] Memulai migrasi database & seeding wilayah Jawa Timur...');

  // 1. Pastikan kolom latitude & longitude ada di tabel bengkel
  await db.query(`ALTER TABLE bengkel ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION`);
  await db.query(`ALTER TABLE bengkel ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION`);
  console.log('[OK] Kolom latitude & longitude terverifikasi di tabel bengkel.');

  for (const b of JATIM_BENGKEL) {
    // Cek apakah user email sudah ada
    const [existingUser] = await db.query('SELECT id FROM users WHERE email = ?', [b.email]);
    let userId;
    if (existingUser.length > 0) {
      userId = existingUser[0].id;
      // Update info user jika perlu
    } else {
      const hash = bcrypt.hashSync(b.password, 10);
      const [uRes] = await db.query(
        "INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, 'bengkel') RETURNING id",
        [b.nama_akun, b.email, hash]
      );
      userId = uRes[0].id;
    }

    // Cek apakah bengkel dengan user_id ini sudah ada
    const [existingBengkel] = await db.query('SELECT id FROM bengkel WHERE user_id = ?', [userId]);
    let bengkelId;
    if (existingBengkel.length > 0) {
      bengkelId = existingBengkel[0].id;
      // Update koordinat & data
      await db.query(
        `UPDATE bengkel SET nama_bengkel = ?, alamat = ?, nomor_wa = ?, latitude = ?, longitude = ?, status = 'active' WHERE user_id = ?`,
        [b.nama_bengkel, b.alamat, b.nomor_wa, b.latitude, b.longitude, userId]
      );
    } else {
      const [bRes] = await db.query(
        `INSERT INTO bengkel (user_id, nama_bengkel, alamat, nomor_wa, latitude, longitude, status) VALUES (?, ?, ?, ?, ?, ?, 'active') RETURNING id`,
        [userId, b.nama_bengkel, b.alamat, b.nomor_wa, b.latitude, b.longitude]
      );
      bengkelId = bRes[0].id;
    }

    // Pastikan bengkel ini memiliki minimal 3 layanan standar
    const [existingLayanan] = await db.query('SELECT COUNT(*) AS total FROM layanan WHERE bengkel_id = ?', [bengkelId]);
    if (Number(existingLayanan[0].total) === 0) {
      await db.query(
        `INSERT INTO layanan (bengkel_id, nama, kategori, harga, stok, deskripsi, image_url) VALUES
        (?, 'Tambal Ban Tubeless Darurat', 'Jasa Bengkel', 30000, 1, 'Penambalan tubeless cepat di lokasi mogok wilayah Jawa Timur.', '/image/TeknisiPerbaikan.jpg'),
        (?, 'Bensin Pertalite Antar (2L)', 'Bahan Bakar', 25000, 10, 'Layanan antar BBM darurat 2 liter ke lokasi Anda.', '/image/bensin.jpg'),
        (?, 'Oli Mesin Yamalube 10W-40', 'Suku Cadang & Oli', 50000, 8, 'Oli mesin original siap pasang di tempat.', '/image/OliYamalub.jpeg')`,
        [bengkelId, bengkelId, bengkelId]
      );
    }
  }

  console.log(`[OK] Berhasil melakukan seeding ${JATIM_BENGKEL.length} bengkel wilayah Jawa Timur dengan koordinat akurat.`);
  await db.getPool().end();
}

seedJatim().catch((err) => {
  console.error('[GAGAL SEED JATIM]', err);
  process.exit(1);
});
