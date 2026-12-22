import { useCallback, useEffect, useState } from 'react'
import { api } from './api'

// Jenjang Karier (22 Des 2026): info untuk semua anggota + posisi tiap anggota (diatur Koordinator/Secondline unit, GET/PUT /api/circle/karier).
// Isi diambil dari konsep jenjang karier circle. Ubah daftar di bawah bila aturannya berubah.
const OK = 'Memperoleh persetujuan Koordinator, Kepala Circle, dan Mentor'
const P = {
  ap: ['Admin Probation', 'Rp1,5–2 juta', 'Tahap pengenalan dan evaluasi sebelum menjadi Admin Tetap.', ['Menanggapi pesan klien sesuai SOP', 'Mencatat pesanan dan pembayaran klien', 'Mengisi Daily Sheet dengan pendampingan', 'Menyampaikan laporan pada setiap serah terima shift'], ['Lulus seleksi Admin', 'Menandatangani kontrak kerja dan NDA', 'Menyelesaikan panduan orientasi "Mulai di Sini"']],
  at: ['Admin Tetap', 'Rp2,5–3 juta', 'Mengelola operasional harian studio secara mandiri.', ['Melayani klien sejak percakapan awal hingga pesanan selesai', 'Mengelola akun penjualan studio', 'Memastikan Daily Sheet terisi lengkap dan tepat waktu', 'Berkoordinasi dengan Talent mengenai tenggat pengerjaan'], ['Menyelesaikan masa probation selama 3 bulan', 'Memenuhi target KPI pada bulan terakhir probation', 'Tidak memiliki catatan pelanggaran aturan studio', OK]],
  pm: ['Project Manager', 'Rp3–3,5 juta', 'Memastikan setiap pesanan selesai sesuai brief dan tenggat waktu.', ['Mengatur pembagian pesanan bersama Art Director dan Talent', 'Memantau progres dan mencegah keterlambatan', 'Memeriksa kesesuaian hasil dengan brief sebelum dikirim', 'Menangani revisi dan keluhan klien yang kompleks'], ['Menjabat sebagai Admin Tetap minimal 6 bulan', 'Memenuhi target KPI selama 3 bulan berturut-turut', 'Pernah mengelola satu proyek dari awal hingga selesai', OK]],
  sl: ['Second Line', 'Rp3,5–4 juta', 'Mendampingi Koordinator dan mewakilinya apabila berhalangan.', ['Membantu Koordinator mengelola kegiatan harian studio', 'Menyusun Weekly Report', 'Membimbing Admin baru', 'Mengambil keputusan operasional saat Koordinator berhalangan'], ['Menjabat sebagai Project Manager minimal 6 bulan', 'Menjaga jumlah pesanan terlambat di bawah batas studio', 'Berhasil membimbing minimal satu Admin', 'Posisi Second Line di studio tersedia (maksimal satu orang per studio)', OK]],
  kd: ['Koordinator Delegasi', 'Rp4–5 juta', 'Memimpin studio yang telah berjalan berdasarkan penunjukan circle.', ['Bertanggung jawab atas omzet, kas, dan tim studio', 'Menyusun Monthly Report', 'Menetapkan KPI dan mengevaluasi kinerja anggota', 'Menjaga ketahanan kas (runway) studio'], ['Menjabat sebagai Second Line minimal 6 bulan', 'Pernah mewakili Koordinator dengan hasil yang baik', 'Memahami arus kas dan proses tutup bulan', OK]],
  ma: ['Social Media Specialist', 'Rp4,3–5 juta', 'Mentor bagi Admin di beberapa studio. Gaji mengikuti jumlah studio yang didampingi dan hasil pendampingannya.', ['Menyusun strategi media sosial studio yang didampingi', 'Memberikan pelatihan kepada Admin di setiap studio', 'Mengevaluasi performa akun secara berkala', 'Menyusun modul dan panduan kerja'], ['Menjabat sebagai Second Line minimal 6 bulan', 'Memiliki hasil terukur dalam pengelolaan media sosial atau akun penjualan', 'Mampu mengajar dan menyusun modul', OK]],
  pa: ['Project Pribadi', 'Sesuai gaji terakhir', 'Tahap pengujian ide usaha sebelum diresmikan menjadi studio. Modal awal disediakan oleh circle, umumnya Rp10.000.000 hingga Rp15.000.000.', ['Menyusun konsep, layanan, dan target klien', 'Memperoleh klien pertama', 'Mencatat omzet dan biaya proyek', 'Melaporkan perkembangan kepada Kepala Circle'], ['Menjabat sebagai Second Line atau Art Director. Project Manager dan Senior Artist dapat mengajukan apabila posisi tersebut telah terisi', 'Mengajukan proposal proyek', 'Mempertahankan kinerja pada pekerjaan utama', OK]],
  ks: ['Koordinator Studio', 'Rp4–5 juta', 'Memimpin studio yang berkembang dari Project Pribadi.', ['Menentukan arah dan layanan studio', 'Merekrut dan membina tim', 'Bertanggung jawab atas omzet dan kas studio', 'Mengembalikan modal awal kepada circle', 'Menyampaikan laporan bulanan kepada circle'], ['Memiliki kas proyek minimal Rp100.000.000, di luar modal dari circle', 'Mencapai omzet di atas $1.000 per bulan selama 3 bulan berturut-turut', 'Memiliki omzet yang menutup biaya bulanan proyek', 'Bersedia mengembalikan modal awal kepada circle', OK]],
  tm: ['Talent Magang Kerja', 'Rp1,5–2 juta', 'Tahap pengenalan standar karya dan alur kerja studio.', ['Mengerjakan pesanan sederhana sesuai arahan', 'Melakukan revisi berdasarkan masukan', 'Mematuhi jadwal dan tenggat waktu', 'Mempelajari modul teknis'], ['Lulus seleksi portofolio', 'Menandatangani kontrak kerja dan NDA', 'Menyelesaikan panduan orientasi "Mulai di Sini"']],
  tt: ['Talent / Artist Tetap', 'Rp2,5–3 juta', 'Mengerjakan pesanan klien secara mandiri.', ['Mengerjakan pesanan sesuai brief', 'Menjaga kualitas dan ketepatan waktu', 'Memperbarui status pengerjaan pesanan', 'Memberikan masukan teknis kepada Admin'], ['Menyelesaikan masa magang selama 3 bulan', 'Memenuhi target produksi, ketepatan waktu, revisi, dan kelulusan QC pertama', 'Tidak memiliki catatan pelanggaran aturan studio', OK]],
  sa: ['Senior Artist', 'Rp3–3,5 juta', 'Menangani pesanan dengan tingkat kesulitan yang lebih tinggi.', ['Mengerjakan pesanan yang kompleks atau bernilai besar', 'Membimbing Talent Magang Kerja', 'Melakukan pemeriksaan awal sebelum QC akhir', 'Memberikan estimasi waktu pengerjaan kepada Admin'], ['Menjabat sebagai Talent / Artist Tetap minimal 6 bulan', 'Memenuhi target produksi dan tepat waktu selama 3 bulan berturut-turut', 'Memiliki tingkat revisi rendah dan lulus QC pertama', OK]],
  ad: ['Art Director', 'Rp3,5–4 juta', 'Menjaga kualitas dan arah karya studio.', ['Menetapkan standar dan gaya karya studio', 'Melakukan QC akhir sebelum hasil dikirim', 'Memberikan arahan artistik kepada Talent dan freelancer', 'Menangani proyek berskala besar'], ['Menjabat sebagai Senior Artist minimal 6 bulan', 'Memenuhi target produksi dan tepat waktu', 'Memiliki tingkat revisi rendah dan lulus QC pertama', 'Pernah membimbing Talent Magang Kerja', OK, 'Posisi Art Director di studio tersedia (maksimal satu orang per studio)']],
  mt: ['Mentor Teknis', 'Rp4,3–5 juta', 'Mentor bagi Talent di beberapa studio. Gaji mengikuti jumlah studio yang didampingi dan hasil pendampingannya.', ['Memberikan pelatihan kepada Talent di studio yang didampingi', 'Menyusun modul teknis', 'Mengevaluasi kualitas karya secara berkala', 'Mendampingi studio dalam proyek yang kompleks'], ['Menjabat sebagai Art Director minimal 6 bulan', 'Mampu mengajar dan menyusun modul', 'Memiliki karya yang menjadi acuan di studio', OK]],
}
const ANAK = { ap: ['at'], at: ['pm'], pm: ['sl'], sl: ['kd', 'ma', 'pa'], tm: ['tt'], tt: ['sa'], sa: ['ad'], ad: ['mt', 'pa'], pa: ['ks'] }
const INDUK = { at: 'ap', pm: 'at', sl: 'pm', kd: 'sl', ma: 'sl', tt: 'tm', sa: 'tt', ad: 'sa', mt: 'ad', ks: 'pa' }
const URUT = ['ap', 'at', 'pm', 'sl', 'kd', 'ma', 'tm', 'tt', 'sa', 'ad', 'mt', 'pa', 'ks']
const LV = { ap: 1, at: 2, pm: 3, sl: 4, tm: 1, tt: 2, sa: 3, ad: 4 }
const BARIS = [['Rp1,5–2 juta', 'ap', 'tm'], ['Rp2,5–3 juta', 'at', 'tt'], ['Rp3–3,5 juta', 'pm', 'sa'], ['Rp3,5–4 juta', 'sl', 'ad']]
const LAJUR = [['Lanjutan Jalur Admin', 'Koordinator atau mentor', ['kd', 'ma'], ''], ['Mendirikan Studio', 'Terbuka bagi kedua jalur', ['pa', 'ks'], 'pink'], ['Lanjutan Jalur Talent', 'Mentor', ['mt'], '']]
const ATURAN = [
  ['Angka adalah perkiraan', 'Gaji tiap studio bisa berbeda. Bonus belum termasuk.'],
  ['Gaji tidak akan turun', 'Saat naik posisi, gaji minimal sama dengan sebelumnya.'],
  ['Lulus probation atau magang kerja', 'Gaji langsung naik ke Level 2, bisa sampai Rp3 juta.'],
  ['Level 3 ke atas', 'Kenaikan gaji menyesuaikan kemampuan studio dan persetujuan Kepala Circle.'],
  ['Koordinator', 'Gaji ditentukan oleh studio masing-masing.'],
  ['Magang sekolah', 'Tidak termasuk dalam jenjang karier ini.'],
]

