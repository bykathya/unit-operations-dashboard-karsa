import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatRp } from './format'
import { api, ambilToken } from './api'

// WORKSPACE PM & PH (22 Des 2026, mengikuti artifact "Konsep PM & PH Sorai" yang disetujui pemilik).
// Mode 'papan' = Workspace (semua card). Mode 'tugas' = Tugas illustrator (tab per illustrator untuk admin).
// Admin membuka card → halaman Detail card. Illustrator (dan semua card di Tugas illustrator) → jendela card ala Trello.
// Semua gambar workflow disimpan di web (folder privat server, dibuka dengan token login). Source file tetap di Drive.
const DASAR_NAMA = { TODO: 'To Do', SKETCH: 'Sketch', LINEART: 'Line Art', BASE: 'Base Color', RENDER: 'Rendering', TUNGGU: 'Waiting for Approval', REVISI: 'Revision', APPROVED: 'Final di-approve', DONE: 'Done' }
export const NAMA_TAHAP = { ...DASAR_NAMA }
export const TAHAP_KERJA = ['SKETCH', 'LINEART', 'BASE', 'RENDER']
const KOLOM = [['TODO'], ['SKETCH'], ['LINEART'], ['BASE'], ['RENDER'], ['TUNGGU', 'tunggu'], ['REVISI', 'revisi'], ['DONE', 'done']]
// 29 Des 2026: nama tahap dan urutan tahap kerja per studio (dikirim server sebagai alur), dipasang setiap data studio dimuat
export function pakaiAlur(al) {
  for (const t of Object.keys(NAMA_TAHAP)) delete NAMA_TAHAP[t]
  Object.assign(NAMA_TAHAP, DASAR_NAMA, al?.nama ?? {})
  const w = al?.kerja?.length ? al.kerja.map(c => c.kunci) : ['SKETCH', 'LINEART', 'BASE', 'RENDER']
  TAHAP_KERJA.splice(0, TAHAP_KERJA.length, ...w)
  KOLOM.splice(0, KOLOM.length, ['TODO'], ...w.map(t => [t]), ['TUNGGU', 'tunggu'], ['REVISI', 'revisi'], ['DONE', 'done'])
}
const tahapAkhir = () => TAHAP_KERJA[TAHAP_KERJA.length - 1]
const kolomDari = (t) => (t === 'APPROVED' ? 'DONE' : t)
// Jadwal untuk orang ini pada tanggal itu. Card dengan dua illustrator: jadwal salah satunya berlaku untuk keduanya
const dijadwal = (k, uid, tgl) => k.jadwal.some(j => j.tanggal === tgl && (j.userId === uid || [k.illustratorId, ...(k.illustratorLain ?? [])].includes(uid) && [k.illustratorId, ...(k.illustratorLain ?? [])].includes(j.userId)))
const tglWib = (d) => new Date(new Date(d).getTime() + 7 * 3600000).toISOString().slice(0, 10)
// Tugas illustrator: card dari Timeline orang itu yang sudah di-approve admin masuk "Timeline Done" selama 24 jam
const timelineDone = (k, uid, hari) => {
  if (!k.approvePada) return false
  const tgl = tglWib(k.approvePada)
  if (!dijadwal(k, uid, tgl)) return false
  return tgl === hari || !dijadwal(k, uid, hari)
}
const timelineAktif = (k, uid, hari) => dijadwal(k, uid, hari) && !timelineDone(k, uid, hari)
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const BLN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
export const tglPendek = (d) => { if (!d) return '—'; const x = new Date(d); return isNaN(x) ? '—' : `${String(x.getUTCDate()).padStart(2, '0')} ${BLN[x.getUTCMonth()]}` }
const tglPanjang = (d) => { if (!d) return '—'; const x = new Date(d); return isNaN(x) ? '—' : `${x.getUTCDate()} ${BLN_PANJANG[x.getUTCMonth()]} ${x.getUTCFullYear()}` }
const tglLokal = (d) => (d ? new Date(d).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
const tglLabel = (s) => { const [, m, d] = String(s).split('-').map(Number); return d ? `${d} ${BLN[m - 1]}` : s }
const baruSaja = (d, jam = 72) => d && Date.now() - new Date(d).getTime() < jam * 3600000
// Satu card bisa dikerjakan lebih dari satu illustrator (24 Des 2026): illustratorId = utama, illustratorLain = tambahan
const semuaIlus = (k) => [k.illustratorId, ...(k.illustratorLain ?? [])].filter(Boolean)
function PilihIlus({ tim, nilai, ubah, studioId = null, kata = 'illustrator' }) {
  const ids = semuaIlus(nilai)
  const klik = (id) => { const baru = ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]; ubah({ illustratorId: baru[0] ?? '', illustratorLain: baru.slice(1) }) }
  // 26 Des 2026: freelance dipilih di kotak yang sama (database freelance); hanya saat Edit brief (nilai.freelanceId terdefinisi)
  const adaFl = studioId && nilai.freelanceId !== undefined
  const [db, setDb] = useState(null)
  useEffect(() => { if (adaFl && !db) api(`/api/circle/ws/freelance/db?studioId=${studioId}`).then(setDb).catch(() => setDb([])) }, [adaFl, db, studioId])
  return (
    <fieldset className="ws-pilih-ilus"><legend>{kata === 'producer' ? 'Producer' : 'Illustrator'} <span className="redup kecil">(bisa lebih dari satu)</span></legend>
      {tim.map(t => <label key={t.id} className="ws-cek"><input type="checkbox" checked={ids.includes(t.id)} onChange={() => klik(t.id)} /> {t.nama}{ids[0] === t.id && ids.length > 1 ? <span className="redup kecil"> · utama</span> : ''}</label>)}
      {adaFl && (
        <div className="ws-garis" style={{ width: '100%', paddingTop: 8 }}>
          <div className="baris" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label style={{ flex: 1, minWidth: 180 }}>Freelance<select value={nilai.freelanceId} onChange={e => ubah({ freelanceId: e.target.value })}><option value="">Tidak ada</option>{(db ?? []).map(f => <option key={f.id} value={f.id}>{f.nama}{f.skill ? ` · ${f.skill}` : ''}</option>)}{nilai.freelanceId && db && !db.some(f => f.id === nilai.freelanceId) && <option value={nilai.freelanceId}>(freelance saat ini)</option>}</select></label>
            {nilai.freelanceId && <label style={{ width: 160 }}>Fee freelance (Rp)<input inputMode="numeric" value={nilai.freelanceFee} onChange={e => { const n = Number(e.target.value.replace(/\D/g, '')) || 0; ubah({ freelanceFee: n ? n.toLocaleString('id-ID') : '' }) }} placeholder="Boleh kosong" /></label>}
          </div>
          {kata === 'producer' && nilai.freelanceId && nilai.jenisKerja !== undefined && (
            <div className="baris" style={{ gap: 6, marginTop: 8, alignItems: 'center' }}><b className="kecil">Jenis kerjaan</b>
              {[['', 'Musik'], ['ILUSTRASI', 'Ilustrasi']].map(([v, n]) => <button key={n} type="button" className={'pilih kecil' + ((nilai.jenisKerja ?? '') === v ? ' aktif' : '')} onClick={() => ubah({ jenisKerja: v })}>{n}</button>)}
              <span className="redup kecil">Tahapan produksi card ikut pilihan ini.</span>
            </div>
          )}
          <p className="redup kecil" style={{ margin: '4px 0 0' }}>Card dengan freelance muncul di tab Freelance. Nama dan fee ikut dicatat di tim order Daily Sheet. Belum ada namanya? Tambahkan di menu Freelancer.</p>
        </div>
      )}
    </fieldset>
  )
}
const milikOrang = (k, uid, hari) => semuaIlus(k).includes(uid) || k.jadwal.some(j => j.userId === uid && j.tanggal >= hari)
const selesai = (k) => ['DONE', 'APPROVED'].includes(k.tahap)
// Urgent otomatis: deadline ≤ 2 hari, atau card diam 3 hari (konsep)
const urgent = (k, hari) => !selesai(k) && ((k.deadline && (new Date(k.deadline).getTime() - Date.parse(hari + 'T00:00:00Z')) / 86400000 <= 2) || (k.diubah && Date.now() - new Date(k.diubah).getTime() > 3 * 86400000))
const WARNA_LABEL = ['#a9d8ff', '#f5a3d8', '#c9a3ff', '#ffd66b', '#9be7b0', '#ffb38a']
const warnaLabel = (t) => WARNA_LABEL[[...String(t)].reduce((a, c) => (a + c.charCodeAt(0)) % 997, 0) % WARNA_LABEL.length]
// Brief dari Trello memakai markdown (**tebal**, \- daftar): tampil sebagai teks biasa
export const bersihMd = (t) => String(t ?? '').replace(/\*\*/g, '').replace(/^\s*\\-\s*/gm, '- ').replace(/\n{3,}/g, '\n\n').trim()