const LABEL = { now: 'Posisimu', done: 'Sudah dilewati', next: 'Tahap berikutnya' }
function Simpul({ id, buka, kecil, status }) {
  return (
    <button type="button" className={'jk-simpul ' + (status ?? '')} onClick={() => buka(id)}>
      <span className="jk-ikon d">{status === 'done' ? '✓' : status === 'now' ? '★' : LV[id] ?? 5}</span>
      <strong>{P[id][0]}</strong>
      {kecil && <small className="redup">{P[id][1]}</small>}
      {status && <small className="jk-label">{LABEL[status]}</small>}
    </button>
  )
}
function AturTim({ studioId, tim, segarkan }) {
  const [ket, setKet] = useState('')
  const ubah = async (userId, posisi) => { setKet(''); try { await api(`/api/circle/karier/${userId}`, { method: 'PUT', body: { studioId, posisi } }); setKet('Tersimpan'); segarkan() } catch (e) { setKet(e.message) } }
  return (
    <section className="panel" style={{ marginTop: 14 }}>
      <h3 style={{ marginTop: 0 }}>Atur posisi tim</h3>
      <p className="redup kecil" style={{ marginTop: 0 }}>Pilih posisi tiap anggota. Anggota langsung melihat posisinya di halaman ini.{ket && <> <b>{ket}</b></>}</p>
      <div className="jk-tim">
        {tim.map(t => (
          <label key={t.id} className="jk-tim-baris"><span>{t.nama}</span>
            <select value={t.posisiKarier ?? ''} onChange={e => ubah(t.id, e.target.value)} aria-label={`Posisi ${t.nama}`}>
              <option value="">Belum diatur</option>
              {URUT.map(k => <option key={k} value={k}>{`Level ${LV[k] ?? 5} · ${P[k][0]}`}</option>)}
            </select>
          </label>
        ))}
      </div>
    </section>
  )
}

export default function JenjangKarier({ studioId }) {
  const [pilih, setPilih] = useState(null), [d, setD] = useState(null)
  const muat = useCallback(() => api(`/api/circle/karier${studioId ? `?studioId=${studioId}` : ''}`).then(setD).catch(() => setD({ posisi: null, kelola: false, tim: [] })), [studioId])
  useEffect(() => { muat() }, [muat])
  const kini = d?.posisi && P[d.posisi] ? d.posisi : null
  const sudah = new Set(); for (let x = kini && INDUK[kini]; x; x = INDUK[x]) sudah.add(x)
  const lanjut = kini ? ANAK[kini] ?? [] : []
  const status = (id) => id === kini ? 'now' : sudah.has(id) ? 'done' : lanjut.includes(id) ? 'next' : null
  useEffect(() => { if (!pilih) return; const f = (e) => { if (e.key === 'Escape') setPilih(null) }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [pilih])
  const q = pilih ? P[pilih] : null
  return (
    <div className="jk">
      <h2 style={{ marginTop: 0 }}>Jenjang karier</h2>
      <p className="sub" style={{ marginTop: 0 }}>Jalur Admin dan jalur Talent setara di setiap level. Klik salah satu posisi untuk melihat syarat dan tanggung jawabnya.</p>

      <section className="jk-hero" aria-live="polite">
        {!d ? <span className="redup">Memuat…</span> : kini ? <>
          <div style={{ flex: '1 1 220px' }}><span className="kecil">Posisimu sekarang · Level {LV[kini] ?? 5}</span><div className="d jk-hero-judul">{P[kini][0]}</div></div>
          <div style={{ flex: '2 1 280px' }}>{lanjut.length ? <>Tahap berikutnya: <b>{lanjut.map(x => P[x][0]).join(' atau ')}</b><br /><small>Klik posisi itu di bawah untuk melihat syaratnya.</small></> : <b>Kamu sudah di tahap akhir jalur ini.</b>}</div>
          {lanjut.length === 1 && <button type="button" className="btn kecil" onClick={() => setPilih(lanjut[0])}>Lihat syarat</button>}
        </> : <div>Posisimu belum diatur. Minta Koordinator studiomu mengaturnya di halaman ini.</div>}
      </section>

      <section className="panel">
        <div className="jk-baris jk-kepala"><h3>Jalur Admin</h3><span /><h3>Jalur Talent</h3></div>
        {BARIS.map(([gaji, a, t], i) => (
          <div key={a} className="jk-baris">
            <div className="jk-sel">{i > 0 && <i className={'jk-garis' + (sudah.has(a) || kini === a ? ' on' : '')} />}<Simpul id={a} buka={setPilih} status={status(a)} /></div>
            <div className="jk-tengah"><div><strong>Level {i + 1}</strong><br />{gaji}</div></div>
            <div className="jk-sel">{i > 0 && <i className={'jk-garis' + (sudah.has(t) || kini === t ? ' on' : '')} />}<Simpul id={t} buka={setPilih} status={status(t)} /></div>
          </div>
        ))}
        <div className="jk-pilihan">Level 5: Pilihan pengembangan karier</div>
        <div className="jk-lajur">
          {LAJUR.map(([judul, ket, ids, warna]) => (
            <div key={judul} className={'jk-lajur-kotak ' + warna}>
              <strong>{judul}</strong><br /><small className="redup">{ket}</small>
              <div className="jk-lajur-isi">{ids.map(id => <Simpul key={id} id={id} buka={setPilih} kecil status={status(id)} />)}</div>
            </div>
          ))}
        </div>
      </section>

      {d?.kelola && d.tim.length > 0 && <AturTim studioId={studioId} tim={d.tim} segarkan={muat} />}

      <section className="panel" style={{ marginTop: 14 }}>
        <h3 style={{ marginTop: 0 }}>Ketentuan gaji</h3>
        <ul className="jk-aturan">{ATURAN.map(([j, t]) => <li key={j}><strong>{j}</strong><br /><span className="redup">{t}</span></li>)}</ul>
      </section>

      {q && (
        <div className="modal-latar" onMouseDown={e => { if (e.target === e.currentTarget) setPilih(null) }}>
          <div className="modal ws-modal" role="dialog" aria-modal="true" aria-label={q[0]}>
            <button type="button" className="ws-tutup" onClick={() => setPilih(null)} aria-label="Tutup">×</button>
            {status(pilih) && <span className="ws-p">{LABEL[status(pilih)]}</span>}
            <h3 style={{ marginTop: 6 }}>{q[0]}</h3>
            <p style={{ marginTop: 0 }}>{q[2]}</p>
            <div className="ws-info">
              <div><span>Level</span><b>{LV[pilih] ?? 5}</b></div>
              <div><span>Kisaran gaji per bulan</span><b>{q[1]}</b></div>
            </div>
            <h4>Syarat</h4>
            <ul className="jk-daftar">{q[4].map(t => <li key={t}>{t}</li>)}</ul>
            <h4>Tanggung jawab</h4>
            <ul className="jk-daftar">{q[3].map(t => <li key={t}>{t}</li>)}</ul>
            <p className="redup kecil">Syarat diperiksa oleh Koordinator, Kepala Circle, dan Mentor.</p>
          </div>
        </div>
      )}
    </div>
  )
}