// ── Gambar dari folder privat: diambil dengan token login, disimpan sementara di memori ─────────────────────────────
const cacheGambar = new Map()
// 26 Des 2026: hasil freelance bisa video MP4 → ditampilkan dengan pemutar video
const jenisBerkas = new Map()
export const adalahVideo = (id) => String(jenisBerkas.get(id) ?? '').startsWith('video/')
export function urlGambar(id) {
  if (!cacheGambar.has(id)) cacheGambar.set(id, fetch(`/api/circle/ws/lampiran/${id}/berkas`, { headers: { Authorization: `Bearer ${ambilToken()}` }, credentials: 'include' })
    .then(r => (r.ok ? r.blob() : Promise.reject(new Error('Gambar tidak bisa dibuka')))).then(b => { jenisBerkas.set(id, b.type); return URL.createObjectURL(b) }).catch(e => { cacheGambar.delete(id); throw e }))
  return cacheGambar.get(id)
}
export function Gambar({ id, alt = '', className, style, onClick }) {
  const [src, setSrc] = useState(null)
  useEffect(() => { let hidup = true; if (id) urlGambar(id).then(u => hidup && setSrc(u)).catch(() => {}); return () => { hidup = false } }, [id])
  const isi = src ? (adalahVideo(id) ? <video src={src} muted playsInline preload="metadata" aria-label={alt || 'Video'} /> : <img src={src} alt={alt} loading="lazy" />) : <span className="ws-gambar-kosong" aria-hidden="true" />
  return onClick ? <button type="button" className={'ws-gambar ' + (className ?? '')} style={style} onClick={onClick} aria-label={alt || 'Buka gambar'}>{isi}</button> : <span className={'ws-gambar ' + (className ?? '')} style={style}>{isi}</span>
}
async function unggahGambar(kartuId, files, data) {
  const fd = new FormData()
  for (const f of files) fd.append('gambar', f)
  for (const [k, v] of Object.entries(data)) if (v != null) fd.append(k, v)
  const r = await fetch(`/api/circle/ws/kartu/${kartuId}/lampiran`, { method: 'POST', body: fd, headers: { Authorization: `Bearer ${ambilToken()}` }, credentials: 'include' })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j.success === false) throw new Error(j.message || 'Gagal mengunggah gambar')
  return j.data
}
const MAKS_MB = 20 // 28 Des 2026: batas gambar card dinaikkan dari 5 MB (keputusan Kepala Circle)
// Source file (23 Des 2026): PSD dkk maks 500 MB, unggah dengan progres, unduh lewat tautan sementara dari server
export const EKST_SUMBER = '.psd,.psb,.clip,.csp,.sai,.sai2,.kra,.procreate,.ai,.tif,.tiff,.zip,.rar,.7z'
export const MAKS_SUMBER_MB = 500
export const ukuranTeks = (b) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : b >= 1024 ** 2 ? `${Math.round(b / 1024 ** 2)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
export function kirimDenganProgres(url, fd, onProgres, token) {
  return new Promise((ok, gagal) => {
    const x = new XMLHttpRequest(); x.open('POST', url); x.withCredentials = true
    if (token) x.setRequestHeader('Authorization', `Bearer ${token}`)
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgres?.(Math.round(e.loaded / e.total * 100)) }
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText) } catch { /* abaikan */ } if (x.status >= 200 && x.status < 300 && j.success !== false) ok(j.data); else gagal(new Error(j.message || (x.status === 413 ? 'File terlalu besar. Maksimal 500 MB.' : 'Gagal mengunggah'))) }
    x.onerror = () => gagal(new Error('Koneksi terputus saat mengunggah. Coba lagi.'))
    x.send(fd)
  })
}
// Unggah per potongan 8 MB, 4 potongan sekaligus, potongan gagal diulang otomatis (23 Des 2026)
// mulai() → { id, ukuranPotong, jumlah }; potongan dikirim ke /api/circle/ws/potong/:id/:i (tanpa login, id sesi = kunci)
export async function unggahPotong(file, mulai, onProgres) {
  const { id, ukuranPotong, jumlah } = await mulai()
  const terkirim = new Array(jumlah).fill(0)
  const lapor = () => onProgres?.(Math.min(99, Math.floor(terkirim.reduce((a, b) => a + b, 0) / file.size * 100)))
  const kirimSatu = (i) => new Promise((ok, gagal) => {
    const x = new XMLHttpRequest(); x.open('PUT', `/api/circle/ws/potong/${id}/${i}`)
    x.upload.onprogress = (e) => { terkirim[i] = e.loaded; lapor() }
    x.onload = () => { if (x.status >= 200 && x.status < 300) return ok(); let m = ''; try { m = JSON.parse(x.responseText).message } catch { /* abaikan */ } gagal(Object.assign(new Error(m || 'Gagal mengirim potongan'), { status: x.status })) }
    x.onerror = () => gagal(new Error('Koneksi terputus saat mengunggah. Coba lagi.'))
    x.send(file.slice(i * ukuranPotong, (i + 1) * ukuranPotong))
  })
  let berikut = 0
  const pekerja = async () => {
    while (berikut < jumlah) {
      const i = berikut++
      for (let coba = 1; ; coba++) {
        try { await kirimSatu(i); terkirim[i] = Math.min(ukuranPotong, file.size - i * ukuranPotong); lapor(); break }
        catch (e) { terkirim[i] = 0; if (coba >= 6 || (e.status >= 400 && e.status < 500 && e.status !== 429)) throw e; await new Promise(r => setTimeout(r, 1000 * 2 ** coba)) }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, jumlah) }, pekerja))
  return id
}
function SumberFile({ k, kelola, bolehUnggah, jalan, sibuk }) {
  const ref = useRef(null)
  const [persen, setPersen] = useState(null), [galat, setGalat] = useState('')
  const daftar = k.lampiranDaftar.filter(l => l.jenis === 'SUMBER' && (l.adaBerkas || l.url))
  const pilih = async (f) => {
    if (!f) return
    setGalat('')
    if (f.size > MAKS_SUMBER_MB * 1024 * 1024) { setGalat(`File terlalu besar. Maksimal ${MAKS_SUMBER_MB} MB.`); return }
    setPersen(0)
    try { await jalan(async () => { const id = await unggahPotong(f, () => api('/api/circle/ws/potong/mulai', { method: 'POST', body: { kartuId: k.id, nama: f.name, ukuran: f.size } }), setPersen); await api(`/api/circle/ws/potong/${id}/selesai`, { method: 'POST' }); setPersen(100) }) } catch (e) { setGalat(e.message) } finally { setPersen(null); if (ref.current) ref.current.value = '' }
  }
  const unduh = async (l) => { try { const { url } = await api(`/api/circle/ws/lampiran/${l.id}/tautan-unduh`, { method: 'POST' }); window.location.href = url } catch (e) { setGalat(e.message) } }
  return (
    <div className="ws-sumber">
      <b className="kecil">Source file (PSD, CLIP, ZIP, dll.)</b>
      {daftar.length ? daftar.map(l => (
        <div key={l.id} className="ws-lampir-baris">
          <span className="ws-lampir-nama" title={l.nama}>📦 {l.nama}</span>
          <span className="redup kecil">{l.ukuran ? ukuranTeks(l.ukuran) : ''}{l.olehNama ? ` · ${l.olehNama}` : ''}</span>
          {l.adaBerkas ? <button type="button" className="btn kecil" onClick={() => unduh(l)}>Unduh</button> : <a className="btn kecil" href={l.url} target="_blank" rel="noreferrer">Buka link ↗</a>}
          {kelola && <button type="button" className="ws-ikon-btn" disabled={sibuk} aria-label={`Hapus ${l.nama}`} onClick={() => { if (window.confirm(`Hapus ${l.nama}?`)) jalan(() => api(`/api/circle/ws/lampiran/${l.id}`, { method: 'DELETE' })) }}>×</button>}
        </div>
      )) : <p className="redup kecil" style={{ margin: '2px 0' }}>Belum ada source file.</p>}
      {bolehUnggah && <>
        <input ref={ref} type="file" accept={EKST_SUMBER} hidden onChange={e => pilih(e.target.files?.[0])} />
        <button type="button" className="btn kecil" disabled={sibuk || persen != null} onClick={() => ref.current?.click()}>{persen != null ? `Mengunggah… ${persen}%` : '⬆ Unggah source file'}</button>
      </>}
      {persen != null && <div className="ws-progres" role="progressbar" aria-valuenow={persen} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${persen}%` }} /></div>}
      {galat && <p className="kecil merah" style={{ margin: 0 }}>{galat}</p>}
      <p className="redup kecil" style={{ margin: 0 }}>Maksimal {MAKS_SUMBER_MB} MB per file. Dihapus otomatis 30 hari setelah card Done.</p>
    </div>
  )
}
const saringFile = (list, audio = false) => { const ok = [...list].filter(f => f.size > 0 && ((/^image\/(png|jpe?g|webp|gif)$/i.test(f.type) && f.size <= MAKS_MB * 1024 * 1024) || (audio && /^audio\/(mpeg|mp3|wav|x-wav|wave|vnd\.wave)$/i.test(f.type) && f.size <= 50 * 1024 * 1024))); return { ok, ditolak: list.length - ok.length } }
// 27 Des 2026 (studio musik): hasil producer berupa audio MP3/WAV, diputar langsung di card. Audio diambil saat tombol putar diklik.
export const adalahAudio = (l) => /^audio\//i.test(l?.mime ?? '')
// 2 Jan 2027 (Kepala Circle): unduh audio dengan nama file aslinya (tombol unduh bawaan pemutar memberi nama acak, jadi dimatikan)
export function UnduhBerkas({ id, nama, label = '⬇ Unduh' }) {
  const [sibuk, setSibuk] = useState(false)
  return <button type="button" className="btn kecil" disabled={sibuk} onClick={async () => {
    setSibuk(true)
    try { const u = await urlGambar(id); const a = document.createElement('a'); a.href = u; a.download = nama || 'audio'; document.body.appendChild(a); a.click(); a.remove() } catch { /* abaikan */ } finally { setSibuk(false) }
  }}>{sibuk ? 'Menyiapkan…' : label}</button>
}
export function PutarAudio({ id, nama }) {
  const [src, setSrc] = useState(null), [muat, setMuat] = useState(false), [galat, setGalat] = useState('')
  if (src) return <div className="ws-putar"><audio src={src} controls controlsList="nodownload" autoPlay preload="auto" style={{ width: '100%' }} aria-label={nama} /><UnduhBerkas id={id} nama={nama} /></div>
  return <div className="ws-putar"><button type="button" className="btn kecil" disabled={muat} onClick={() => { setMuat(true); urlGambar(id).then(setSrc).catch(() => setGalat('Audio tidak bisa dibuka')).finally(() => setMuat(false)) }}>{muat ? 'Memuat…' : galat || `▶ Putar ${nama}`}</button><UnduhBerkas id={id} nama={nama} /></div>
}
function ZonaAudio({ label, onPilih, sibuk }) {
  const ref = useRef(null)
  return (
    <div className="ws-unggah">
      <b className="kecil">{label}</b>
      <button type="button" className="ws-zona" disabled={sibuk} onClick={() => ref.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); onPilih(e.dataTransfer.files) }}>
        {sibuk ? 'Mengunggah…' : '＋ Pilih audio (MP3 atau WAV, maks 50 MB)'}
      </button>
      <input ref={ref} type="file" accept="audio/mpeg,audio/wav,.mp3,.wav" multiple hidden onChange={e => { onPilih(e.target.files); e.target.value = '' }} />
    </div>
  )
}
function ZonaUnggah({ label, onPilih, sibuk }) {
  const ref = useRef(null)
  return (
    <div className="ws-unggah">
      <b className="kecil">{label}</b>
      <button type="button" className="ws-zona" disabled={sibuk} onClick={() => ref.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); onPilih(e.dataTransfer.files) }}>
        {sibuk ? 'Mengunggah…' : `＋ Pilih gambar (JPG, PNG, WebP, maks ${MAKS_MB} MB)`}
      </button>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={e => { onPilih(e.target.files); e.target.value = '' }} />
    </div>
  )
}
function TombolAudio({ onPilih, sibuk }) {
  const ref = useRef(null)
  return <><button type="button" className="btn kecil" disabled={sibuk} onClick={() => ref.current?.click()} style={{ margin: '6px 6px 6px 0' }}>{sibuk ? 'Mengunggah…' : '＋ Tambah audio'}</button><input ref={ref} type="file" accept="audio/mpeg,audio/wav,.mp3,.wav" multiple hidden onChange={e => { onPilih(e.target.files); e.target.value = '' }} /></>
}
function TombolUnggah({ onPilih, sibuk, label = '＋ Add' }) {
  const ref = useRef(null)
  return <><button type="button" className="btn kecil" disabled={sibuk} onClick={() => ref.current?.click()} style={{ margin: '6px 0' }}>{sibuk ? 'Mengunggah…' : label}</button><input ref={ref} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={e => { onPilih(e.target.files); e.target.value = '' }} /></>
}
function LihatBesar({ id, tutup }) {
  const [src, setSrc] = useState(null)
  useEffect(() => { urlGambar(id).then(setSrc).catch(() => {}) }, [id])
  useEffect(() => { const f = (e) => { if (e.key === 'Escape') tutup() }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [tutup])
  return <div className="modal-latar ws-besar" onMouseDown={e => { if (e.target === e.currentTarget) tutup() }}><button type="button" className="ws-tutup" onClick={tutup} aria-label="Tutup">×</button>{src && (adalahVideo(id) ? <video src={src} controls autoPlay playsInline style={{ maxWidth: '92vw', maxHeight: '88vh', borderRadius: 12 }} /> : <img src={src} alt="Gambar card" />)}</div>
}

function Kartu({ k, hari, orang, bisaSeret, buka, bebas = false, kata = 'illustrator', sentuh = null, diseret = false, tampil = null }) {
  const tp = tampil ?? { cover: true, akun: true, orang: true, deadline: true }
  const hariIni = k.jadwal.find(j => j.tanggal === hari && (!orang || j.userId === orang))
  const mulaiNanti = orang && !semuaIlus(k).includes(orang) ? k.jadwal.filter(j => j.userId === orang && j.tanggal > hari).map(j => j.tanggal).sort()[0] : null
  const urg = urgent(k, hari)
  const label = k.pelemparNama ?? k.akunNama
  return (
    <button type="button" className={'ws-kartu' + (urg ? ' urgent' : '') + (diseret ? ' diseret' : '')} onTouchStart={sentuh && bisaSeret ? e => sentuh(e, k) : undefined} onContextMenu={sentuh && bisaSeret ? e => e.preventDefault() : undefined} draggable={bisaSeret} onDragStart={e => { e.dataTransfer.setData('text/kartu', k.id); e.dataTransfer.effectAllowed = 'move' }} onClick={() => buka(k.id)}>
      {tp.cover && k.cover && <Gambar id={k.cover} className="ws-cover" />}
      {tp.akun && label && <span className="ws-label" style={{ background: warnaLabel(label) }}>{label}</span>}
      <b>{k.judul}</b>
      <span className="redup kecil">{[orang || !tp.orang ? null : (k.illustrator ?? `Belum ada ${kata}`), tp.deadline ? `deadline ${tglPendek(k.deadline)}` : null, k.lampiran ? `📎 ${k.lampiran}` : null].filter(Boolean).join(' · ')}</span>
      <span className="ws-pil">
        {urg && <span className="ws-p merah">URGENT</span>}
        {k.perluDicek && <span className="ws-p kuning">Perlu dicek</span>}
        {k.pelemparNama && <span className="ws-p biru">PH · {k.pelemparNama}</span>}
        {k.freelance?.length > 0 && <span className="ws-p ungu">Freelance · {k.freelance.map(f => f.nama).join(', ')}</span>}
        {bebas && k.freelance?.length > 0 && kata === 'producer' && <span className={'ws-p ' + (k.jenisKerja === 'ILUSTRASI' ? 'ilus' : 'musik')}>{k.jenisKerja === 'ILUSTRASI' ? '🎨 Ilustrasi' : '🎵 Musik'}</span>}
        {!bebas && k.revisiAktif && <span className="ws-p merah">Revisi {NAMA_TAHAP[k.revisiAktif.tahap]} ke-{k.revisiAktif.ke}</span>}
        {bebas && k.jmlRevisi > 0 && <span className="ws-p merah">Revisi {k.jmlRevisi}/3</span>}
        {!bebas && k.tahap === 'TUNGGU' && <span className="ws-p kuning">Cek {NAMA_TAHAP[k.tahapKerja] ?? ''}</span>}
        {!bebas && k.tahap === 'APPROVED' && <span className="ws-p hijau">Tinggal Mark as Done</span>}
        {baruSaja(k.briefDiubahPada) && <span className="ws-p merah">Brief diubah</span>}
        {k.revisiSelesai > 0 && <span className="ws-p hijau">{k.revisiSelesai} revisi selesai</span>}
        {hariIni && <span className="ws-p hijau panjang">Hari ini{hariIni.nama && !orang ? ` (${hariIni.nama.split(' ')[0]})` : ''}: {[hariIni.step, hariIni.target].filter(Boolean).join(' ') || 'dikerjakan'}</span>}
        {mulaiNanti && <span className="ws-p kuning">Mulai {tglLabel(mulaiNanti)}</span>}
        {k.catatanImpor && <span className="ws-p abu panjang">{k.catatanImpor}</span>}
      </span>
      {k.langkah && <><span className="ws-bar"><i style={{ width: `${(k.langkah.selesai / k.langkah.jumlah) * 100}%` }} /></span><span className="redup kecil">Step {k.langkah.selesai}/{k.langkah.jumlah}{k.langkah.berikut ? ` · ${k.langkah.berikut}` : ''}</span></>}
      {k.cek[1] > 0 && <><span className="ws-bar"><i style={{ width: `${(k.cek[0] / k.cek[1]) * 100}%` }} /></span><span className="redup kecil">Checklist {k.cek[0]}/{k.cek[1]}</span></>}
    </button>
  )
}

// Buka card dari halaman lain (Beranda, link di pesan WA ?kartu=…)
let bukaTertunda = null
export const mintaBuka = (id) => { bukaTertunda = id }
export default function Workspace({ studioId, mode = 'papan' }) {
  const [d, setD] = useState(null), [galat, setGalat] = useState(''), [buka, setBuka] = useState(() => { const x = bukaTertunda; bukaTertunda = null; return x }), [awalRevisi, setAwalRevisi] = useState(null), [baru, setBaru] = useState(false), [impor, setImpor] = useState(false)
  const [filter, setFilter] = useState(''), [akunPilih, setAkunPilih] = useState(() => { try { return localStorage.getItem(`ws-akun-${studioId}`) ?? '' } catch { return '' } }), [aturPapan, setAturPapan] = useState(false), [flPilih, setFlPilih] = useState(''), [jenisOrder, setJenisOrder] = useState(''), [orang, setOrang] = useState(null), [atas, setAtas] = useState(null), [diseret, setDiseret] = useState(null)
  const abaikanKlik = useRef(0)
  // 27 Des 2026 (kolom sendiri/Karsa): tidak ada approve; card "selesai hari ini" = dipindah ke kolom tunggu (NEED QC dst.) atau selesai
  const muat = useCallback(() => api(`/api/circle/ws?studioId=${studioId}`).then(x => {
    pakaiAlur(x.alur)
    if (x.kolomWs?.length) { const t = Object.fromEntries(x.kolomWs.map(c => [c.nama, c.tahap])); x.kartu = x.kartu.map(k => ({ ...k, approvePada: k.pindahPada && ['TUNGGU', 'DONE'].includes(t[k.kolom]) ? k.pindahPada : null })) }
    setD(x); setGalat('')
  }).catch(e => setGalat(e.message)), [studioId])
  useEffect(() => { muat() }, [muat])
  const tabOrang = useMemo(() => {
    if (!d) return []
    if (!d.kelola) return [{ id: d.saya, nama: 'Tugas saya' }]
    const ada = new Set(d.tim.map(t => t.id).filter(u => d.kartu.some(k => timelineAktif(k, u, d.hariIni) || timelineDone(k, u, d.hariIni))))
    return d.tim.filter(t => ada.has(t.id)).map(t => ({ id: t.id, nama: `Tugas ${t.nama.split(' ')[0]}` }))
  }, [d])
  // geser card di layar sentuh (29 Des 2026), hook harus sebelum return awal
  const sentuh = useRef(null)
  const pindahRef = useRef(null)
  useEffect(() => {
    const gerak = (e) => {
      const s0 = sentuh.current; if (!s0) return
      const t0 = e.touches[0]
      if (!s0.aktif) { if (Math.abs(t0.clientX - s0.x) > 10 || Math.abs(t0.clientY - s0.y) > 10) { clearTimeout(s0.timer); sentuh.current = null } return }
      e.preventDefault()
      const kol = document.elementFromPoint(t0.clientX, t0.clientY)?.closest('[data-kolom]')?.dataset.kolom ?? null
      s0.kolom = kol; setAtas(kol)
    }
    const lepas = () => {
      const s0 = sentuh.current; sentuh.current = null; if (!s0) return
      clearTimeout(s0.timer); setDiseret(null)
      if (s0.aktif) { abaikanKlik.current = Date.now(); pindahRef.current?.(s0.id, s0.kolom) }
    }
    document.addEventListener('touchmove', gerak, { passive: false }); document.addEventListener('touchend', lepas); document.addEventListener('touchcancel', lepas)
    return () => { document.removeEventListener('touchmove', gerak); document.removeEventListener('touchend', lepas); document.removeEventListener('touchcancel', lepas) }
  })
  if (!d) return <div className={galat ? 'galat' : 'redup'}>{galat || 'Memuat…'}</div>
  // Admin membuka card dari Workspace → halaman Detail card (konsep)
  if (buka && ((d.kelola && (mode === 'papan' || mode === 'freelance')) || (d.musik && !d.kelola))) return <DetailAdmin id={buka} papan={d} studioId={studioId} kembali={() => { setBuka(null); setAwalRevisi(null); muat() }} segarkan={muat} awalRevisi={awalRevisi} terbatas={!d.kelola} />
  const orangAktif = mode === 'tugas' ? (orang && tabOrang.some(t => t.id === orang) ? orang : tabOrang[0]?.id) : null
  let kartu = d.kartu
  // 24 Des 2026: Tugas illustrator hanya berisi card dari Timeline hari ini untuk orang itu; semua card ada di Workspace
  const kartuDone = mode === 'tugas' && orangAktif ? d.kartu.filter(k => timelineDone(k, orangAktif, d.hariIni)) : []
  // 29 Des 2026: studio musik, card freelance hanya di papan Freelance (tidak di Workspace, tidak di Tugas producer)
  const papanFl = mode === 'freelance' && !!d.kolomFl
  if (d.kolomFl && mode !== 'freelance') kartu = kartu.filter(k => !k.freelance?.length)
  if (mode === 'tugas') kartu = orangAktif ? kartu.filter(k => timelineAktif(k, orangAktif, d.hariIni)) : []
  else if (mode === 'freelance') kartu = kartu.filter(k => k.freelance?.length && (!flPilih || k.freelance.some(f => f.id === flPilih)))
  else {
    if (filter) kartu = kartu.filter(k => filter === '-' ? !semuaIlus(k).length : milikOrang(k, filter, d.hariIni))
    if (jenisOrder === 'ph') kartu = kartu.filter(k => k.pelemparNama); else if (jenisOrder === 'langsung') kartu = kartu.filter(k => !k.pelemparNama)
    if (akunPilih) kartu = kartu.filter(k => akunPilih === '-' ? !k.akunNama : k.akunNama === akunPilih)
  }
  // 29 Des 2026 (masukan tim): saring per akun market; pilihan diingat di browser
  const daftarAkun = [...new Set([...(d.akun ?? []), ...d.kartu.map(k => k.akunNama).filter(Boolean)])].sort((x, y) => x.localeCompare(y, 'id'))
  const pilihAkun = (v) => { setAkunPilih(v); try { localStorage.setItem(`ws-akun-${studioId}`, v) } catch { /* abaikan */ } }
  // 27 Des 2026: studio dengan kolom sendiri (Karsa) → kolom persis Trello; pengelola dan pemegang card boleh menggeser
  const bebas = !!d.kolomWs?.length, kata = d.musik ? 'producer' : 'illustrator'
  const tempat = (k) => (bebas ? k.kolom : kolomDari(k.tahap))
  const bolehSeret = (k) => (mode === 'papan' || mode === 'freelance') && (d.kelola || (bebas && k.milikSaya))
  const bisaSeret = (mode === 'papan' || mode === 'freelance') && (d.kelola || bebas)
  const jatuh = async (e, tahap) => { e.preventDefault(); return pindahKe(e.dataTransfer.getData('text/kartu'), tahap) }
  const pindahKe = async (id, tahap) => {
    setAtas(null)
    const k = d.kartu.find(x => x.id === id)
    if (!k || !tahap || tempat(k) === tahap) return
    // 29 Des 2026: card digeser admin ke kolom REVISI → buka card dengan kotak catatan revisi
    if (bebas && d.kelola && daftarKolom.find(c => c.nama === tahap)?.tahap === 'REVISI') { setAwalRevisi(tahap); setBuka(id); return }
    try { await api(`/api/circle/ws/kartu/${id}/aksi`, { method: 'POST', body: bebas ? { aksi: 'pindah', kolom: tahap } : { aksi: 'pindah', tahap } }); await muat() } catch (er) { setGalat(er.message) }
  }
  // 29 Des 2026: geser card di tablet/HP (layar sentuh tidak mendukung drag biasa): tahan card ±0,4 detik, lalu geser ke kolom tujuan
  const mulaiSentuh = (e, k) => {
    if (!bolehSeret(k) || e.touches.length !== 1) return
    const t0 = e.touches[0]
    const timer = setTimeout(() => { if (sentuh.current) { sentuh.current.aktif = true; navigator.vibrate?.(25); setDiseret(k.id) } }, 400)
    sentuh.current = { id: k.id, x: t0.clientX, y: t0.clientY, timer, aktif: false, kolom: null }
  }
  pindahRef.current = pindahKe
  const bukaKartu = (id) => { if (Date.now() - abaikanKlik.current < 600) return; setBuka(id) }
  const daftarKolom = papanFl ? d.kolomFl : (d.kolomWs ?? [])
  const semuaKolom = bebas ? daftarKolom.map(c => [c.nama, c.tahap === 'DONE' ? 'done' : c.tahap === 'REVISI' ? 'revisi' : c.tahap === 'TUNGGU' ? 'tunggu' : undefined]) : KOLOM
  const kolomTampil = mode === 'tugas' ? semuaKolom.filter(([t]) => kartu.some(k => tempat(k) === t)) : semuaKolom
  const jml = { aktif: kartu.filter(k => !selesai(k)).length, revisi: kartu.filter(k => k.tahap === 'REVISI').length, tunggu: kartu.filter(k => k.tahap === 'TUNGGU').length, urgent: kartu.filter(k => urgent(k, d.hariIni)).length }
  const terdekat = kartu.filter(k => k.deadline && !selesai(k)).map(k => k.deadline).sort()[0]
  // 29 Des 2026 (masukan Kepala Circle, seperti Trello): admin mengubah kolom langsung di papan
  const editKolom = mode === 'papan' && d.kelola
  const TETAP = ['TODO', 'TUNGGU', 'REVISI', 'APPROVED', 'DONE']
  const alurSkr = () => ({ nama: Object.fromEntries(TETAP.map(t => [t, NAMA_TAHAP[t]])), kerja: TAHAP_KERJA.map(t => ({ kunci: t, nama: NAMA_TAHAP[t] })) })
  const daftarBebas = () => d.kolomWs.map(c => ({ nama: c.nama, tahap: c.tahap, lama: c.nama }))
  const simpanKol = async (body) => {
    try { await api(bebas ? '/api/circle/ws/kolom' : '/api/circle/ws/tahap', { method: 'PUT', body: { studioId, ...body } }); setGalat(''); await muat(); return true } catch (er) { setGalat(er.message); return false }
  }
  const isiKolom = (t) => bebas ? d.kartu.filter(k => k.kolom === t).length : d.kartu.filter(k => k.tahap === t || (['TUNGGU', 'REVISI'].includes(k.tahap) && k.tahapKerja === t)).length
  const kol = {
    ganti: (t, v) => {
      if (bebas) return simpanKol({ kolom: daftarBebas().map(c => c.lama === t ? { ...c, nama: v } : c) })
      const a = alurSkr(); if (TETAP.includes(t)) a.nama[t] = v; else a.kerja = a.kerja.map(c => c.kunci === t ? { ...c, nama: v } : c)
      return simpanKol(a)
    },
    geser: (t, arah) => {
      const b = bebas ? daftarBebas() : alurSkr().kerja, i = b.findIndex(c => (bebas ? c.lama : c.kunci) === t), j = i + arah
      if (i < 0 || j < 0 || j >= b.length) return
      ;[b[i], b[j]] = [b[j], b[i]]
      return simpanKol(bebas ? { kolom: b } : { ...alurSkr(), kerja: b })
    },
    hapus: (t) => {
      if (!window.confirm(`Hapus kolom "${bebas ? t : NAMA_TAHAP[t]}"?`)) return
      return simpanKol(bebas ? { kolom: daftarBebas().filter(c => c.lama !== t) } : { ...alurSkr(), kerja: alurSkr().kerja.filter(c => c.kunci !== t) })
    },
    tambah: (v) => {
      if (bebas) { const b = daftarBebas(), i = b.findIndex(c => c.tahap === 'DONE'); b.splice(i < 0 ? b.length : i, 0, { nama: v, tahap: 'RENDER', lama: null }); return simpanKol({ kolom: b }) }
      const a = alurSkr(); a.kerja.push({ kunci: null, nama: v }); return simpanKol(a)
    },
    // studio otomatis: hanya tahap kerja yang bisa digeser dan dihapus; kolom lain cukup ganti nama
    bisaAtur: (t) => bebas || TAHAP_KERJA.includes(t),
    ujung: (t) => { const b = bebas ? d.kolomWs.map(c => c.nama) : TAHAP_KERJA; const i = b.indexOf(t); return [i <= 0, i >= b.length - 1] },
    sisa: () => (bebas ? d.kolomWs.length > 2 : TAHAP_KERJA.length > 1),
  }
  return (
    <div className="ws">
      {galat && <div className="galat" style={{ marginBottom: 10 }}>{galat}</div>}
      {mode === 'freelance' ? (
        <FreelanceAtas studioId={studioId} pilih={flPilih} setPilih={setFlPilih} jumlah={kartu.length} />
      ) : mode === 'papan' ? (
        <>
          <p className="sub" style={{ marginTop: 0 }}>Semua card aktif. Klik card untuk membuka {d.kelola ? 'detail' : 'tugasmu'}.</p>
          <div className="baris ws-atas">
            {d.kelola ? <button type="button" className="btn utama" onClick={() => setBaru(true)}>+ Card baru</button> : <span className="ws-p biru">{bebas ? 'Klik card untuk buka tugasmu. Card milikmu bisa digeser ke kolom lain.' : 'Mode illustrator: lihat saja, klik card untuk buka tugasmu'}</span>}
            {jml.urgent > 0 && <span className="ws-p merah">{jml.urgent} urgent</span>}
            <span className="redup kecil">Urgent otomatis: deadline ≤ 2 hari, atau card diam 3 hari.</span>
            <span className="ws-saring">
              <label className="ws-baris redup kecil">Filter: <select value={filter} onChange={e => setFilter(e.target.value)} aria-label={`Saring ${kata}`}><option value="">Semua {kata}</option>{d.tim.map(t => <option key={t.id} value={t.id}>{t.nama}</option>)}<option value="-">Belum ditentukan</option></select></label>
              {daftarAkun.length > 0 && <select value={akunPilih} onChange={e => pilihAkun(e.target.value)} aria-label="Saring akun"><option value="">Semua akun</option>{daftarAkun.map(a => <option key={a} value={a}>{a}</option>)}<option value="-">Tanpa akun</option></select>}
              <select value={jenisOrder} onChange={e => setJenisOrder(e.target.value)} aria-label="Saring order"><option value="">Semua order</option><option value="langsung">Order langsung</option><option value="ph">PH LTK</option></select>
              {d.kelola && <button type="button" className="btn kecil" onClick={() => setAturPapan(true)}>⚙ Atur papan</button>}
              {d.kelola && <button type="button" className="btn kecil" onClick={() => setImpor(true)}>Impor dari Trello</button>}
              {d.kelola && <select className="kecil" value={d.musik ? 'MUSIK' : ''} aria-label="Jenis studio" title="Mengubah istilah di menu Produksi" onChange={e => api('/api/circle/ws/jenis', { method: 'PUT', body: { studioId, jenis: e.target.value || null } }).then(() => window.location.reload()).catch(er => setGalat(er.message))}><option value="">Studio ilustrasi</option><option value="MUSIK">Studio musik</option></select>}
            </span>
          </div>
        </>
      ) : (
        <>
          <p className="sub" style={{ marginTop: 0 }}>Hanya card dari Timeline hari ini. Card lain ada di Workspace. Klik card untuk {d.musik ? 'membaca brief, mengunggah audio hasil, dan memindah kolomnya' : 'melihat brief dan mengerjakan'}.</p>
          {tabOrang.length > 1 && <div className="ws-tab" role="tablist" aria-label={`Pilih ${kata}`}>{tabOrang.map(t => <button key={t.id} type="button" role="tab" aria-selected={t.id === orangAktif} className={t.id === orangAktif ? 'on' : ''} onClick={() => setOrang(t.id)}>{t.nama}</button>)}</div>}
          <div className="ws-angka">
            <div><span className="redup">Card aktif</span><b>{jml.aktif}</b></div>
            <div><span className="redup">Perlu revisi</span><b style={jml.revisi ? { color: 'var(--red)' } : undefined}>{jml.revisi}</b></div>
            <div><span className="redup">{bebas ? 'Selesai hari ini' : 'Menunggu approval'}</span><b>{bebas ? kartuDone.length : jml.tunggu}</b></div>
            <div><span className="redup">Deadline terdekat</span><b>{tglPendek(terdekat)}</b></div>
          </div>
          {!kartu.length && !kartuDone.length && <div className="panel redup">Belum ada card di Timeline hari ini. Admin membagi pekerjaan tiap pagi lewat menu Timeline hari ini. Semua card tetap bisa dilihat di Workspace.</div>}
        </>
      )}
      <div className={'ws-papan' + (d.tampilWs?.latar && !papanFl ? ` latar-${d.tampilWs.latar}` : '')}>
        {kolomTampil.map(([t, c]) => {
          const isi = kartu.filter(k => tempat(k) === t), nama = bebas ? t : NAMA_TAHAP[t]
          return (
            <section key={t} data-kolom={t} className={'ws-kolom ' + (c ?? '') + (atas === t ? ' sasaran' : '')} aria-label={nama}
              onDragOver={bisaSeret ? e => { e.preventDefault(); setAtas(t) } : undefined} onDragLeave={bisaSeret ? () => setAtas(null) : undefined} onDrop={bisaSeret ? e => jatuh(e, t) : undefined}>
              {editKolom ? <KepalaKolom t={t} nama={nama} jumlah={isi.length} kol={kol} kosong={!isiKolom(t)} /> : <h4><span>{nama}</span><span>{isi.length}</span></h4>}
              {isi.map(k => <Kartu key={k.id} k={k} hari={d.hariIni} orang={orangAktif} bisaSeret={bolehSeret(k)} buka={bukaKartu} bebas={bebas} kata={kata} sentuh={mulaiSentuh} diseret={diseret === k.id} tampil={d.tampilWs} />)}
            </section>
          )
        })}
        {editKolom && <TambahKolom tambah={kol.tambah} bebas={bebas} />}
        {mode === 'tugas' && orangAktif && (
          <section className="ws-kolom done" aria-label={bebas ? 'Selesai hari ini' : 'Timeline Done'}>
            <h4><span>{bebas ? 'Selesai hari ini' : 'Timeline Done'}</span><span>{kartuDone.length}</span></h4>
            <p className="redup kecil" style={{ margin: '0 0 8px' }}>{bebas ? 'Sudah dipindah ke kolom cek atau selesai (mis. NEED QC). Hilang dari sini 24 jam kemudian.' : 'Sudah di-approve admin. Hilang dari sini 24 jam setelah approve.'}</p>
            {!kartuDone.length && <p className="redup kecil">{bebas ? 'Belum ada yang selesai hari ini.' : 'Belum ada yang di-approve hari ini.'}</p>}
            {kartuDone.map(k => <Kartu key={k.id} k={k} hari={d.hariIni} orang={orangAktif} bisaSeret={false} buka={setBuka} bebas={bebas} kata={kata} />)}
          </section>
        )}
      </div>
      {mode === 'papan' && bebas && (
        <div className="panel" style={{ marginTop: 14 }}>
          <h3 style={{ marginTop: 0 }}>Aturan pindah card</h3>
          <div className="ws-alur">
            <div><b>Seperti Trello</b>Geser card ke kolom lain, atau buka card lalu pilih <b>Pindah ke kolom</b>. Admin dan koordinator bisa memindah semua card, producer memindah card miliknya.</div>
            <div><b>Terhubung ke Daily Sheet</b>Card yang terhubung order ikut mengubah progres order di Daily Sheet. Kolom terakhir ({d.kolomWs.filter(c => c.tahap === 'DONE').map(c => c.nama).join(', ') || 'Done'}) = order DONE.</div>
            <div><b>Archive</b>Card di kolom selesai masuk Archive 24 jam kemudian. Cari lagi kapan saja di menu Archive (cari nama klien atau pilih jenis, misalnya BGM).</div>
          </div>
        </div>
      )}
      {mode === 'papan' && !bebas && (
        <div className="panel" style={{ marginTop: 14 }}>
          <h3 style={{ marginTop: 0 }}>Aturan pindah card</h3>
          <div className="ws-alur">
            <div><b>Checklist lengkap</b>Illustrator centang semua tugas tahap itu, unggah gambar hasil, lalu kirim → card pindah ke <span className="ws-p kuning">Waiting for Approval</span></div>
            <div><b>Admin approve</b>Card pindah ke tahap berikutnya</div>
            <div><b>Admin minta revisi</b>Isi notes → card pindah ke <span className="ws-p merah">Revision</span>. Maksimal {d.maksRevisi} revisi per tahap. Setelah revisi ke-{d.maksRevisi}, tombol Minta revisi terkunci untuk tahap itu.</div>
            <div><b>Terhubung ke Daily Sheet</b>Setiap card pindah tahap, kolom progres order di Daily Sheet ikut berubah. Mark as Done = order DONE di Daily Sheet.</div>
            <div><b>Mark as Done</b>Setelah final di-approve → <span className="ws-p hijau">Done</span>, masuk Archive dalam 24 jam.</div>
          </div>
        </div>
      )}
      {buka && !(d.musik && !d.kelola) && <DetailIlus id={buka} papan={d} tutup={() => setBuka(null)} segarkan={muat} />}
      {baru && <CardBaru studioId={studioId} papan={d} tutup={() => setBaru(false)} selesai={() => { setBaru(false); muat() }} />}
      {impor && <ImporTrello studioId={studioId} papan={d} tutup={() => { setImpor(false); muat() }} />}
      {aturPapan && <AturPapan studioId={studioId} papan={d} tutup={() => setAturPapan(false)} selesai={muat} />}
    </div>
  )
}

// Kepala kolom yang bisa diedit langsung (klik nama → ketik → Enter), menu ⋯ untuk geser dan hapus
function KepalaKolom({ t, nama, jumlah, kol, kosong }) {
  const [ubah, setUbah] = useState(null), [menu, setMenu] = useState(false), [sibuk, setSibuk] = useState(false)
  const jalan = async (fn) => { setSibuk(true); setMenu(false); await fn(); setSibuk(false) }
  const simpan = async () => { const v = (ubah ?? '').trim(); setUbah(null); if (v && v !== nama) await jalan(() => kol.ganti(t, v)) }
  const [kiri, kanan] = kol.ujung(t), atur = kol.bisaAtur(t)
  return (
    <h4 className="ws-kepala">
      {ubah !== null
        ? <input autoFocus value={ubah} maxLength={40} aria-label="Nama kolom" onChange={e => setUbah(e.target.value)} onBlur={simpan} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setUbah(null) }} />
        : <button type="button" className="ws-nama-kol" title="Klik untuk ganti nama" disabled={sibuk} onClick={() => setUbah(nama)}>{nama}</button>}
      <span className="redup">{jumlah}</span>
      {atur && <span className="ws-menu-kol">
        <button type="button" className="ws-ikon-btn" aria-label={`Menu kolom ${nama}`} aria-expanded={menu} disabled={sibuk} onClick={() => setMenu(!menu)}>⋯</button>
        {menu && <span className="ws-menu-isi" role="menu">
          <button type="button" role="menuitem" disabled={kiri} onClick={() => jalan(() => kol.geser(t, -1))}>← Geser ke kiri</button>
          <button type="button" role="menuitem" disabled={kanan} onClick={() => jalan(() => kol.geser(t, 1))}>Geser ke kanan →</button>
          <button type="button" role="menuitem" disabled={!kosong || !kol.sisa()} title={!kosong ? 'Pindahkan dulu card di kolom ini' : ''} onClick={() => jalan(() => kol.hapus(t))}>Hapus kolom{!kosong ? ' (masih ada card)' : ''}</button>
        </span>}
      </span>}
    </h4>
  )
}
function TambahKolom({ tambah, bebas }) {
  const [v, setV] = useState(null)
  if (v === null) return <button type="button" className="ws-kolom ws-tambah-kol" onClick={() => setV('')}>+ Tambah {bebas ? 'kolom' : 'tahap'}</button>
  return (
    <form className="ws-kolom ws-tambah-kol buka" onSubmit={async e => { e.preventDefault(); const x = v.trim(); if (!x) return; if (await tambah(x)) setV(null) }}>
      <input autoFocus value={v} maxLength={40} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setV(null) }} placeholder={bebas ? 'Nama kolom baru' : 'Tahap kerja baru, mis. Shading'} aria-label="Nama kolom baru" />
      <div className="ws-aksi"><button type="submit" className="btn kecil utama">Tambah</button><button type="button" className="btn kecil" onClick={() => setV(null)}>Batal</button></div>
      {!bebas && <p className="redup kecil" style={{ margin: 0 }}>Masuk sebagai tahap kerja terakhir, sebelum Waiting for Approval.</p>}
    </form>
  )
}

// ── Atur papan (29 Des 2026, masukan tim): kolom sendiri per studio + tampilan papan (sama untuk satu studio) ──────────
const ARTI_KOLOM = [['TODO', 'Antrean (To Do)'], ['SKETCH', 'Dikerjakan: Sketch'], ['LINEART', 'Dikerjakan: Line Art'], ['BASE', 'Dikerjakan: Base Color'], ['RENDER', 'Dikerjakan: Rendering / lainnya'], ['TUNGGU', 'Menunggu approval'], ['REVISI', 'Revisi'], ['DONE', 'Selesai (masuk Archive)']]
// 29 Des 2026 (Kepala Circle): alur tetap otomatis. Ganti nama tahap, tambah/hapus/urutkan tahap kerja
function AturTahap({ studioId, papan, selesai }) {
  const TETAP = [['TODO', 'Antrean'], ['TUNGGU', 'Menunggu approval'], ['REVISI', 'Revisi'], ['APPROVED', 'Final di-approve'], ['DONE', 'Selesai']]
  const [nama, setNama] = useState(() => Object.fromEntries(TETAP.map(([t]) => [t, NAMA_TAHAP[t]])))
  const [kerja, setKerja] = useState(() => TAHAP_KERJA.map(t => ({ kunci: t, nama: NAMA_TAHAP[t] })))
  const [baru, setBaru] = useState(''), [sibuk, setSibuk] = useState(false), [galat, setGalat] = useState('')
  const dipakai = (t) => papan.kartu.filter(k => k.tahap === t || (['TUNGGU', 'REVISI'].includes(k.tahap) && k.tahapKerja === t)).length
  const set = (i, v) => setKerja(kerja.map((c, j) => j === i ? { ...c, nama: v } : c))
  const simpan = async () => {
    setSibuk(true); setGalat('')
    try { await api('/api/circle/ws/tahap', { method: 'PUT', body: { studioId, nama, kerja } }); selesai?.() } catch (e) { setGalat(e.message) } finally { setSibuk(false) }
  }
  return <>
    {galat && <div className="galat" style={{ marginBottom: 8 }}>{galat}</div>}
    <h4 className="ws-h">Tahap kerja (berurutan)</h4>
    <p className="redup kecil" style={{ marginTop: 0 }}>Alur tetap otomatis: Mulai masuk tahap pertama, Approve lanjut ke tahap berikutnya, setelah tahap terakhir jadi Final di-approve.</p>
    {kerja.map((c, i) => { const n = dipakai(c.kunci); return (
      <div key={c.kunci ?? 'baru' + i} className="ws-tpl" style={{ alignItems: 'center' }}>
        <span className="redup kecil" style={{ minWidth: 18 }}>{i + 1}.</span>
        <input value={c.nama} onChange={e => set(i, e.target.value)} maxLength={40} aria-label={`Nama tahap kerja ${i + 1}`} style={{ flex: 1, minWidth: 0 }} />
        <span className="redup kecil" style={{ minWidth: 48 }}>{n} card</span>
        <button type="button" className="btn kecil" disabled={i === 0} onClick={() => { const b = [...kerja]; [b[i - 1], b[i]] = [b[i], b[i - 1]]; setKerja(b) }} aria-label={`Naikkan ${c.nama}`}>↑</button>
        <button type="button" className="btn kecil" disabled={n > 0 || kerja.length <= 1} title={n > 0 ? 'Masih dipakai card. Pindahkan dulu card-nya.' : 'Hapus tahap'} onClick={() => setKerja(kerja.filter((_, j) => j !== i))} aria-label={`Hapus tahap ${c.nama}`}>✕</button>
      </div>) })}
    <form className="baris" style={{ gap: 6, margin: '8px 0' }} onSubmit={e => { e.preventDefault(); const v = baru.trim(); if (!v) return; setKerja([...kerja, { kunci: null, nama: v }]); setBaru('') }}>
      <input value={baru} onChange={e => setBaru(e.target.value)} maxLength={40} placeholder="Tahap kerja baru, mis. Shading" aria-label="Tahap kerja baru" style={{ flex: 1 }} />
      <button type="submit" className="btn kecil">+ Tambah tahap</button>
    </form>
    <h4 className="ws-h">Nama kolom lain</h4>
    {TETAP.map(([t, arti]) => <label key={t} className="ws-baris kecil" style={{ marginBottom: 4 }}><span className="redup" style={{ minWidth: 130 }}>{arti}</span><input value={nama[t]} onChange={e => setNama({ ...nama, [t]: e.target.value })} maxLength={40} style={{ flex: 1 }} /></label>)}
    <div className="ws-aksi"><button type="button" className="btn utama" disabled={sibuk} onClick={simpan}>{sibuk ? 'Menyimpan…' : 'Simpan tahap'}</button></div>
  </>
}
const LATAR = [['', 'Bawaan', 'var(--hover-strong)'], ['pink', 'Pink', 'var(--pink-subtle)'], ['biru', 'Biru', 'var(--cyan-subtle)'], ['hijau', 'Hijau', 'var(--green-subtle)'], ['oranye', 'Oranye', 'var(--amber-subtle)'], ['ungu', 'Warna studio', 'var(--accent-subtle)']]
export function AturPapan({ studioId, papan, tutup, selesai }) {
  const bawaan = !papan.kolomWs?.length
  const [kol, setKol] = useState(() => (papan.kolomWs ?? []).map(c => ({ nama: c.nama, tahap: c.tahap, lama: c.nama })))
  const [tp, setTp] = useState(() => ({ latar: null, cover: true, akun: true, orang: true, deadline: true, ...(papan.tampilWs ?? {}) }))
  const [baru, setBaru] = useState(''), [sibuk, setSibuk] = useState(false), [galat, setGalat] = useState(''), [ket, setKet] = useState('')
  const set = (i, k, v) => setKol(kol.map((c, j) => j === i ? { ...c, [k]: v } : c))
  const jumlah = (nama) => papan.kartu.filter(k => !k.freelance?.length || !papan.kolomFl).filter(k => k.kolom === nama).length
  const simpanKolom = async () => {
    const awal = papan.kolomWs ?? []
    const sama = kol.length === awal.length && kol.every((c, i) => c.nama.trim() === awal[i].nama && c.tahap === awal[i].tahap)
    if (sama) { setKet('Tidak ada perubahan kolom.'); return }
    setSibuk(true); setGalat(''); setKet('')
    try { await api('/api/circle/ws/kolom', { method: 'PUT', body: { studioId, kolom: kol } }); setKet('Kolom tersimpan.'); selesai?.(); tutup() } catch (e) { setGalat(e.message) } finally { setSibuk(false) }
  }
  const simpanTampil = async (x) => {
    setTp(x); setGalat('')
    try { await api('/api/circle/ws/tampil', { method: 'PUT', body: { studioId, tampilWs: x } }); selesai?.() } catch (e) { setGalat(e.message) }
  }
  return (
    <Modal judul="Atur papan" tutup={tutup}>
      <h3 style={{ marginTop: 0 }}>⚙ Atur papan</h3>
      {galat && <div className="galat" style={{ marginBottom: 8 }}>{galat}</div>}
      {bawaan ? <AturTahap studioId={studioId} papan={papan} selesai={() => { selesai?.(); tutup() }} /> : <>
      <h4 className="ws-h">Kolom</h4>
      <p className="redup kecil" style={{ marginTop: 0 }}>Tambah, ganti nama, hapus, dan geser urutan kolom. Tiap kolom punya arti supaya Daily Sheet, KPI, dan Archive tetap menghitung dengan benar.</p>
      {false && <p className="ws-kotak kuning kecil">Studio ini masih memakai tahap bawaan (tombol Mulai, Kirim, Approve, Minta revisi). Setelah kolom disimpan, papan berganti cara kerja seperti Trello: card digeser antar kolom, dan admin memindah ke kolom Revisi dengan catatan revisi.</p>}
      {kol.map((c, i) => { const n = c.lama ? jumlah(c.lama) : 0; return (
        <div key={i} className="ws-tpl" style={{ alignItems: 'center' }}>
          <input value={c.nama} onChange={e => set(i, 'nama', e.target.value)} maxLength={40} aria-label={`Nama kolom ${i + 1}`} style={{ flex: 1, minWidth: 0 }} />
          <select value={c.tahap} onChange={e => set(i, 'tahap', e.target.value)} disabled={n > 0} title={n > 0 ? 'Kolom berisi card: artinya tidak bisa diganti' : 'Arti kolom'} aria-label={`Arti kolom ${c.nama}`}>{ARTI_KOLOM.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
          <span className="redup kecil" style={{ minWidth: 48 }}>{n} card</span>
          <button type="button" className="btn kecil" disabled={i === 0} onClick={() => { const b = [...kol]; [b[i - 1], b[i]] = [b[i], b[i - 1]]; setKol(b) }} aria-label={`Naikkan ${c.nama}`}>↑</button>
          <button type="button" className="btn kecil" disabled={n > 0} title={n > 0 ? 'Pindahkan dulu card di kolom ini' : 'Hapus kolom'} onClick={() => setKol(kol.filter((_, j) => j !== i))} aria-label={`Hapus kolom ${c.nama}`}>✕</button>
        </div>) })}
      <form className="baris" style={{ gap: 6, margin: '8px 0' }} onSubmit={e => { e.preventDefault(); const v = baru.trim(); if (!v) return; const iDone = kol.findIndex(c => c.tahap === 'DONE'); const b = [...kol]; b.splice(iDone < 0 ? b.length : iDone, 0, { nama: v, tahap: 'RENDER', lama: null }); setKol(b); setBaru('') }}>
        <input value={baru} onChange={e => setBaru(e.target.value)} maxLength={40} placeholder="Nama kolom baru, mis. Lineart" aria-label="Nama kolom baru" style={{ flex: 1 }} />
        <button type="submit" className="btn kecil">+ Tambah kolom</button>
      </form>
      <p className="redup kecil">Kolom yang masih berisi card tidak bisa dihapus atau diganti artinya. Ganti nama boleh kapan saja, card ikut pindah nama.</p>
      <div className="ws-aksi"><button type="button" className="btn utama" disabled={sibuk} onClick={simpanKolom}>{sibuk ? 'Menyimpan…' : 'Simpan kolom'}</button>{ket && <span className="redup kecil">{ket}</span>}</div>
      </>}
      <h4 className="ws-h">Tampilan papan</h4>
      <p className="redup kecil" style={{ marginTop: 0 }}>Berlaku untuk semua orang di studio ini. Tersimpan langsung.</p>
      <div className="ws-latar" role="group" aria-label="Warna latar kolom">{LATAR.map(([v, n, w]) => <button key={v || 'bawaan'} type="button" className={(tp.latar ?? '') === v ? 'on' : ''} aria-pressed={(tp.latar ?? '') === v} title={n} aria-label={`Latar ${n}`} style={{ background: w }} onClick={() => simpanTampil({ ...tp, latar: v || null })}></button>)}</div>
      {[['cover', 'Gambar cover'], ['akun', 'Label akun'], ['orang', `Nama ${papan.musik ? 'producer' : 'illustrator'}`], ['deadline', 'Deadline']].map(([k, n]) => <label key={k} className="ws-baris kecil" style={{ marginBottom: 4 }}><input type="checkbox" checked={tp[k] !== false} onChange={e => simpanTampil({ ...tp, [k]: e.target.checked })} /> {n}</label>)}
    </Modal>
  )
}

function Modal({ judul, tutup, children, lebar }) {
  useEffect(() => { const f = (e) => { if (e.key === 'Escape') tutup() }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [tutup])
  return (
    <div className="modal-latar" onMouseDown={e => { if (e.target === e.currentTarget) tutup() }}>
      <div className={'modal ws-modal' + (lebar ? ' lebar-ws' : '')} role="dialog" aria-modal="true" aria-label={judul}>
        <button type="button" className="ws-tutup" onClick={tutup} aria-label="Tutup">×</button>
        {children}
      </div>
    </div>
  )
}

// Daftar template card: ubah, hapus, naikkan urutan (29 Des 2026)
function AturTemplate({ daftar, simpan }) {
  const [d, setD] = useState(daftar), [ubahI, setUbahI] = useState(null), [sibuk, setSibuk] = useState(false)
  const jalan = async (baru) => { setSibuk(true); if (await simpan(baru)) setD(baru); setSibuk(false) }
  const set = (i, k, v) => setD(d.map((t, j) => j === i ? { ...t, [k]: v } : t))
  if (!d.length) return <p className="redup kecil ws-kotak">Belum ada template. Isi form card baru lalu klik ⭐ Simpan jadi template.</p>
  return <div className="ws-kotak" style={{ margin: '8px 0' }}>
    {d.map((t, i) => <div key={i} className="ws-tpl">
      {ubahI === i ? <div style={{ flex: 1 }}>
        <input value={t.judul} onChange={e => set(i, 'judul', e.target.value)} maxLength={200} aria-label="Judul template" />
        <input value={t.jenis ?? ''} onChange={e => set(i, 'jenis', e.target.value)} maxLength={80} placeholder="Jenis pekerjaan" aria-label="Jenis template" style={{ marginTop: 4 }} />
        <textarea rows={3} value={t.brief ?? ''} onChange={e => set(i, 'brief', e.target.value)} placeholder="Detail brief" aria-label="Brief template" style={{ marginTop: 4 }} />
        <div className="ws-aksi"><button type="button" className="btn kecil utama" disabled={sibuk || !t.judul.trim()} onClick={async () => { await jalan(d); setUbahI(null) }}>Simpan</button><button type="button" className="btn kecil" onClick={() => { setD(daftar); setUbahI(null) }}>Batal</button></div>
      </div> : <><span style={{ flex: 1 }}><b>{t.judul}</b>{t.jenis && <span className="redup kecil"> · {t.jenis}</span>}</span>
        <button type="button" className="btn kecil" disabled={sibuk || i === 0} onClick={() => { const b = [...d]; [b[i - 1], b[i]] = [b[i], b[i - 1]]; jalan(b) }} aria-label="Naikkan">↑</button>
        <button type="button" className="btn kecil" disabled={sibuk} onClick={() => setUbahI(i)}>Ubah</button>
        <button type="button" className="btn kecil" disabled={sibuk} onClick={() => { if (window.confirm(`Hapus template "${t.judul}"?`)) jalan(d.filter((_, j) => j !== i)) }}>Hapus</button></>}
    </div>)}
  </div>
}
function CardBaru({ studioId, papan, tutup, selesai: beres }) {
  const bebas = !!papan.kolomWs?.length
  const [f, setF] = useState({ judul: '', jenis: '', akunNama: papan.akun[0] ?? '', illustratorId: '', illustratorLain: [], deadline: '', tahap: 'TODO', kolom: papan.kolomWs?.[0]?.nama ?? '', briefDetail: '', cek: '' }), [galat, setGalat] = useState(''), [kirim, setKirim] = useState(false)
  // 29 Des 2026: template card bisa ditambah, diubah, dihapus dari web kerja (admin/koordinator)
  const [tpl, setTpl] = useState(papan.templateWs ?? []), [atur, setAtur] = useState(false), [infoTpl, setInfoTpl] = useState(''), [pilihTpl, setPilihTpl] = useState('')
  const pakaiTemplate = (i) => { const t = tpl[i]; setPilihTpl(String(i)); if (t) setF({ ...f, judul: t.judul, jenis: t.jenis ?? '', briefDetail: bersihMd(t.brief ?? '') }) }
  const simpanTpl = async (daftar, pesan) => {
    setGalat(''); try { const r = await api('/api/circle/ws/template', { method: 'PUT', body: { studioId, templateWs: daftar } }); setTpl(r.templateWs ?? daftar); papan.templateWs = r.templateWs ?? daftar; setInfoTpl(pesan); return true } catch (er) { setGalat(er.message); return false }
  }
  const jadikanTpl = () => { if (!f.judul.trim()) return setGalat('Isi judul card dulu untuk dijadikan template'); simpanTpl([...tpl, { judul: f.judul.trim(), jenis: f.jenis.trim(), brief: f.briefDetail }], `✓ "${f.judul.trim()}" tersimpan jadi template.`) }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const simpan = async (e) => {
    e.preventDefault(); setKirim(true); setGalat('')
    try { await api('/api/circle/ws/kartu', { method: 'POST', body: { ...f, studioId, cek: f.cek.split('\n') } }); beres() } catch (er) { setGalat(er.message); setKirim(false) }
  }
  return (
    <Modal judul="Card baru" tutup={tutup}>
      <form onSubmit={simpan}>
        <h3>Card baru</h3>
        <p className="redup kecil" style={{ marginTop: -6 }}>Untuk pekerjaan yang tidak lewat Daily Sheet atau Form PH. Order dari Daily Sheet otomatis jadi card. Moodboard, attachment, dan jadwal per hari bisa ditambah setelah card dibuat, di Detail card.</p>
        {galat && <div className="galat">{galat}</div>}
        <div className="baris" style={{ alignItems: 'flex-end', gap: 8 }}>
          <label style={{ flex: 1, margin: 0 }}>Pakai template<select value={pilihTpl} onChange={e => pakaiTemplate(Number(e.target.value))}><option value="" disabled>{tpl.length ? 'Pilih template…' : 'Belum ada template'}</option>{tpl.map((t, i) => <option key={i} value={i}>{t.judul}</option>)}</select></label>
          <button type="button" className="btn kecil" onClick={() => setAtur(!atur)}>{atur ? 'Tutup' : '⚙ Atur template'}</button>
        </div>
        {atur && <AturTemplate daftar={tpl} simpan={(d) => simpanTpl(d, '✓ Template diperbarui.')} />}
        {infoTpl && <p className="redup kecil" style={{ margin: '4px 0 0' }}>{infoTpl}</p>}
        <label>Judul card (nama klien - pekerjaan)<input value={f.judul} onChange={set('judul')} required maxLength={200} placeholder="Contoh: Croissanting - Trailer Scene 2" /></label>
        <div className="dua">
          <label>Jenis pekerjaan<input value={f.jenis} onChange={set('jenis')} maxLength={80} placeholder="Contoh: Anime Illustration" /></label>
          <label>Akun<select value={f.akunNama} onChange={set('akunNama')}><option value="">—</option>{papan.akun.map(a => <option key={a}>{a}</option>)}</select></label>
          <PilihIlus tim={papan.tim} nilai={f} ubah={v => setF({ ...f, ...v })} kata={papan.musik ? 'producer' : 'illustrator'} />
          <label>Deadline<input type="date" value={f.deadline} onChange={set('deadline')} /></label>
          {bebas ? <label>Kolom<select value={f.kolom} onChange={set('kolom')}>{papan.kolomWs.map(c => <option key={c.nama}>{c.nama}</option>)}</select></label>
            : <label>Mulai di tahap<select value={f.tahap} onChange={set('tahap')}>{['TODO', ...TAHAP_KERJA].map(t => <option key={t} value={t}>{NAMA_TAHAP[t]}</option>)}</select></label>}
        </div>
        <label>Detail brief<textarea rows={3} value={f.briefDetail} onChange={set('briefDetail')} maxLength={6000} placeholder="Apa yang harus digambar, gaya, jumlah ekspresi, dll." /></label>
        <label>Checklist tahap pertama (satu baris satu poin)<textarea rows={3} value={f.cek} onChange={set('cek')} placeholder={'Sketch pose utama\nSketch ekspresi'} /></label>
        <div className="modal-aksi"><button type="button" className="btn" onClick={tutup}>Batal</button><button type="button" className="btn" onClick={jadikanTpl} disabled={kirim}>⭐ Simpan jadi template</button><button className="btn utama" disabled={kirim}>{kirim ? 'Menyimpan…' : 'Simpan card'}</button></div>
      </form>
    </Modal>
  )
}

// ── Data & aksi satu card (dipakai halaman admin dan jendela illustrator) ─────────────────────────────────────────────
function useKartu(id, segarkan) {
  const [k, setK] = useState(null), [galat, setGalat] = useState(''), [sibuk, setSibuk] = useState(false)
  const muat = useCallback(() => api(`/api/circle/ws/kartu/${id}`).then(x => { pakaiAlur(x.alur); setK(x); setGalat('') }).catch(e => setGalat(e.message)), [id])
  useEffect(() => { muat() }, [muat])
  const jalan = async (fn) => { setSibuk(true); setGalat(''); try { const r = await fn(); await muat(); segarkan?.(); return r ?? true } catch (er) { setGalat(er.message); return null } finally { setSibuk(false) } }
  const aksi = (nama, ekstra = {}) => jalan(() => api(`/api/circle/ws/kartu/${id}/aksi`, { method: 'POST', body: { aksi: nama, ...ekstra } }))
  const unggah = (files, data) => { const { ok, ditolak } = saringFile(files, !!k?.musik); if (ditolak) setGalat(`${ditolak} file dilewati (${k?.musik ? 'bukan gambar atau audio MP3/WAV, file kosong, atau terlalu besar' : `bukan gambar, file kosong, atau lebih dari ${MAKS_MB} MB`}). Kalau file dari iCloud, simpan dulu ke perangkat lalu pilih ulang`); if (!ok.length) return Promise.resolve(null); return jalan(() => unggahGambar(id, ok, data)) }
  return { k, galat, setGalat, sibuk, jalan, aksi, unggah, muat }
}
const infoCard = (k) => {
  const revAktif = k.revisiDaftar.find(r => r.status !== 'SELESAI')
  // 24 Des 2026: satu checklist umum untuk semua card (tanpa poin per tahap); revisi tetap punya checklist sendiri
  const kunciCek = k.tahap === 'REVISI' && revAktif ? 'REV:' + revAktif.id : null
  const cekUmum = k.cekDaftar.filter(c => !String(c.tahap ?? '').startsWith('REV:') && c.tahap !== 'LANGKAH')
  const langkah = k.cekDaftar.filter(c => c.tahap === 'LANGKAH').sort((a, b) => a.urutan - b.urutan) // studio musik (28 Des 2026)
  const cekAktif = kunciCek ? k.cekDaftar.filter(c => c.tahap === kunciCek) : cekUmum
  const cekLain = kunciCek ? cekUmum : []
  const hasilIni = k.tahap === 'REVISI' && revAktif ? k.lampiranDaftar.filter(l => l.jenis === 'HASIL' && l.revisiId === revAktif.id) : TAHAP_KERJA.includes(k.tahap) ? k.lampiranDaftar.filter(l => l.jenis === 'HASIL' && l.tahap === k.tahap && !l.revisiId) : []
  const urut = ['TODO', ...TAHAP_KERJA, 'DONE']
  const posisi = urut.indexOf(k.tahap === 'TUNGGU' || k.tahap === 'REVISI' ? k.tahapKerja : k.tahap === 'APPROVED' ? 'DONE' : k.tahap)
  return { revAktif, kunciCek, cekAktif, cekLain, hasilIni, urut, posisi, langkah, kurang: cekAktif.filter(c => !c.selesai).length }
}
const Tahapan = ({ k, info }) => <div className="ws-tahap" aria-label="Tahap">{info.urut.map((t, i) => <span key={t} className={i < info.posisi ? 'ok' : i === info.posisi ? 'kini' : ''}>{t === 'TODO' ? (k.tahap === 'TODO' ? 'To Do' : 'Brief') : NAMA_TAHAP[t]}{k.tahap === 'REVISI' && i === info.posisi ? ' · revisi' : ''}</span>)}</div>
// 27 Des 2026 (Karsa): studio dengan kolom sendiri (persis Trello) memindah card seperti di Trello
const ChipKolom = ({ k }) => <div className="ws-tahap" aria-label="Kolom"><span className="kini">{k.kolom}</span></div>
// 29 Des 2026: admin memindah card ke kolom REVISI (kolom bebas) → isi catatan revisi dulu, tercatat di Riwayat revisi
function PindahKolom({ k, bisa, sibuk, aksi, kelola = false, awal = null }) {
  const [rev, setRev] = useState(awal ? { kolom: awal, notes: '', cek: '' } : null)
  if (!bisa) return <p className="redup kecil">Kolom sekarang: <b>{k.kolom}</b></p>
  const pilih = (nama) => { const c = k.kolomWs.find(x => x.nama === nama); if (kelola && c?.tahap === 'REVISI' && k.kolom !== nama) setRev({ kolom: nama, notes: '', cek: '' }); else aksi('pindah', { kolom: nama }) }
  const ke = (k.revisiDaftar?.length ?? 0) + 1
  const kirim = async (e) => { e.preventDefault(); if (await aksi('pindah', { kolom: rev.kolom, notes: rev.notes, cek: rev.cek.split('\n') })) setRev(null) }
  return <>
    <label className="ws-baris kecil">Pindah ke kolom <select value={rev?.kolom ?? k.kolom ?? ''} disabled={sibuk} onChange={e => pilih(e.target.value)}>{k.kolomWs.map(c => <option key={c.nama} value={c.nama}>{c.nama}</option>)}</select></label>
    {rev && <form className="ws-kotak merah" onSubmit={kirim} style={{ marginTop: 10 }}>
      <h4 className="ws-h" style={{ marginTop: 0 }}>Catatan revisi ke-{ke}</h4>
      <label className="kecil">Apa yang perlu diperbaiki? (wajib)<textarea required rows={3} value={rev.notes} onChange={e => setRev({ ...rev, notes: e.target.value })} placeholder="Contoh: vokal di reff kurang jelas, naikkan sedikit" /></label>
      <label className="kecil">Checklist perbaikan (opsional, satu per baris)<textarea rows={3} value={rev.cek} onChange={e => setRev({ ...rev, cek: e.target.value })} placeholder={'Naikkan volume vokal reff\nKurangi reverb'} /></label>
      {ke > 3 && <p className="ws-kotak kuning kecil" style={{ margin: '6px 0' }}>Ini revisi ke-{ke}, sudah lewat batas KPI 3x revisi internal. Tetap bisa dikirim dan tercatat.</p>}
      <div className="ws-aksi"><button type="submit" className="btn merah" disabled={sibuk || !rev.notes.trim()}>Pindah ke {rev.kolom} & kabari {k.musik ? 'producer' : 'illustrator'}</button><button type="button" className="btn" onClick={() => setRev(null)}>Batal</button></div>
    </form>}
  </>
}
// Tahapan produksi musik (28 Des 2026): checklist step per jenis order, dibuat otomatis oleh server
function TahapanMusik({ daftar, bisa, sibuk, jalan, h = 'ws-h' }) {
  if (!daftar.length) return null
  const n = daftar.filter(c => c.selesai).length
  return <div className="ws-langkah">
    <h4 className={h}>Tahapan produksi</h4>
    <span className="ws-bar"><i style={{ width: `${(n / daftar.length) * 100}%` }} /></span>
    <span className="redup kecil">{n} dari {daftar.length} tahap{n === daftar.length ? ', siap QC' : daftar.find(c => !c.selesai) ? `, berikutnya ${daftar.find(c => !c.selesai).teks}` : ''}</span>
    <DaftarCek daftar={daftar} bisa={bisa} sibuk={sibuk} jalan={jalan} />
  </div>
}
function DaftarCek({ daftar, bisa, kelola, sibuk, jalan }) {
  return daftar.map(c => (
    <label key={c.id} className="ws-cek"><input type="checkbox" checked={c.selesai} disabled={!bisa || sibuk} onChange={e => jalan(() => api(`/api/circle/ws/cek/${c.id}`, { method: 'PUT', body: { selesai: e.target.checked } }))} /> <span>{bersihMd(c.teks)}</span>
      {kelola && <button type="button" className="btn kecil" style={{ marginLeft: 'auto' }} onClick={e => { e.preventDefault(); if (window.confirm('Hapus poin checklist ini?')) jalan(() => api(`/api/circle/ws/cek/${c.id}`, { method: 'DELETE' })) }} aria-label={`Hapus ${c.teks}`}>×</button>}
    </label>
  ))
}
// 2 Jan 2027: link di brief, notes, dan revisi bisa langsung diklik
const POLA_LINK = /(https?:\/\/[^\s<>"')\]]+)/g
export function Tautkan({ teks }) {
  const t = String(teks ?? '')
  return t.split(POLA_LINK).map((b, i) => (i % 2 ? <a key={i} href={b} target="_blank" rel="noopener noreferrer" className="ws-tautan">{b}</a> : b))
}
function TeksPanjang({ teks, baris = 6 }) {
  const [buka, setBuka] = useState(false)
  const t = bersihMd(teks), panjang = t.split('\n').length > baris || t.length > 420
  return (
    <>
      <div className={'ws-teks' + (panjang && !buka ? ' tutup' : '')} style={{ '--baris': baris }}><Tautkan teks={t} /></div>
      {panjang && <button type="button" className="ws-lagi" onClick={() => setBuka(!buka)} aria-expanded={buka}>{buka ? 'Tutup ▴' : 'Lihat selengkapnya ▾'}</button>}
    </>
  )
}
// PDF brief (23 Des 2026): dibuka di tab baru lewat blob (perlu token)
async function bukaPdf(id) {
  const w = window.open('', '_blank')
  try {
    const r = await fetch(urlGambar(id), { headers: { Authorization: `Bearer ${ambilToken()}` }, credentials: 'include' })
    if (!r.ok) throw new Error('PDF tidak bisa dibuka')
    const u = URL.createObjectURL(await r.blob()); if (w) w.location.href = u; else window.location.href = u
  } catch (e) { w?.close(); alert(e.message) }
}
function BriefPdf({ k, jalan }) {
  const pdf = k.lampiranDaftar.filter(l => l.jenis === 'BRIEF' && l.adaBerkas)
  if (!pdf.length) return null
  return <div className="ws-brief-pdf">{pdf.map(l => (
    <span key={l.id} className="ws-brief-pdf-item">
      <button type="button" className="btn kecil" onClick={() => bukaPdf(l.id)} title={l.nama}>📄 Buka brief PDF{pdf.length > 1 ? `: ${l.nama}` : ''}</button>
      {k.kelola && jalan && <button type="button" className="ws-ikon-btn" aria-label={`Hapus ${l.nama}`} title="Hapus PDF brief" onClick={() => { if (window.confirm(`Hapus PDF brief "${l.nama}"? Teks dan gambar yang sudah masuk card tidak ikut terhapus.`)) jalan(() => api(`/api/circle/ws/lampiran/${l.id}`, { method: 'DELETE' })) }}>×</button>}
    </span>
  ))}</div>
}
function TombolBriefPdf({ k, jalan, sibuk }) {
  const ref = useRef(null), [ket, setKet] = useState('')
  const pilih = async (f) => {
    if (!f) return
    if (f.size > 20 * 1024 * 1024) { setKet('PDF maksimal 20 MB.'); return }
    const fd = new FormData(); fd.append('berkas', f); setKet('Membaca PDF…')
    try {
      let h; await jalan(async () => { h = await kirimDenganProgres(`/api/circle/ws/kartu/${k.id}/brief-pdf`, fd, null, ambilToken()) })
      setKet(h ? (!h.dukung ? 'PDF tersimpan, tapi server belum bisa membaca isinya.' : `Selesai: ${h.adaTeks ? 'teks masuk Detail brief' : 'tidak ada teks'}, ${h.gambar} gambar masuk moodboard. Cek dan rapikan lewat Edit brief.`) : '')
    } catch (e) { setKet(e.message) } finally { if (ref.current) ref.current.value = '' }
  }
  return <>
    <input ref={ref} type="file" accept="application/pdf,.pdf" hidden onChange={e => pilih(e.target.files?.[0])} />
    <button type="button" className="btn kecil" disabled={sibuk} onClick={() => ref.current?.click()}>⬆ Brief PDF</button>
    {ket && <span className="redup kecil" style={{ flexBasis: '100%' }}>{ket}</span>}
  </>
}
// 2 Jan 2027 (Kepala Circle): gambar di dalam brief (gambar moodboard bertanda diBrief) + keterangan di bawahnya
function GambarBrief({ k }) {
  const [besar, setBesar] = useState(null)
  const gb = k.lampiranDaftar.filter(l => l.jenis === 'MOODBOARD' && l.diBrief && l.adaBerkas)
  // 2 Jan 2027: audio attachment dari admin bisa langsung diputar di brief (hasil producer tidak ikut)
  const audio = k.lampiranDaftar.filter(l => l.jenis === 'LAMPIRAN' && l.diBrief && l.adaBerkas && adalahAudio(l))
  if (!gb.length && !audio.length) return null
  return (
    <>
      {audio.length > 0 && <>
        <span className="ws-kecil-judul ws-blok">Audio referensi</span>
        <div className="ws-audio">{audio.map(l => <div key={l.id} className="ws-audio-baris"><b className="kecil" style={{ overflowWrap: 'anywhere' }}>🎵 {l.catatan || l.nama}</b><PutarAudio id={l.id} nama={l.nama} /></div>)}</div>
      </>}
      {gb.length > 0 && <span className="ws-kecil-judul ws-blok">Gambar di brief</span>}
      <div className="ws-brief-gambar">{gb.map(l => <figure key={l.id}><Gambar id={l.id} alt={l.catatan || 'Gambar brief'} onClick={() => setBesar(l.id)} />{l.catatan && <figcaption><Tautkan teks={l.catatan} /></figcaption>}</figure>)}</div>
      {besar && <LihatBesar id={besar} tutup={() => setBesar(null)} />}
    </>
  )
}
function BriefDl({ k, papan, jalan }) {
  const flNama = k.freelanceId ? (k.freelance?.find(f => f.id === k.freelanceId)?.nama ?? 'freelance') : null
  const talent = k.briefTalent ? bersihMd(k.briefTalent) : [k.illustrator, flNama && `${flNama} (freelance)`, ...new Set(k.jadwal.filter(j => !semuaIlus(k).includes(j.userId)).map(j => j.nama))].filter(Boolean).join(', ') || 'Belum ditentukan'
  return (
    <div className="ws-brief">
      <BriefPdf k={k} jalan={jalan} />
      <div className="ws-info">
        <div><span>Jenis pekerjaan</span><b>{k.jenis ?? '—'}</b></div>
        <div><span>Delivery time</span><b>{tglPanjang(k.deadline)}</b></div>
        <div><span>{k.musik ? 'Durasi / format' : 'Size artboard'}</span><b>{k.briefSize ? bersihMd(k.briefSize) : '—'}</b></div>
        {papan.kelola && k.pelemparNama && <div><span>Harga PH</span><b>{k.hargaPh ? formatRp(k.hargaPh) : '—'}</b></div>}
        <div><span>Source files</span><b>{k.briefSource ? bersihMd(k.briefSource) : '—'}</b></div>
        <div><span>Talent{k.jadwal.length > 0 ? ' (diatur per hari)' : ''}</span><b style={{ whiteSpace: 'pre-wrap' }}>{talent}</b></div>
        <div><span>Source files (Drive)</span><b>{k.driveUrl ? <a href={k.driveUrl} target="_blank" rel="noopener noreferrer">📁 Buka folder</a> : '—'}</b></div>
      </div>
      <span className="ws-kecil-judul">Detail brief</span>
      {k.briefDetail ? <TeksPanjang teks={k.briefDetail} /> : <p className="redup kecil" style={{ margin: 0 }}>—</p>}
      <GambarBrief k={k} />
      {(papan.kelola || k.trelloUrl) && <p className="redup kecil" style={{ margin: '8px 0 0' }}>{papan.kelola && (k.orderId ? 'Terhubung ke Daily Sheet.' : 'Belum terhubung ke Daily Sheet.')}{k.trelloUrl && <> <a href={k.trelloUrl} target="_blank" rel="noopener noreferrer">Card lama di Trello</a></>}</p>}
    </div>
  )
}
function Moodboard({ k, kelola, kecil, sibuk, jalan, besar }) {
  const mood = k.lampiranDaftar.filter(l => l.jenis === 'MOODBOARD' && l.adaBerkas)
  const [catat, setCatat] = useState(null)
  const ambilWarna = () => jalan(async () => {
    const warna = []
    for (const l of mood.slice(0, 6)) {
      const img = new Image(); img.src = await urlGambar(l.id); await img.decode()
      const c = document.createElement('canvas'); c.width = 24; c.height = 24; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 24, 24)
      const p = x.getImageData(0, 0, 24, 24).data; let r = 0, g = 0, b = 0, n = 0
      for (let i = 0; i < p.length; i += 4) { if (p[i + 3] < 128) continue; r += p[i]; g += p[i + 1]; b += p[i + 2]; n++ }
      if (n) warna.push('#' + [r, g, b].map(v => Math.round(v / n).toString(16).padStart(2, '0')).join(''))
    }
    await api(`/api/circle/ws/kartu/${k.id}`, { method: 'PUT', body: { palet: warna } })
  })
  const unduh = async () => {
    const W = 1200, kol = 3, sel = W / kol, baris = Math.ceil(mood.length / kol) || 1, H = baris * sel + 140
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H); x.fillStyle = '#111'; x.font = 'bold 32px sans-serif'; x.fillText(k.judul.slice(0, 60), 24, 52)
    for (const [i, l] of mood.entries()) {
      const img = new Image(); img.src = await urlGambar(l.id); await img.decode()
      const s = Math.min(img.width, img.height), dx = (i % kol) * sel, dy = 80 + Math.floor(i / kol) * sel
      x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, dx + 6, dy + 6, sel - 12, sel - 12)
      if (l.catatan) { x.fillStyle = 'rgba(17,17,17,.78)'; x.fillRect(dx + 14, dy + sel - 54, sel - 28, 36); x.fillStyle = '#fff'; x.font = 'bold 20px sans-serif'; x.fillText(l.catatan.slice(0, 32), dx + 24, dy + sel - 29) }
    }
    k.palet.forEach((w, i) => { x.fillStyle = w; x.fillRect(24 + i * 70, H - 52, 56, 40) })
    const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = `moodboard-${k.judul.replace(/[^\w-]+/g, '-').slice(0, 40)}.png`; a.click()
  }
  const geser = (l, arah) => { const i = mood.indexOf(l), j = i + arah; if (j < 0 || j >= mood.length) return; jalan(async () => { await api(`/api/circle/ws/lampiran/${mood[i].id}`, { method: 'PUT', body: { urutan: j } }); await api(`/api/circle/ws/lampiran/${mood[j].id}`, { method: 'PUT', body: { urutan: i } }) }) }
  return (
    <div>
      {!mood.length ? <p className="redup kecil">{kelola ? 'Belum ada gambar. Unggah referensi dari klien supaya jadi moodboard.' : 'Belum ada moodboard dari admin.'}</p> : (
        <div className={'ws-mood' + (kecil ? ' kecil' : '')}>
          {mood.map((l, i) => (
            <figure key={l.id} className={i === 0 ? 'b' : i === 1 ? 't' : i === mood.length - 1 && mood.length > 3 ? 'l' : ''}>
              <Gambar id={l.id} alt={l.catatan ?? 'Referensi'} onClick={() => besar(l.id)} />
              {l.catatan && <figcaption>{l.catatan}</figcaption>}
              {kelola && !kecil && <span className="ws-mood-alat"><button type="button" onClick={() => geser(l, -1)} aria-label="Geser ke kiri" disabled={sibuk}>◀</button><button type="button" onClick={() => setCatat({ id: l.id, teks: l.catatan ?? '' })} aria-label="Beri catatan">✎</button><button type="button" onClick={() => geser(l, 1)} aria-label="Geser ke kanan" disabled={sibuk}>▶</button><button type="button" onClick={() => { if (window.confirm('Hapus gambar ini dari moodboard?')) jalan(() => api(`/api/circle/ws/lampiran/${l.id}`, { method: 'DELETE' })) }} aria-label="Hapus">×</button><button type="button" onClick={() => jalan(() => api(`/api/circle/ws/lampiran/${l.id}`, { method: 'PUT', body: { diBrief: !l.diBrief } }))} aria-label={l.diBrief ? 'Keluarkan dari brief' : 'Tampilkan di brief'} title={l.diBrief ? 'Tampil di brief (klik untuk keluarkan)' : 'Tampilkan di brief'} disabled={sibuk} className={l.diBrief ? 'on' : ''}>📄</button></span>}
            </figure>
          ))}
        </div>
      )}
      {catat && <form className="baris" style={{ gap: 6, margin: '6px 0' }} onSubmit={e => { e.preventDefault(); jalan(async () => { await api(`/api/circle/ws/lampiran/${catat.id}`, { method: 'PUT', body: { catatan: catat.teks } }); setCatat(null) }) }}><input value={catat.teks} onChange={e => setCatat({ ...catat, teks: e.target.value })} maxLength={300} placeholder="Catatan gambar, mis. Rambut perak" style={{ flex: 1 }} aria-label="Catatan gambar" autoFocus /><button className="btn kecil utama" disabled={sibuk}>Simpan</button><button type="button" className="btn kecil" onClick={() => setCatat(null)}>Batal</button></form>}
      {k.palet.length > 0 && <div className="ws-palet">{k.palet.map(w => <span key={w}><i style={{ background: w }} />{w}</span>)}</div>}
      {kelola && !kecil && (
        <div className="baris" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
          <button type="button" className="btn kecil" disabled={sibuk || !mood.length} onClick={ambilWarna}>Ambil warna dari gambar</button>
          <button type="button" className="btn kecil" disabled={!mood.length} onClick={unduh}>Unduh moodboard (PNG)</button>
          <span className="redup kecil">Tampil juga di card illustrator.</span>
        </div>
      )}
    </div>
  )
}
function RiwayatRevisi({ k, besar }) {
  if (!k.revisiDaftar.length) return <p className="redup kecil">Belum ada revisi.</p>
  return k.revisiDaftar.map(r => {
    const coret = k.lampiranDaftar.filter(l => l.jenis === 'REVISI' && l.revisiId === r.id && l.adaBerkas)
    const hasil = k.lampiranDaftar.filter(l => l.jenis === 'HASIL' && l.revisiId === r.id && l.adaBerkas)
    const sebelum = coret.length ? coret : k.lampiranDaftar.filter(l => l.jenis === 'HASIL' && l.tahap === r.tahap && !l.revisiId && l.adaBerkas && new Date(l.createdAt) < new Date(r.createdAt)).slice(0, 1)
    return (
      <div key={r.id} className="ws-rev">
        <div className="baris ws-rev-kepala" style={{ gap: 6 }}><b>Revisi ke-{r.ke}{k.kolomWs ? ` · ${r.olehNama ?? ''}` : ` · ${NAMA_TAHAP[r.tahap]}`}</b><span className={'ws-p ' + (r.status === 'SELESAI' ? 'hijau' : r.status === 'DIKIRIM' ? 'kuning' : 'merah')} style={{ marginLeft: 'auto' }}>{r.status === 'SELESAI' ? `Selesai · di-approve ${tglPendek(r.selesaiPada)}` : r.status === 'DIKIRIM' ? 'Dikirim, menunggu cek' : 'Harus dikerjakan'}</span></div>
        <div className="redup kecil">Notes {r.olehNama ?? 'admin'} · {tglPendek(r.createdAt)}</div><div className="ws-rev-notes"><Tautkan teks={r.notes} /></div>
        {(sebelum.length > 0 || hasil.length > 0) && (
          <div className="ws-revgb">
            {sebelum.slice(0, 2).map(l => <figure key={l.id}><Gambar id={l.id} onClick={() => besar(l.id)} alt="Sebelum" /><figcaption className="redup kecil">{l.jenis === 'REVISI' ? 'Coretan admin' : 'Sebelum'}</figcaption></figure>)}
            {hasil.length > 0 && <span aria-hidden="true">→</span>}
            {hasil.slice(0, 3).map(l => <figure key={l.id}><Gambar id={l.id} onClick={() => besar(l.id)} alt="Hasil revisi" /><figcaption className="redup kecil">Hasil {l.olehNama?.split(' ')[0] ?? ''} · {tglPendek(l.createdAt)}</figcaption></figure>)}
          </div>
        )}
      </div>
    )
  })
}
function NotesTambahan({ k, kelola, sibuk, jalan }) {
  const [notes, setNotes] = useState(''), [kabari, setKabari] = useState(true)
  return (
    <>
      {k.notes.length === 0 ? <p className="redup kecil">Belum ada notes.</p> : <ul className="ws-list">{k.notes.map(n => <li key={n.id}><b>{tglPendek(n.createdAt)} · {n.olehNama ?? 'admin'}:</b> <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><Tautkan teks={n.teks} /></span></li>)}</ul>}
      {kelola && (
        <form onSubmit={e => { e.preventDefault(); const t = notes.trim(); if (t) jalan(async () => { await api(`/api/circle/ws/kartu/${k.id}/notes`, { method: 'POST', body: { teks: t, kabari } }); setNotes('') }) }}>
          <label>Tulis notes baru<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} maxLength={3000} placeholder="Contoh: Klien minta warna mata lebih terang" /></label>
          <label className="kecil ws-baris"><input type="checkbox" checked={kabari} onChange={e => setKabari(e.target.checked)} /> Kabari illustrator (muncul tanda Brief diubah di card-nya)</label>
          <button className="btn kecil utama" disabled={sibuk} style={{ marginTop: 6 }}>+ Tambah notes</button>
        </form>
      )}
    </>
  )
}

// ── Halaman Detail card (admin) ───────────────────────────────────────────────────────────────────────────────────────
// terbatas (2 Jan 2027, Kepala Circle): producer studio musik melihat tampilan yang sama persis dengan Art Director/admin,
// tanpa tombol khusus pengelola (edit brief, jadwal, moodboard, hapus card). Izin tetap dicek server.
export function DetailAdmin({ id, papan, studioId, kembali, segarkan, awalRevisi = null, terbatas = false }) {
  const { k, galat, setGalat, sibuk, jalan, aksi, unggah, muat } = useKartu(id, segarkan)
  const kl = !terbatas, milik = !!k?.milikSaya
  const [atur, setAtur] = useState(false), [pulih, setPulih] = useState({ ke: '', notes: '' })
  const [edit, setEdit] = useState(null), [rev, setRev] = useState(null), [cekBaru, setCekBaru] = useState(''), [jadwal, setJadwal] = useState(null), [besar, setBesar] = useState(null), [semuaLampir, setSemuaLampir] = useState(false)
  if (!k) return <div className="ws"><button type="button" className="btn kecil" onClick={kembali}>← Kembali ke Workspace</button><div className={galat ? 'galat' : 'redup'} style={{ marginTop: 10 }}>{galat || 'Memuat…'}</div></div>
  const info = infoCard(k)
  const tahapSkr = k.tahap === 'TUNGGU' ? k.tahapKerja : TAHAP_KERJA.includes(k.tahap) ? k.tahap : k.tahap === 'APPROVED' ? tahapAkhir() : null
  const sisaRev = (t) => papan.maksRevisi - k.revisiDaftar.filter(r => r.tahap === t).length
  const hasil = k.lampiranDaftar.filter(l => l.jenis === 'HASIL' && l.adaBerkas)
  const lampir = k.lampiranDaftar.filter(l => !['MOODBOARD', 'SUMBER', 'BRIEF'].includes(l.jenis)), RINGKAS = 10, lampirTampil = semuaLampir || lampir.length <= RINGKAS ? lampir : lampir.slice(0, 4)
  const asal = [k.pelemparNama ? `PH LTK dari ${k.pelemparNama}` : k.akunNama ? `Akun ${k.akunNama}` : null, `${k.musik ? 'Producer' : 'Illustrator'} ${k.illustrator ?? 'belum ditentukan'}`, `Deadline ${tglPanjang(k.deadline)}`].filter(Boolean).join(' · ')
  const kirimRevisi = async (e) => {
    e.preventDefault()
    const r = await aksi('revisi', { notes: rev.notes, tahap: rev.tahap, cek: rev.cek.split('\n') })
    if (r?.revisiId && rev.files?.length) await unggah(rev.files, { jenis: 'REVISI', revisiId: r.revisiId, tahap: rev.tahap })
    if (r) setRev(null)
  }
  return (
    <div className="ws">
      <button type="button" className="btn kecil" onClick={kembali}>← Kembali ke Workspace</button>
      <h2 className="ws-judul">{k.judul}</h2>
      <p className="sub" style={{ marginTop: 0 }}>{asal}</p>
      {k.kolomWs ? <ChipKolom k={k} /> : <Tahapan k={k} info={info} />}
      {galat && <div className="galat" style={{ marginBottom: 10 }} role="alert">{galat} <button type="button" className="btn kecil" onClick={() => setGalat('')}>Tutup</button></div>}
      {kl && k.perluDicek && <div className="ws-kotak kuning">Order ini masuk dari form dan belum dicek. Cek isinya, pilih illustrator di <b>Dikerjakan oleh</b>, lalu klik <b>Sudah dicek</b>. Order otomatis masuk Daily Sheet. Kalau isian iseng, hapus card ini. <button type="button" className="btn kecil utama" disabled={sibuk} onClick={() => jalan(() => api(`/api/circle/ws/kartu/${id}/daily-sheet`, { method: 'POST' }))}>Sudah dicek</button> <button type="button" className="btn kecil" disabled={sibuk} onClick={() => jalan(() => api(`/api/circle/ws/kartu/${id}`, { method: 'PUT', body: { perluDicek: false } }))}>Dicek, tanpa Daily Sheet</button></div>}
      {kl && !k.perluDicek && k.pelemparNama && !k.orderId && <div className="ws-kotak">Order PH ini belum ada di Daily Sheet. <button type="button" className="btn kecil utama" disabled={sibuk} onClick={() => jalan(() => api(`/api/circle/ws/kartu/${id}/daily-sheet`, { method: 'POST' }))}>Masukkan ke Daily Sheet</button></div>}
      <div className="ws-dua">
        <div>
          <div className="panel">
            {k.papanFreelance && <div className="ws-kotak" style={{ marginBottom: 10 }}>
              <h4 className="ws-h" style={{ marginTop: 0 }}>Jenis kerjaan</h4>
              <div className="baris" style={{ gap: 6 }}>{[['', '🎵 Musik'], ['ILUSTRASI', '🎨 Ilustrasi']].map(([v, n]) => <button key={n} type="button" className={'btn kecil' + ((k.jenisKerja === 'ILUSTRASI' ? 'ILUSTRASI' : '') === v ? ' utama' : '')} disabled={sibuk} onClick={() => jalan(() => api(`/api/circle/ws/kartu/${k.id}`, { method: 'PUT', body: { jenisKerja: v } }))}>{n}</button>)}</div>
              <p className="redup kecil" style={{ margin: '6px 0 0' }}>Tahapan produksi ikut pilihan ini. Mengganti pilihan memulai tahapan dari awal.</p>
            </div>}
            <TahapanMusik daftar={info.langkah} bisa={kl || milik} sibuk={sibuk} jalan={jalan} h="ws-h0" />
            <h3 className="ws-h0">{info.kunciCek ? 'Checklist revisi' : 'Checklist'}</h3>
            {info.cekAktif.length ? <DaftarCek daftar={info.cekAktif} bisa={kl || milik} kelola={kl} sibuk={sibuk} jalan={jalan} /> : <p className="redup kecil">Belum ada poin checklist.</p>}
            {kl && (TAHAP_KERJA.includes(k.tahap) || k.tahap === 'TODO' || info.kunciCek) && (
              <form className="baris" style={{ gap: 6, marginTop: 6 }} onSubmit={e => { e.preventDefault(); const t = cekBaru.trim(); if (t) jalan(async () => { await api(`/api/circle/ws/kartu/${id}/cek`, { method: 'POST', body: { teks: t, tahap: info.kunciCek } }); setCekBaru('') }) }}>
                <input value={cekBaru} onChange={e => setCekBaru(e.target.value)} placeholder="Tambah poin checklist" maxLength={200} style={{ flex: 1 }} aria-label="Poin checklist baru" /><button className="btn kecil" disabled={sibuk}>+ Tambah</button>
              </form>
            )}
            {info.cekLain.length > 0 && <details className="ws-lain"><summary className="redup kecil">Checklist card ({info.cekLain.filter(c => c.selesai).length}/{info.cekLain.length})</summary><DaftarCek daftar={info.cekLain} bisa={kl || milik} kelola={kl} sibuk={sibuk} jalan={jalan} /></details>}
            {info.cekAktif.length > 0 && <p className="redup kecil" style={{ marginBottom: 0 }}>{info.cekAktif.length - info.kurang}/{info.cekAktif.length} tercentang.</p>}
          </div>

          <div className="panel">
            <div className="baris" style={{ gap: 6 }}><h3 className="ws-h0" style={{ margin: 0 }}>Brief</h3>{baruSaja(k.briefDiubahPada) && <span className="ws-p merah">Diubah {tglPendek(k.briefDiubahPada)}</span>}
              {kl && !edit && <button type="button" className="btn kecil" style={{ marginLeft: 'auto' }} onClick={() => setEdit({ judul: k.judul, jenis: k.jenis ?? '', akunNama: k.akunNama ?? '', illustratorId: k.illustratorId ?? '', illustratorLain: k.illustratorLain ?? [], freelanceId: k.freelanceId ?? '', jenisKerja: k.jenisKerja === 'ILUSTRASI' ? 'ILUSTRASI' : '', freelanceFee: k.freelanceFee ? Number(k.freelanceFee).toLocaleString('id-ID') : '', deadline: k.deadline ? String(k.deadline).slice(0, 10) : '', briefDetail: bersihMd(k.briefDetail ?? ''), briefSize: bersihMd(k.briefSize ?? ''), briefSource: bersihMd(k.briefSource ?? ''), briefTalent: bersihMd(k.briefTalent ?? ''), driveUrl: k.driveUrl ?? '', orderId: k.orderId ?? '', hargaPh: k.hargaPh ? k.hargaPh.toLocaleString('id-ID') : '', ...(k.pelemparNama ? {} : { pelemparNama: '' }) })}>✎ Edit brief</button>}{kl && !edit && <TombolBriefPdf k={k} jalan={jalan} sibuk={sibuk} />}</div>
            {edit ? (
              <form onSubmit={e => { e.preventDefault(); jalan(async () => { const body = { ...edit }; if (!k.pelemparNama && !String(body.pelemparNama ?? '').trim()) { delete body.pelemparNama; delete body.hargaPh } const { freelanceId: flId, freelanceFee: flFee } = body; delete body.freelanceId; delete body.freelanceFee; await api(`/api/circle/ws/kartu/${id}`, { method: 'PUT', body }); if ((flId || null) !== (k.freelanceId || null) || (flId && String(Number(String(flFee).replace(/\D/g, '')) || '') !== String(k.freelanceFee ?? ''))) await api(`/api/circle/ws/kartu/${id}/freelance`, { method: 'PUT', body: { talentId: flId || null, fee: flId ? flFee : null } }); setEdit(null) }) }} style={{ marginTop: 8 }}>
                <label>Judul<input value={edit.judul} onChange={e => setEdit({ ...edit, judul: e.target.value })} required maxLength={200} /></label>
                <div className="dua">
                  <label>Jenis pekerjaan<input value={edit.jenis} onChange={e => setEdit({ ...edit, jenis: e.target.value })} maxLength={80} /></label>
                  <label>Akun<select value={edit.akunNama} onChange={e => setEdit({ ...edit, akunNama: e.target.value })}><option value="">—</option>{[...new Set([...papan.akun, edit.akunNama].filter(Boolean))].map(a => <option key={a}>{a}</option>)}</select></label>
                  <PilihIlus tim={papan.tim} nilai={edit} ubah={v => setEdit({ ...edit, ...v })} studioId={studioId} kata={papan.musik ? 'producer' : 'illustrator'} />
                  <label>Delivery time<input type="date" value={edit.deadline} onChange={e => setEdit({ ...edit, deadline: e.target.value })} /></label>
                  <label>{k.musik ? 'Durasi / format' : 'Size artboard'}<input value={edit.briefSize} onChange={e => setEdit({ ...edit, briefSize: e.target.value })} maxLength={200} /></label>
                  {edit.pelemparNama !== undefined && <label>Studio pelempar (khusus order PH)<input value={edit.pelemparNama} onChange={e => setEdit({ ...edit, pelemparNama: e.target.value })} maxLength={120} placeholder="Kosongkan kalau bukan order PH" /></label>}
                  {(k.pelemparNama || edit.pelemparNama) && <label>Harga PH (Rp)<input inputMode="numeric" value={edit.hargaPh} onChange={e => { const n = e.target.value.replace(/\D/g, '').slice(0, 10); setEdit({ ...edit, hargaPh: n ? Number(n).toLocaleString('id-ID') : '' }) }} /></label>}
                  <label>Source files<input value={edit.briefSource} onChange={e => setEdit({ ...edit, briefSource: e.target.value })} maxLength={300} /></label>
                </div>
                <label>Detail brief<textarea rows={5} value={edit.briefDetail} onChange={e => setEdit({ ...edit, briefDetail: e.target.value })} maxLength={6000} /></label>
                <label>Talent<textarea rows={2} value={edit.briefTalent} onChange={e => setEdit({ ...edit, briefTalent: e.target.value })} maxLength={300} placeholder={'Sketch: Olla\nInking & finishing: Olla'} /></label>
                <GambarBriefEdit k={k} unggah={unggah} jalan={jalan} sibuk={sibuk} />
                <label>Link folder Drive (source files)<input value={edit.driveUrl} onChange={e => setEdit({ ...edit, driveUrl: e.target.value })} placeholder="https://drive.google.com/…" /></label>
                <label>Order Daily Sheet<select value={edit.orderId} onChange={e => setEdit({ ...edit, orderId: e.target.value })}><option value="">Tidak terhubung</option>{k.orderId && <option value={k.orderId}>Order yang terhubung sekarang</option>}{papan.orderBebas.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
                <div className="modal-aksi"><button type="button" className="btn" onClick={() => setEdit(null)}>Batal</button><button className="btn utama" disabled={sibuk}>✓ Simpan brief</button></div>
              </form>
            ) : <BriefDl k={k} papan={papan} jalan={jalan} />}
            <div className="ws-garis"><b>Notes tambahan</b><NotesTambahan k={k} kelola={kl} sibuk={sibuk} jalan={jalan} /></div>
          </div>

          <div className="panel">
            <div className="baris" style={{ gap: 6 }}><h3 className="ws-h0" style={{ margin: 0 }}>Dikerjakan oleh (per hari)</h3>{kl && !jadwal && <button type="button" className="btn kecil" style={{ marginLeft: 'auto' }} onClick={() => setJadwal([...k.jadwal.map(j => ({ tanggal: j.tanggal, userId: j.userId, target: j.target ?? '' })), { tanggal: papan.hariIni, userId: k.illustratorId ?? '', target: '' }])}>+ Tambah hari</button>}</div>
            <p className="redup kecil">Admin pilih siapa yang mengerjakan card ini tiap hari. Card otomatis muncul di Tugas orang itu pada hari tersebut.</p>
            {jadwal ? (
              <form onSubmit={e => { e.preventDefault(); jalan(async () => { await api(`/api/circle/ws/kartu/${id}/jadwal`, { method: 'PUT', body: { jadwal: jadwal.filter(j => j.tanggal && j.userId) } }); setJadwal(null) }) }}>
                {jadwal.map((j, i) => (
                  <div key={i} className="ws-jadwal">
                    <input type="date" value={j.tanggal} onChange={e => setJadwal(jadwal.map((x, y) => y === i ? { ...x, tanggal: e.target.value } : x))} aria-label="Tanggal" />
                    <select value={j.userId} onChange={e => setJadwal(jadwal.map((x, y) => y === i ? { ...x, userId: e.target.value } : x))} aria-label="Illustrator"><option value="">Pilih</option>{papan.tim.map(t => <option key={t.id} value={t.id}>{t.nama}</option>)}</select>
                    <input value={j.target ?? ''} onChange={e => setJadwal(jadwal.map((x, y) => y === i ? { ...x, target: e.target.value } : x))} placeholder="Target hari itu, mis. LA 100%" aria-label="Target" />
                    <button type="button" className="btn kecil" onClick={() => setJadwal(jadwal.filter((_, y) => y !== i))} aria-label="Hapus baris">×</button>
                  </div>
                ))}
                <div className="baris" style={{ gap: 6, marginTop: 6 }}><button type="button" className="btn kecil" onClick={() => setJadwal([...jadwal, { tanggal: papan.hariIni, userId: k.illustratorId ?? '', target: '' }])}>+ Tambah hari</button><button type="button" className="btn kecil" onClick={() => setJadwal(null)}>Batal</button><button className="btn kecil utama" disabled={sibuk}>Simpan jadwal</button></div>
              </form>
            ) : k.jadwal.length === 0 ? <p className="redup kecil" style={{ margin: 0 }}>Belum dijadwalkan per hari. Card tampil di tugas {k.illustrator ?? 'illustrator pemegangnya'}.</p>
              : <div className="ws-hari">{k.jadwal.map((j, i) => <div key={i} className={j.tanggal === papan.hariIni ? 'kini' : ''}><b>{tglLabel(j.tanggal)}</b><span>{j.nama ?? '—'}</span><span className="redup">{j.target || '—'}</span></div>)}{kl && <button type="button" className="btn kecil" onClick={() => setJadwal(k.jadwal.map(j => ({ tanggal: j.tanggal, userId: j.userId, target: j.target ?? '' })))}>✎ Ubah jadwal</button>}</div>}
          </div>

          <div className="panel">
            <h3 className="ws-h0">Riwayat revisi {k.revisiDaftar.length > 0 && <span className="ws-p merah">{k.revisiDaftar.length} revisi</span>}</h3>
            <RiwayatRevisi k={k} besar={setBesar} />
          </div>
        </div>

        <div>
          <div className="panel">
            <h3 className="ws-h0">Moodboard</h3>
            <p className="redup kecil">Disusun dari referensi klien (Form PH atau chat). Atur urutan dengan ◀ ▶, beri catatan dengan ✎, lalu ambil warna utama.</p>
            {kl && <TombolUnggah label="＋ Tambah gambar" sibuk={sibuk} onPilih={f => unggah(f, { jenis: 'MOODBOARD' })} />}
            <Moodboard k={k} kelola={kl} sibuk={sibuk} jalan={jalan} besar={setBesar} />
          </div>

          <div className="panel">
            <div className="baris" style={{ justifyContent: 'space-between' }}><h3 className="ws-h0" style={{ margin: 0 }}>📎 Attachments ({lampir.length})</h3></div>
            {(kl || milik) && <TombolUnggah sibuk={sibuk} onPilih={f => unggah(f, { jenis: kl ? 'LAMPIRAN' : 'HASIL' })} />}
            <div className="ws-lampir">
              {lampirTampil.map(l => (
                <div key={l.id} className="ws-lampir-baris">
                  {l.adaBerkas && adalahAudio(l) ? <span className="ws-thumb ws-link" aria-hidden="true">🎵</span> : l.adaBerkas ? <Gambar id={l.id} className="ws-thumb" onClick={() => setBesar(l.id)} alt={l.nama} /> : <span className="ws-thumb ws-link" aria-hidden="true">🔗</span>}
                  <div className="ws-lampir-isi"><span className="ws-lampir-nama" title={l.nama}>{l.url ? <a href={l.url} target="_blank" rel="noopener noreferrer">{l.nama}</a> : l.nama}</span><span className="redup kecil">{tglPendek(l.createdAt)} · {l.olehNama ?? ''}{l.jenis === 'HASIL' ? (k.musik ? ' · hasil' : ` · hasil ${NAMA_TAHAP[l.tahap] ?? ''}`) : l.jenis === 'REVISI' ? ' · coretan revisi' : ''}{l.cover ? ' · Cover' : ''}</span>{l.adaBerkas && adalahAudio(l) && <PutarAudio id={l.id} nama={l.nama} />}</div>
                  {kl && l.adaBerkas && !l.cover && !adalahAudio(l) && <button type="button" className="ws-ikon-btn" disabled={sibuk} title="Jadikan cover" aria-label={`Jadikan ${l.nama} cover`} onClick={() => jalan(() => api(`/api/circle/ws/lampiran/${l.id}`, { method: 'PUT', body: { cover: true } }))}>🖼</button>}
                  {(kl || (milik && l.jenis === 'HASIL')) && <button type="button" className="ws-ikon-btn" disabled={sibuk} title="Hapus" aria-label={`Hapus ${l.nama}`} onClick={() => { if (window.confirm(`Hapus ${l.nama}?`)) jalan(() => api(`/api/circle/ws/lampiran/${l.id}`, { method: 'DELETE' })) }}>×</button>}
                </div>
              ))}
            </div>
            {lampir.length > RINGKAS && <button type="button" className="btn kecil" onClick={() => setSemuaLampir(!semuaLampir)} aria-expanded={semuaLampir}>{semuaLampir ? 'Ringkas lagi ▴' : `Lihat semua attachment (${lampir.length - 4} lainnya) ▾`}</button>}
            {k.musik && (kl || milik) && <TombolAudio sibuk={sibuk} onPilih={f => unggah(f, { jenis: kl ? 'LAMPIRAN' : 'HASIL' })} />}
            <p className="redup kecil" style={{ marginBottom: 0 }}>{k.musik ? 'Audio (MP3/WAV) bisa diputar langsung di sini. ' : ''}Gambar terbaru dari {k.musik ? 'producer' : 'illustrator'} otomatis jadi cover. Admin bisa pilih cover lain.{k.lampiranDaftar.some(l => l.olehNama === 'Trello') ? ' Lampiran dari Trello dibuka di Trello (perlu login Trello).' : ''}</p>
          </div>

          <div className="panel">
            <h3 className="ws-h0">File &amp; archive</h3>
            <p style={{ margin: '0 0 4px' }}>{k.driveUrl ? <a href={k.driveUrl} target="_blank" rel="noopener noreferrer">📁 Buka folder Drive card ini</a> : <span className="redup">📁 Link folder Drive belum diisi{kl ? ' (isi lewat Edit brief)' : ''}.</span>}</p>
            <SumberFile k={k} kelola={kl} bolehUnggah={kl || milik} jalan={jalan} sibuk={sibuk} />
          </div>

          <div className="panel">
            <h3 className="ws-h0" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{kl ? 'Aksi admin' : 'Pindah card'}{kl && !k.papanFreelance && <button type="button" className="btn kecil" style={{ marginLeft: 'auto' }} onClick={() => setAtur(true)}>⚙ {k.kolomWs ? 'Atur kolom' : 'Atur tahap'}</button>}</h3>
            {kl && k.arsip && <KembalikanArsip k={k} pulih={pulih} setPulih={setPulih} sibuk={sibuk} kirim={async (body) => { if (await aksi('kembalikan', body)) kembali() }} />}
            {!k.arsip && k.kolomWs && <PindahKolom k={k} bisa={kl || milik} kelola={kl} sibuk={sibuk} aksi={aksi} awal={awalRevisi} />}
            {kl && !k.arsip && !k.kolomWs && <><div className="ws-aksi" style={{ marginTop: 0 }}>
              {k.tahap === 'TUNGGU' && <button type="button" className="btn utama" disabled={sibuk} onClick={() => aksi('approve')}>✓ Approve{k.tahapKerja === tahapAkhir() ? ' final' : `, lanjut ${NAMA_TAHAP[TAHAP_KERJA[TAHAP_KERJA.indexOf(k.tahapKerja) + 1]] ?? ''}`}</button>}
              {tahapSkr && !rev && <button type="button" className="btn" disabled={sibuk || sisaRev(tahapSkr) <= 0} onClick={() => setRev({ notes: '', cek: '', tahap: tahapSkr, files: [] })}>↺ Minta revisi{sisaRev(tahapSkr) <= 0 ? ' (batas habis)' : ''}</button>}
              {k.tahap === 'APPROVED' && <button type="button" className="btn utama" disabled={sibuk} onClick={() => aksi('done')}>✓ Mark as Done</button>}
              {k.tahap === 'TODO' && <button type="button" className="btn" disabled={sibuk} onClick={() => aksi('mulai')}>▶ Mulai (pindah ke Sketch)</button>}
            </div>
            {k.tahap !== 'TUNGGU' && TAHAP_KERJA.includes(k.tahap) && <p className="redup kecil">Tombol Approve muncul setelah illustrator mengirim hasil {NAMA_TAHAP[k.tahap]}.</p>}
            {rev && (
              <form className="ws-kotak merah" onSubmit={kirimRevisi}>
                <label>Notes revisi untuk illustrator<textarea rows={4} required value={rev.notes} onChange={e => setRev({ ...rev, notes: e.target.value })} maxLength={3000} placeholder="Contoh: Poni dibuat lebih pendek sampai alis, warna jubah lebih gelap" /></label>
                <label>Gambar contoh atau coretan (opsional)<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={e => setRev({ ...rev, files: [...e.target.files] })} /></label>
                <label>Revisi di tahap<select value={rev.tahap} onChange={e => setRev({ ...rev, tahap: e.target.value })}>{TAHAP_KERJA.slice(0, TAHAP_KERJA.indexOf(tahapSkr) + 1).reverse().map(t => <option key={t} value={t} disabled={sisaRev(t) <= 0}>{NAMA_TAHAP[t]}{t === tahapSkr ? ' (tahap sekarang)' : ''}{sisaRev(t) <= 0 ? ' · batas habis' : ''}</option>)}</select></label>
                <label>Poin yang harus dikerjakan (satu baris satu poin, opsional)<textarea rows={2} value={rev.cek} onChange={e => setRev({ ...rev, cek: e.target.value })} /></label>
                <div className="baris" style={{ gap: 6 }}><button className="btn utama" disabled={sibuk}>Kirim revisi</button><button type="button" className="btn" onClick={() => setRev(null)}>Batal</button></div>
                <p className="redup kecil" style={{ margin: 0 }}>Setelah dikirim, card pindah ke Revision, notes tampil di card dan di Tugas illustrator. Revisi ke-{papan.maksRevisi - sisaRev(rev.tahap) + 1} dari batas {papan.maksRevisi} untuk tahap ini.</p>
              </form>
            )}
            <label className="redup kecil ws-baris" style={{ marginTop: 10 }}>Pindah tahap manual <select value={k.tahap} disabled={sibuk} onChange={e => aksi('pindah', { tahap: e.target.value })}>{Object.keys(NAMA_TAHAP).map(t => <option key={t} value={t}>{NAMA_TAHAP[t]}</option>)}</select></label></>}
            <h4 className="ws-h">Riwayat</h4>
            <ul className="ws-list redup">{k.riwayat.map(r => <li key={r.id}>{tglLokal(r.createdAt)} · {r.olehNama ? `${r.olehNama} · ` : ''}{r.teks}</li>)}</ul>
            {kl && <button type="button" className="btn kecil bahaya" disabled={sibuk} onClick={() => { if (window.confirm(`Hapus card "${k.judul}"? Tidak bisa dibatalkan.${k.orderId ? ' Order di Daily Sheet tetap ada.' : ''}`)) jalan(async () => { await api(`/api/circle/ws/kartu/${id}`, { method: 'DELETE' }); kembali() }) }}>Hapus card</button>}
          </div>
        </div>
      </div>
      {besar && <LihatBesar id={besar} tutup={() => setBesar(null)} />}
      {atur && <AturPapan studioId={studioId} papan={papan} tutup={() => setAtur(false)} selesai={() => { segarkan?.(); muat() }} />}
    </div>
  )
}
// Isi saat Edit brief: gambar langsung ke brief (ikut moodboard, dengan keterangan) dan file attachment
function GambarBriefEdit({ k, unggah, jalan, sibuk }) {
  const gb = k.lampiranDaftar.filter(l => l.jenis === 'MOODBOARD' && l.diBrief && l.adaBerkas)
  const lampir = k.lampiranDaftar.filter(l => l.jenis === 'LAMPIRAN')
  const audioBrief = k.lampiranDaftar.filter(l => l.jenis === 'LAMPIRAN' && l.diBrief && l.adaBerkas && adalahAudio(l))
  const [cat, setCat] = useState({})
  return (
    <div className="ws-kotak" style={{ margin: '8px 0' }}>
      <b className="kecil">Gambar di brief</b>
      <p className="redup kecil" style={{ margin: '2px 0 6px' }}>Gambar tampil di dalam brief dan otomatis ada di moodboard. Tulis keterangan di bawah tiap gambar.</p>
      {gb.length > 0 && <div className="ws-brief-edit">{gb.map(l => (
        <div key={l.id} className="ws-brief-edit-item">
          <Gambar id={l.id} className="ws-thumb" alt={l.catatan || l.nama} />
          <textarea rows={2} value={cat[l.id] ?? l.catatan ?? ''} onChange={e => setCat({ ...cat, [l.id]: e.target.value })} onBlur={() => { const v = cat[l.id]; if (v !== undefined && v !== (l.catatan ?? '')) jalan(() => api(`/api/circle/ws/lampiran/${l.id}`, { method: 'PUT', body: { catatan: v } })) }} maxLength={300} placeholder="Keterangan gambar, mis. Referensi pose (hanya perspektif, jangan ditiru)" aria-label={`Keterangan ${l.nama}`} />
          <button type="button" className="ws-ikon-btn" disabled={sibuk} title="Keluarkan dari brief (tetap di moodboard)" aria-label={`Keluarkan ${l.nama} dari brief`} onClick={() => jalan(() => api(`/api/circle/ws/lampiran/${l.id}`, { method: 'PUT', body: { diBrief: false } }))}>×</button>
        </div>))}</div>}
      <TombolUnggah label="＋ Tambah gambar ke brief" sibuk={sibuk} onPilih={f => unggah(f, { jenis: 'MOODBOARD', diBrief: '1' })} />
      {k.musik && <>
        <b className="kecil" style={{ display: 'block', marginTop: 10 }}>Audio referensi di brief</b>
        <p className="redup kecil" style={{ margin: '2px 0 6px' }}>Audio yang ditambahkan di sini bisa langsung diputar producer dari brief. Audio lewat Attachments tidak ikut masuk ke brief.</p>
        {audioBrief.length > 0 && <div className="ws-brief-edit">{audioBrief.map(l => (
          <div key={l.id} className="ws-brief-edit-item">
            <span className="ws-thumb ws-link" aria-hidden="true">🎵</span>
            <textarea rows={1} value={cat[l.id] ?? l.catatan ?? ''} onChange={e => setCat({ ...cat, [l.id]: e.target.value })} onBlur={() => { const v = cat[l.id]; if (v !== undefined && v !== (l.catatan ?? '')) jalan(() => api(`/api/circle/ws/lampiran/${l.id}`, { method: 'PUT', body: { catatan: v } })) }} maxLength={300} placeholder={l.nama} aria-label={`Keterangan ${l.nama}`} />
            <button type="button" className="ws-ikon-btn" disabled={sibuk} title="Keluarkan dari brief (tetap di Attachments)" aria-label={`Keluarkan ${l.nama} dari brief`} onClick={() => jalan(() => api(`/api/circle/ws/lampiran/${l.id}`, { method: 'PUT', body: { diBrief: false } }))}>×</button>
          </div>))}</div>}
        <TombolAudio sibuk={sibuk} onPilih={f => unggah(f, { jenis: 'LAMPIRAN', diBrief: '1' })} />
      </>}
      <b className="kecil" style={{ display: 'block', marginTop: 10 }}>File attachment ({lampir.length})</b>
      <div className="baris" style={{ gap: 6, marginTop: 4 }}>
        <TombolUnggah label="＋ Tambah attachment" sibuk={sibuk} onPilih={f => unggah(f, { jenis: 'LAMPIRAN' })} />
      </div>
      <p className="redup kecil" style={{ margin: '4px 0 0' }}>Attachment muncul di bagian 📎 Attachments. Gambar dan teks brief tersimpan langsung, tidak perlu menunggu Simpan brief.</p>
    </div>
  )
}
// 29 Des 2026 (masukan tim): card Archive dikembalikan ke papan, ke kolom yang belum selesai
function KembalikanArsip({ k, pulih, setPulih, sibuk, kirim }) {
  const pilihan = k.kolomWs ? k.kolomWs.filter(c => c.tahap !== 'DONE').map(c => [c.nama, c.nama, c.tahap]) : KOLOM.map(([t]) => t).filter(t => t !== 'DONE').map(t => [t, NAMA_TAHAP[t], t])
  const ke = pulih.ke || pilihan.find(p => p[2] === 'REVISI')?.[0] || pilihan[0]?.[0] || ''
  const revisi = k.kolomWs && pilihan.find(p => p[0] === ke)?.[2] === 'REVISI'
  return (
    <form className="ws-kotak kuning" onSubmit={e => { e.preventDefault(); kirim(k.kolomWs ? { kolom: ke, ...(revisi ? { notes: pulih.notes } : {}) } : { tahap: ke }) }} style={{ marginTop: 0 }}>
      <b className="kecil">Card ini ada di Archive.</b>
      <label className="ws-baris kecil" style={{ marginTop: 6 }}>Kembalikan ke {k.kolomWs ? 'kolom' : 'tahap'} <select value={ke} disabled={sibuk} onChange={e => setPulih({ ...pulih, ke: e.target.value })}>{pilihan.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
      {revisi && <label className="kecil">Catatan revisi (wajib)<textarea required rows={3} value={pulih.notes} onChange={e => setPulih({ ...pulih, notes: e.target.value })} placeholder="Contoh: klien minta warna rambut diganti" /></label>}
      <div className="ws-aksi"><button type="submit" className="btn utama" disabled={sibuk || (revisi && !pulih.notes.trim())}>↩ Kembalikan ke papan</button></div>
      <p className="redup kecil" style={{ margin: 0 }}>Card muncul lagi di Workspace. Setelah selesai lagi, masuk Archive 24 jam kemudian.</p>
    </form>
  )
}

// ── Jendela card ala Trello (illustrator, dan semua card di Tugas illustrator) ─────────────────────────────────────────
export function DetailIlus({ id, papan, tutup, segarkan, studioId }) {
  const { k, galat, setGalat, sibuk, jalan, aksi, unggah } = useKartu(id, segarkan)
  const [drive, setDrive] = useState(''), [besar, setBesar] = useState(null)
  if (!k) return <Modal judul="Card" tutup={tutup} lebar><div className={galat ? 'galat' : 'redup'}>{galat || 'Memuat…'}</div></Modal>
  const info = infoCard(k), kerja = k.kelola || k.milikSaya
  const kurangGambar = (TAHAP_KERJA.includes(k.tahap) || k.tahap === 'REVISI') && info.hasilIni.length === 0
  const syarat = [info.kunciCek && info.kurang ? `centang ${info.kurang} poin lagi` : null, kurangGambar ? 'unggah minimal 1 gambar' : null].filter(Boolean)
  const asal = k.pelemparNama ? <span className="ws-p biru">PH · {k.pelemparNama}</span> : <span className="ws-p hijau">{k.akunNama ? k.akunNama : 'Order langsung'}</span>
  return (
    <Modal judul={k.judul} tutup={tutup} lebar>
      <div className="baris" style={{ gap: 6, flexWrap: 'wrap', paddingRight: 46 }}>
        {k.tahap === 'REVISI' && <span className="ws-p merah">REVISI</span>}
        {k.tahap === 'APPROVED' && <span className="ws-p hijau">FINAL DI-APPROVE</span>}
        {asal}
        <b style={{ fontSize: 16 }}>{k.judul}</b>
        <span className="redup kecil" style={{ marginLeft: 'auto' }}>Deadline {tglPendek(k.deadline)} · {k.kolomWs ? `kolom ${k.kolom}` : k.tahap === 'TODO' ? 'belum dimulai' : k.tahap === 'REVISI' ? `revisi ${NAMA_TAHAP[k.tahapKerja]}` : k.tahap === 'TUNGGU' ? `menunggu approval ${NAMA_TAHAP[k.tahapKerja]}` : `tahap ${NAMA_TAHAP[k.tahap]}`}</span>
      </div>
      {k.kolomWs ? <ChipKolom k={k} /> : <Tahapan k={k} info={info} />}
      {galat && <div className="galat" style={{ marginBottom: 8 }} role="alert">{galat} <button type="button" className="btn kecil" onClick={() => setGalat('')}>Tutup</button></div>}
      <div className="ws-dua">
        <div>
          {k.tahap === 'REVISI' && info.revAktif && (() => {
            const coret = k.lampiranDaftar.filter(l => l.jenis === 'REVISI' && l.revisiId === info.revAktif.id && l.adaBerkas)
            return (
              <div className="ws-kotak merah">
                <b>Revisi yang harus dikerjakan · ke-{info.revAktif.ke} dari {papan.maksRevisi} (tahap {NAMA_TAHAP[info.revAktif.tahap]})</b>
                <div className="redup kecil">Notes dari {info.revAktif.olehNama ?? 'admin'} · {tglPendek(info.revAktif.createdAt)}</div>
                <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><Tautkan teks={info.revAktif.notes} /></div>
                {coret.length > 0 && <div className="baris" style={{ gap: 8 }}>{coret.map(l => <Gambar key={l.id} id={l.id} className="ws-thumb" onClick={() => setBesar(l.id)} alt="Coretan dari admin" />)}<span className="redup kecil">Coretan dari admin</span></div>}
              </div>
            )
          })()}
          {k.kolomWs ? (
            <>
              <PindahKolom k={k} bisa={kerja} sibuk={sibuk} aksi={aksi} />
              {k.musik && (() => {
                const audio = k.lampiranDaftar.filter(l => l.jenis === 'HASIL' && l.adaBerkas && adalahAudio(l))
                return (
                  <>
                    <h4 className="ws-h">Hasil audio</h4>
                    {kerja && <ZonaAudio label="Unggah audio hasil (demo, revisi, atau final)" sibuk={sibuk} onPilih={f => unggah(f, { jenis: 'HASIL' })} />}
                    {audio.length ? <div className="ws-audio">{audio.map(l => <div key={l.id} className="ws-audio-baris"><div className="baris" style={{ gap: 6 }}><b className="kecil" style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>🎵 {l.nama}</b><span className="redup kecil">{tglPendek(l.createdAt)} · {l.olehNama ?? ''}</span>{kerja && <button type="button" className="ws-ikon-btn" aria-label={`Hapus ${l.nama}`} disabled={sibuk} onClick={() => { if (window.confirm(`Hapus ${l.nama}?`)) jalan(() => api(`/api/circle/ws/lampiran/${l.id}`, { method: 'DELETE' })) }}>×</button>}</div><PutarAudio id={l.id} nama={l.nama} /></div>)}</div> : <p className="redup kecil">Belum ada audio hasil.</p>}
                    {kerja && <p className="redup kecil" style={{ margin: 0 }}>Sudah selesai? Pindahkan card ke kolom berikutnya, misalnya NEED QC.</p>}
                  </>
                )
              })()}
              <TahapanMusik daftar={info.langkah} bisa={kerja} sibuk={sibuk} jalan={jalan} />
              <h4 className="ws-h">Checklist</h4>
              {info.cekAktif.length ? <DaftarCek daftar={info.cekAktif} bisa={kerja} sibuk={sibuk} jalan={jalan} /> : <p className="redup kecil">Belum ada poin checklist.</p>}
            </>
          ) : k.tahap === 'APPROVED' ? (
            <>
              <p>Semua tahap selesai. Pastikan file final sudah ada di Drive, lalu klik Mark as Done.</p>
              {kerja && <button type="button" className="btn utama" disabled={sibuk} onClick={() => aksi('done')}>✓ Mark as Done</button>}
              <p className="redup kecil">Card masuk Archive 24 jam setelah Done.</p>
            </>
          ) : k.tahap === 'TUNGGU' ? (
            <>
              <div className="ws-kotak kuning"><b>Hasil {NAMA_TAHAP[k.tahapKerja]} sudah dikirim.</b> Menunggu dicek admin. Kalau perlu revisi, notes-nya muncul di sini.</div>
              {kerja && (() => {
                // 24 Des 2026: illustrator boleh menambah atau mengganti gambar hasil selama menunggu approval
                const hasilTunggu = k.lampiranDaftar.filter(l => l.jenis === 'HASIL' && l.tahap === k.tahapKerja && !l.revisiId)
                return (
                  <>
                    <ZonaUnggah label={`Tambah atau ganti gambar hasil ${NAMA_TAHAP[k.tahapKerja] ?? ''}`} sibuk={sibuk} onPilih={f => unggah(f, { jenis: 'HASIL', tahap: k.tahapKerja })} />
                    {hasilTunggu.length > 0 && <div className="ws-pratinjau">{hasilTunggu.map(l => <figure key={l.id}><Gambar id={l.id} onClick={() => setBesar(l.id)} alt={l.nama} /><button type="button" className="ws-hapus" aria-label={`Hapus ${l.nama}`} disabled={sibuk} onClick={() => jalan(() => api(`/api/circle/ws/lampiran/${l.id}`, { method: 'DELETE' }))}>×</button></figure>)}</div>}
                    <p className="redup kecil" style={{ margin: 0 }}>Gambar baru langsung terlihat oleh admin. Hapus gambar lama dengan tombol ×.</p>
                  </>
                )
              })()}
            </>
          ) : k.tahap === 'DONE' ? <><div className="ws-kotak hijau"><b>Card selesai.</b></div></> : (
            <>
              <h4 className="ws-h">{info.kunciCek ? 'Checklist revisi' : 'Checklist'}</h4>
              {info.cekAktif.length ? <DaftarCek daftar={info.cekAktif} bisa={kerja && k.tahap !== 'TODO'} sibuk={sibuk} jalan={jalan} /> : <p className="redup kecil">Belum ada poin checklist.</p>}
              {info.cekLain.length > 0 && <details className="ws-lain"><summary className="redup kecil">Checklist card ({info.cekLain.filter(c => c.selesai).length}/{info.cekLain.length})</summary><DaftarCek daftar={info.cekLain} bisa={kerja} sibuk={sibuk} jalan={jalan} /></details>}
              {k.tahap === 'TODO' ? (
                <div className="ws-aksi">{kerja && <button type="button" className="btn utama" disabled={sibuk} onClick={() => aksi('mulai')}>▶ Mulai kerjakan</button>}<span className="redup kecil">Klik kalau sudah siap. Card pindah dari To Do ke Sketch, admin tahu kamu sudah mulai.</span></div>
              ) : kerja && (
                <>
                  <ZonaUnggah label={k.tahap === 'REVISI' ? 'Gambar hasil revisi (wajib)' : `Gambar hasil ${NAMA_TAHAP[k.tahap]} (wajib)`} sibuk={sibuk} onPilih={f => unggah(f, k.tahap === 'REVISI' ? { jenis: 'HASIL', revisiId: info.revAktif?.id, tahap: k.tahapKerja } : { jenis: 'HASIL', tahap: k.tahap })} />
                  {info.hasilIni.length > 0 && <div className="ws-pratinjau">{info.hasilIni.map(l => <figure key={l.id}><Gambar id={l.id} onClick={() => setBesar(l.id)} alt={l.nama} /><button type="button" className="ws-hapus" aria-label={`Hapus ${l.nama}`} disabled={sibuk} onClick={() => jalan(() => api(`/api/circle/ws/lampiran/${l.id}`, { method: 'DELETE' }))}>×</button></figure>)}</div>}
                  {k.tahap !== 'REVISI' && <label style={{ marginTop: 10 }}>Link source file di Drive (ZIP, PSD, CLIP · opsional)<input value={drive} onChange={e => setDrive(e.target.value)} placeholder={k.driveUrl ?? 'https://drive.google.com/…'} /></label>}
                  <div className="ws-aksi">
                    <button type="button" className="btn utama" disabled={sibuk || syarat.length > 0} onClick={() => aksi(k.tahap === 'REVISI' ? 'kirimRevisi' : 'kirim', { driveUrl: drive || undefined }).then(r => { if (r) setDrive('') })}>{k.tahap === 'REVISI' ? 'Kirim hasil revisi ke admin' : 'Kirim ke admin untuk approval'}</button>
                  </div>
                  <p className="redup kecil" style={{ margin: 0 }}>{syarat.length ? `Sebelum kirim: ${syarat.join(' dan ')}.` : 'Siap dikirim.'}</p>
                </>
              )}
            </>
          )}
        </div>
        <div>
          <div className="baris" style={{ gap: 6 }}><h4 className="ws-h" style={{ margin: 0 }}>Brief</h4>{k.kelola && <TombolBriefPdf k={k} jalan={jalan} sibuk={sibuk} />}{baruSaja(k.briefDiubahPada) && <span className="ws-p merah" style={{ marginLeft: 'auto' }}>Brief diubah {tglPendek(k.briefDiubahPada)}</span>}</div>
          <BriefDl k={k} papan={papan} jalan={jalan} />
          {k.notes.length > 0 && <><h4 className="ws-h">Catatan tambahan</h4><NotesTambahan k={k} kelola={false} sibuk={sibuk} jalan={jalan} /></>}
          <h4 className="ws-h">Moodboard dari referensi klien</h4>
          <Moodboard k={k} kecil sibuk={sibuk} jalan={jalan} besar={setBesar} />
          {k.driveUrl && <p className="redup kecil">📁 <a href={k.driveUrl} target="_blank" rel="noopener noreferrer">Folder kerja di Drive</a></p>}
          <SumberFile k={k} kelola={false} bolehUnggah={!!k.milikSaya} jalan={jalan} sibuk={sibuk} />
        </div>
      </div>
      <div className="ws-garis"><h4 className="ws-h" style={{ marginTop: 0 }}>Riwayat revisi {k.revisiDaftar.length > 0 && <span className="ws-p abu">{k.revisiDaftar.length} revisi</span>}</h4><RiwayatRevisi k={k} besar={setBesar} /></div>
      {besar && <LihatBesar id={besar} tutup={() => setBesar(null)} />}
    </Modal>
  )
}

// ── Impor Trello ─────────────────────────────────────────────────────────────────────────────
const LABEL_TAHAP = { SKETCH: 'SKETCH', LINEART: 'LINEART', 'LINE ART': 'LINEART', 'BASE COLOR': 'BASE', RENDERING: 'RENDER' }
const LABEL_STATUS = new Set(['READY TO PREVIEW', 'WIP', 'MARKET', 'PH', 'LTK', 'PRIORITY', 'REVISION', 'ASSETING', 'ASSET', ...Object.keys(LABEL_TAHAP)])
const KHUSUS = { Ph: 'PH', Pfp: 'PFP', Live2d: 'Live2D', Ych: 'YCH', Bgm: 'BGM', Og: 'OG', Ost: 'OST' }
const judulRapi = (s) => String(s).toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace(/\b(Ph|Pfp|Live2d|Ych|Bgm|Og|Ost)\b/g, m => KHUSUS[m])
const CEK_ALUR = /^(flow|checklist|progress|art progress)$/i // checklist "alur" Trello = tahap, bukan tugas
// Brief template Trello: "- **SIZE ARTBOARD:** …", "- **SOURCE FILES:** …", "- **TALENT :**" + baris "\- Sketch : …"
export function pecahBrief(desc) {
  const hasil = { size: null, source: null, talent: [], detail: [] }
  let diTalent = false
  for (const b0 of String(desc ?? '').replace(/\*\*/g, '').split('\n')) {
    const b = b0.replace(/^\s*[-\\]+\s*/, '').trim()
    const m = b.match(/^(SIZE ARTBOARD|SOURCE FILES?|DELIVERY TIME|TALENT|BRIEF)\s*:?\s*(.*)$/i)
    if (m) {
      const kunci = m[1].toUpperCase(), isi = m[2].trim()
      diTalent = kunci === 'TALENT'
      if (kunci.startsWith('SIZE')) hasil.size = isi || null
      else if (kunci.startsWith('SOURCE')) hasil.source = isi || null
      else if (kunci === 'BRIEF') { if (isi) hasil.detail.push(`Brief: ${isi}`) }
      else if (diTalent && isi) hasil.talent.push(isi)
      continue
    }
    if (diTalent && /^\s*\\?-/.test(b0)) { if (/:\s*\S/.test(b)) hasil.talent.push(b); continue } // baris talent kosong ("Sketch :") dibuang
    diTalent = false
    hasil.detail.push(b0.replace(/^\s*\\-\s*/, '- '))
  }
  return { size: hasil.size, source: hasil.source, talent: hasil.talent.join('\n') || null, detail: hasil.detail.join('\n').replace(/\n{3,}/g, '\n\n').trim() || null }
}
export function ubahTrello(json, akunStudio) {
  const lists = [...(json.lists ?? [])].sort((a, b) => a.pos - b.pos)
  const cl = new Map(); for (const c of json.checklists ?? []) { if (!cl.has(c.idCard)) cl.set(c.idCard, []); cl.get(c.idCard).push(c) }
  const info = new Map(); let orangTerakhir = null
  for (const l of lists) {
    const n = String(l.name ?? '').toUpperCase().trim()
    const orang = (n.match(/^(OLLA|NABILA|NAJWA)\b/) ?? [])[1]; if (orang) orangTerakhir = orang
    let jenis = null, arsip = false, tahap = null, catatan = null, lewat = l.closed
    if (/ARCHIVE/.test(n)) { arsip = true; tahap = 'DONE'; jenis = judulRapi(n.replace(/ARCHIVE/g, '').replace(/\(.*?\)/g, '').trim()) || null }
    else if (/COMPLETE ORDER/.test(n)) tahap = 'DONE'
    else if (/QUEUE/.test(n)) tahap = 'TODO'
    else if (/SKETCH/.test(n)) tahap = 'SKETCH'
    else if (/COLORING/.test(n)) tahap = 'BASE'
    else if (/REVISION/.test(n)) tahap = 'REVISI'
    else if (/WAITING INFO/.test(n)) { tahap = 'AUTO'; catatan = 'Trello: Waiting info' }
    else if (/\bDONE\b/.test(n)) { tahap = 'TUNGGU'; catatan = `Trello: ${judulRapi(n)}` }
    else lewat = true // Template, Guidelines, Sekat, New List, Brief kosong
    info.set(l.id, { lewat, arsip, tahap, jenis, catatan, orang: arsip || tahap === 'DONE' ? null : (orang ?? (tahap === 'AUTO' || tahap === 'TUNGGU' ? orangTerakhir : null)) })
  }
  const akunDari = (labels, nama) => { const t = [...labels, nama].join(' ').toLowerCase(); return akunStudio.find(a => t.includes(a.toLowerCase().split(' ')[0])) ?? null }
  const hasil = []
  for (const c of json.cards ?? []) {
    const li = info.get(c.idList); if (!li || li.lewat || c.closed) continue
    const labels = (c.labels ?? []).map(x => String(x.name ?? '').toUpperCase().trim()).filter(Boolean)
    const tahapLabel = labels.map(x => LABEL_TAHAP[x]).filter(Boolean).pop() ?? null
    let tahap = li.tahap, tahapKerja = null
    if (tahap === 'AUTO') tahap = tahapLabel ?? 'SKETCH'
    else if (tahap === 'BASE' && tahapLabel === 'RENDER') tahap = 'RENDER'
    else if (tahap === 'SKETCH' && tahapLabel === 'LINEART') tahap = 'LINEART'
    if (tahap === 'TUNGGU' || tahap === 'REVISI') tahapKerja = tahapLabel ?? 'SKETCH'
    const jenisLabel = labels.find(x => !LABEL_STATUS.has(x) && !akunStudio.some(a => x.toLowerCase().startsWith(a.toLowerCase().split(' ')[0])) && !['ELIO', 'MIDORI', 'BETTY', 'ANAYA'].includes(x))
    const brief = pecahBrief(c.desc)
    // Checklist "alur" (SKETCH, APPROVE, DELIVERED…) sudah diwakili tahap card → tidak diimpor. "Artist self QC" → checklist Rendering.
    const cek = (cl.get(c.id) ?? []).filter(x => !CEK_ALUR.test(String(x.name ?? '').trim())).flatMap(x => (x.checkItems ?? []).sort((a, b) => a.pos - b.pos).map(i => ({ teks: i.name, selesai: i.state === 'complete', tahap: /QC/i.test(x.name) ? 'RENDER' : null })))
    hasil.push({
      trelloId: c.id, trelloUrl: c.shortUrl ?? c.url, judul: String(c.name ?? '').slice(0, 200), jenis: li.jenis ?? (jenisLabel ? judulRapi(jenisLabel) : null),
      akunNama: akunDari(labels, c.name), tahap, tahapKerja, illustrator: li.orang, deadline: c.due ?? null, brief: brief.detail, briefMentah: c.desc || null, size: brief.size, source: brief.source, talent: brief.talent, catatan: li.catatan,
      arsip: li.arsip, selesaiPada: c.dateLastActivity ?? null, cek,
      lampiran: (c.attachments ?? []).slice(0, li.arsip ? 5 : 60).map(a => ({ nama: a.name, url: a.url })),
    })
  }
  return hasil
}

// 27 Des 2026 (Karsa): kolom & posisi card PERSIS Trello. Tiap list jadi kolom (urutan sama), list TEMPLATE jadi template
// "Card baru", list yang ditutup dilewati. Tiap kolom menunjuk tahap bawaan supaya Daily Sheet & Archive tetap jalan.
const tahapList = (n) => (/DONE|COMPLETE|ARCHIVE|SELESAI/.test(n) ? 'DONE' : /REVISI|REVISION/.test(n) ? 'REVISI'
  : /QC|APPROVAL|PREVIEW|WAITING/.test(n) ? 'TUNGGU' : /WIP|PROGRESS|SKETCH|RENDER|COLORING/.test(n) ? 'RENDER' : 'TODO')
export function ubahTrelloKolom(json, akunStudio) {
  const lists = [...(json.lists ?? [])].filter(l => !l.closed).sort((a, b) => a.pos - b.pos)
  const cl = new Map(); for (const c of json.checklists ?? []) { if (!cl.has(c.idCard)) cl.set(c.idCard, []); cl.get(c.idCard).push(c) }
  const anggota = new Map((json.members ?? []).map(m => [m.id, m.fullName || m.username]))
  const kartuDi = (l) => (json.cards ?? []).filter(c => c.idList === l.id && !c.closed).sort((a, b) => a.pos - b.pos)
  const kolomWs = [], templateWs = [], kartu = [], dipakai = new Map()
  const akunDari = (labels, nama) => { const t = [...labels, nama].join(' ').toLowerCase(); return akunStudio.find(a => t.includes(a.toLowerCase().split(' ')[0])) ?? null }
  for (const l of lists) {
    const nama = String(l.name ?? '').trim().slice(0, 40), n = nama.toUpperCase()
    if (!nama || /GUIDELINE|STARTER GUIDE/.test(n)) continue
    const jenisDari = (c) => { const lb = (c.labels ?? []).map(x => String(x.name ?? '').toUpperCase().trim()).filter(Boolean); const j = lb.find(x => !LABEL_STATUS.has(x) && !x.startsWith('LTK')); return { lb, jenis: j ? judulRapi(j) : null } }
    if (/TEMPLATE/.test(n)) { for (const c of kartuDi(l)) templateWs.push({ judul: String(c.name ?? '').trim().slice(0, 200), jenis: jenisDari(c).jenis, brief: bersihMd(c.desc) || null }); continue }
    if (kolomWs.some(k => k.nama.toUpperCase() === n)) continue
    const tahap = tahapList(n); kolomWs.push({ nama, tahap })
    kartuDi(l).forEach((c, urutan) => {
      const { lb, jenis } = jenisDari(c), brief = pecahBrief(c.desc)
      for (const m of c.idMembers ?? []) dipakai.set(m, anggota.get(m) ?? m)
      const cek = (cl.get(c.id) ?? []).filter(x => !CEK_ALUR.test(String(x.name ?? '').trim())).flatMap(x => (x.checkItems ?? []).sort((a, b) => a.pos - b.pos).map(i => ({ teks: i.name, selesai: i.state === 'complete', tahap: null })))
      kartu.push({ trelloId: c.id, trelloUrl: c.shortUrl ?? c.url, judul: String(c.name ?? '').trim().slice(0, 200), jenis, akunNama: akunDari(lb, c.name), kolom: nama, urutan, anggota: c.idMembers ?? [],
        deadline: c.due ?? null, brief: brief.detail, briefMentah: c.desc || null, size: brief.size, source: brief.source, talent: brief.talent, selesaiPada: c.dateLastActivity ?? null, cek,
        lampiran: (c.attachments ?? []).slice(0, tahap === 'DONE' ? 5 : 60).map(a => ({ nama: a.name, url: a.url })) })
    })
  }
  return { kolomWs, templateWs, kartu, anggota: [...dipakai].map(([id, nama]) => ({ id, nama })) }
}

// List GUIDELINES di Trello → Art Style Guidelines
export function ambilGuidelines(json) {
  const ids = new Set((json.lists ?? []).filter(l => !l.closed && /GUIDELINE/i.test(l.name ?? '')).map(l => l.id))
  return (json.cards ?? []).filter(c => ids.has(c.idList) && !c.closed).sort((a, b) => a.pos - b.pos)
    .map(c => ({ trelloId: c.id, judul: String(c.name ?? '').slice(0, 160), isi: bersihMd(c.desc) || null, lampiran: (c.attachments ?? []).slice(0, 20).map(a => ({ nama: a.name, url: a.url })) }))
}
function ImporTrello({ studioId, papan, tutup }) {
  const [daftar, setDaftar] = useState(null), [ikutArsip, setIkutArsip] = useState(true), [galat, setGalat] = useState(''), [jalan, setJalan] = useState(null), [guide, setGuide] = useState([])
  const [samakan, setSamakan] = useState(!!papan.kolomWs?.length), [json, setJson] = useState(null), [peta, setPeta] = useState({})
  const persis = useMemo(() => (json && samakan ? ubahTrelloKolom(json, papan.akun) : null), [json, samakan, papan.akun])
  useEffect(() => { // tebak producer dari nama anggota Trello; admin bisa mengganti
    if (!persis) return
    setPeta(p => { const b = { ...p }; for (const m of persis.anggota) if (b[m.id] === undefined) { const q = m.nama.toLowerCase().split(/\s+/)[0]; b[m.id] = papan.tim.find(t => t.nama.toLowerCase().split(/\s+/).includes(q))?.id ?? '' } return b })
  }, [persis, papan.tim])
  const baca = (e) => {
    const f = e.target.files?.[0]; if (!f) return
    setGalat(''); setDaftar(null)
    f.text().then(t => { const j = JSON.parse(t); setJson(j); setGuide(ambilGuidelines(j)); setDaftar(ubahTrello(j, papan.akun)) }).catch(() => setGalat('File bukan export JSON Trello yang sah'))
  }
  const aktif = daftar?.filter(x => !x.arsip) ?? [], arsip = daftar?.filter(x => x.arsip) ?? []
  const mulai = async () => {
    const orang = (ids) => [...new Set(ids.map(i => peta[i]).filter(Boolean))]
    const kirim = persis ? persis.kartu.map(({ anggota, ...x }) => { const o = orang(anggota); return { ...x, illustratorId: o[0] ?? null, illustratorLain: o.slice(1) } }) : [...aktif, ...(ikutArsip ? arsip : [])]
    let baru = 0, lewat = 0, diperbarui = 0
    setJalan({ selesai: 0, total: kirim.length })
    try {
      for (let i = 0; i < kirim.length; i += 25) {
        const body = { studioId, kartu: kirim.slice(i, i + 25), ...(persis ? { samakan: true, ...(i === 0 ? { kolomWs: persis.kolomWs, templateWs: persis.templateWs } : {}) } : {}) }
        const r = await api('/api/circle/ws/impor', { method: 'POST', body })
        baru += r.baru; lewat += r.lewat; diperbarui += r.diperbarui ?? 0; setJalan({ selesai: Math.min(i + 25, kirim.length), total: kirim.length })
      }
      if (guide.length) await api('/api/circle/ws/gaya/impor', { method: 'POST', body: { studioId, bagian: guide } }).catch(() => {})
      setJalan({ selesai: kirim.length, total: kirim.length, baru, lewat, diperbarui })
    } catch (er) { setGalat(er.message); setJalan(null) }
  }
  return (
    <Modal judul="Impor dari Trello" tutup={tutup}>
      <h3>Impor dari Trello</h3>
      <ol className="kecil" style={{ paddingLeft: 18 }}>
        <li>Di Trello buka board-nya, klik <b>Menu › Print, export, and share › Export as JSON</b>.</li>
        <li>Pilih file JSON itu di bawah.</li>
      </ol>
      {galat && <div className="galat">{galat}</div>}
      {!jalan && <label>File JSON Trello<input type="file" accept=".json,application/json" onChange={baca} /></label>}
      {daftar && !jalan && <label className="kecil ws-baris"><input type="checkbox" checked={samakan} onChange={e => setSamakan(e.target.checked)} /> Samakan kolom dan posisi card persis Trello</label>}
      {persis && !jalan && (
        <div className="panel" style={{ margin: '10px 0' }}>
          <div><b>{persis.kolomWs.length}</b> kolom: {persis.kolomWs.map(c => c.nama).join(', ')}</div>
          <div><b>{persis.kartu.length}</b> card masuk ke kolomnya masing-masing, urutan sama seperti di Trello. Card yang sudah ada diganti nama dan posisinya.</div>
          {persis.templateWs.length > 0 && <div><b>{persis.templateWs.length}</b> template (list TEMPLATE) jadi pilihan saat membuat card baru.</div>}
          {persis.anggota.length > 0 && <>
            <p className="kecil" style={{ margin: '8px 0 4px' }}><b>Anggota Trello</b> → dikerjakan oleh (hanya diisi untuk card yang belum punya producer)</p>
            {persis.anggota.map(m => <label key={m.id} className="kecil ws-baris">{m.nama} → <select value={peta[m.id] ?? ''} onChange={e => setPeta({ ...peta, [m.id]: e.target.value })}><option value="">— lewati —</option>{papan.tim.map(t => <option key={t.id} value={t.id}>{t.nama}</option>)}</select></label>)}
          </>}
          <p className="redup kecil" style={{ margin: '6px 0 0' }}>Card di kolom selesai masuk Archive 24 jam setelah aktivitas terakhirnya. List yang ditutup di Trello dilewati.</p>
        </div>
      )}
      {daftar && !jalan && !persis && (
        <div className="panel" style={{ margin: '10px 0' }}>
          <div><b>{aktif.length}</b> card yang masih jalan masuk ke Workspace.</div>
          {guide.length > 0 && <div><b>{guide.length}</b> card Guidelines masuk ke Art Style Guidelines.</div>}
          <label className="kecil ws-baris" style={{ marginTop: 6 }}><input type="checkbox" checked={ikutArsip} onChange={e => setIkutArsip(e.target.checked)} /> Ikutkan <b>{arsip.length}</b> card archive (masuk Archive)</label>
          <p className="redup kecil" style={{ margin: '6px 0 0' }}>Template, Guidelines, dan card yang sudah dihapus di Trello dilewati. Gambar ikut sebagai link ke Trello. Impor ulang aman: card yang sudah masuk tidak dobel, dan brief yang belum diubah dirapikan ulang.</p>
        </div>
      )}
      {jalan && <div className="panel" style={{ margin: '10px 0' }}>{jalan.baru != null ? <><b>Selesai.</b> {jalan.baru} card baru masuk{jalan.diperbarui ? `, ${jalan.diperbarui} card dirapikan` : ''}, {jalan.lewat} dilewati.</> : <>Memindahkan… {jalan.selesai}/{jalan.total} card</>}</div>}
      <div className="modal-aksi">
        <button type="button" className="btn" onClick={tutup} disabled={jalan && jalan.baru == null}>{jalan?.baru != null ? 'Tutup' : 'Batal'}</button>
        {daftar && !jalan && <button type="button" className="btn utama" onClick={mulai} disabled={persis ? !persis.kolomWs.length : !aktif.length && !(ikutArsip && arsip.length)}>Mulai pindahkan</button>}
      </div>
    </Modal>
  )
}


// TAB FREELANCE (26 Des 2026): papan bergaya Workspace khusus card yang dikerjakan freelance + link pribadi tiap freelance
function FreelanceAtas({ studioId, pilih, setPilih, jumlah }) {
  const [fl, setFl] = useState(null), [galat, setGalat] = useState(''), [ket, setKet] = useState('')
  const muat = useCallback(() => api(`/api/circle/ws/freelance?studioId=${studioId}`).then(setFl).catch(e => setGalat(e.message)), [studioId])
  useEffect(() => { muat() }, [muat])
  const link = async (f, ganti = false) => {
    if (ganti && !window.confirm(`Ganti link ${f.nama}? Link lama tidak bisa dipakai lagi.`)) return
    setGalat(''); setKet('')
    try {
      const { token } = await api(`/api/circle/ws/freelance/${f.id}/tautan`, { method: 'POST', body: { studioId, ganti } })
      const url = `${window.location.origin}/freelance/${token}`
      try { await navigator.clipboard.writeText(url); setKet(`Link ${f.nama} disalin. Kirim lewat WhatsApp.`) } catch { window.prompt(`Salin link ${f.nama}:`, url) }
      muat()
    } catch (e) { setGalat(e.message) }
  }
  return (
    <>
      <p className="sub" style={{ marginTop: 0 }}>Card order yang dikerjakan freelance. Freelance mengisi progres lewat link pribadinya (tanpa login). Hasil yang dikirim muncul di kolom Waiting for Approval.</p>
      {galat && <div className="galat" style={{ marginBottom: 8 }}>{galat}</div>}
      {ket && <p className="kecil" style={{ margin: '0 0 8px' }}>{ket}</p>}
      {!fl ? <p className="redup kecil">Memuat…</p> : !fl.length ? <p className="redup kecil">Belum ada card aktif yang dikerjakan freelance. Freelance diambil dari tim order di Daily Sheet.</p> : (
        <div className="baris" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <button type="button" className={`btn kecil${!pilih ? ' utama' : ''}`} onClick={() => setPilih('')}>Semua ({jumlah})</button>
          {fl.map(f => (
            <span key={f.id} className="ws-kotak baris" style={{ gap: 6, alignItems: 'center', padding: '6px 10px' }}>
              <button type="button" className={`btn kecil${pilih === f.id ? ' utama' : ''}`} onClick={() => setPilih(pilih === f.id ? '' : f.id)}>{f.nama} · {f.kartu}</button>
              <button type="button" className="btn kecil" onClick={() => link(f)}>{f.token ? 'Salin link' : 'Buat link'}</button>
              {f.token && <button type="button" className="btn kecil" onClick={() => link(f, true)}>Ganti link</button>}
            </span>
          ))}
        </div>
      )}
    </>
  )
}

