import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from './api'

// WORKSPACE PM & PH (22 Des 2026, konsep "Konsep PM & PH Sorai" disetujui pemilik). Papan card ala Trello untuk studio
// yang menyalakan Workspace. Admin/koordinator mengatur card; illustrator melihat papan dan mengerjakan card miliknya.
// Mode 'papan' = Workspace (semua card). Mode 'tugas' = Tugas illustrator (card milik satu orang, tab per orang untuk admin).
export const NAMA_TAHAP = { TODO: 'To Do', SKETCH: 'Sketch', LINEART: 'Line Art', BASE: 'Base Color', RENDER: 'Rendering', TUNGGU: 'Waiting for Approval', REVISI: 'Revision', APPROVED: 'Final di-approve', DONE: 'Done' }
const TAHAP_KERJA = ['SKETCH', 'LINEART', 'BASE', 'RENDER']
const KOLOM = [['TODO'], ['SKETCH'], ['LINEART'], ['BASE'], ['RENDER'], ['TUNGGU', 'tunggu'], ['REVISI', 'revisi'], ['DONE', 'done']]
const kolomDari = (t) => (t === 'APPROVED' ? 'DONE' : t)
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
export const tglPendek = (d) => { if (!d) return '—'; const x = new Date(d); return isNaN(x) ? '—' : `${String(x.getUTCDate()).padStart(2, '0')} ${BLN[x.getUTCMonth()]}` }
const tglLabel = (s) => { const [y, m, d] = String(s).split('-').map(Number); return d ? `${d} ${BLN[m - 1]}` : s }
const baruSaja = (d, jam = 72) => d && Date.now() - new Date(d).getTime() < jam * 3600000
const milikOrang = (k, uid, hari) => k.illustratorId === uid || k.jadwal.some(j => j.userId === uid && j.tanggal >= hari)

function Kartu({ k, hari, orang, bisaSeret, buka }) {
  const hariIni = k.jadwal.find(j => j.tanggal === hari && (!orang || j.userId === orang))
  const mulaiNanti = orang && k.illustratorId !== orang ? k.jadwal.filter(j => j.userId === orang && j.tanggal > hari).map(j => j.tanggal).sort()[0] : null
  const telat = k.deadline && !['DONE', 'APPROVED'].includes(k.tahap) && new Date(k.deadline).getTime() < Date.parse(hari + 'T00:00:00Z')
  return (
    <button type="button" className={'ws-kartu' + (telat ? ' telat' : '')} draggable={bisaSeret} onDragStart={e => { e.dataTransfer.setData('text/kartu', k.id); e.dataTransfer.effectAllowed = 'move' }} onClick={() => buka(k.id)}>
      {(k.akunNama || k.pelemparNama) && <span className="ws-label">{k.pelemparNama ? `PH · ${k.pelemparNama}` : k.akunNama}</span>}
      <b>{k.judul}</b>
      <span className="redup kecil">{k.illustrator ?? 'Belum ada illustrator'} · deadline {tglPendek(k.deadline)}{k.lampiran ? ` · 📎 ${k.lampiran}` : ''}</span>
      <span className="ws-pil">
        {k.perluDicek && <span className="ws-p kuning">Perlu dicek</span>}
        {k.revisiAktif && <span className="ws-p merah">Revisi {NAMA_TAHAP[k.revisiAktif.tahap]} ke-{k.revisiAktif.ke}</span>}
        {k.tahap === 'TUNGGU' && <span className="ws-p kuning">Cek {NAMA_TAHAP[k.tahapKerja] ?? ''}</span>}
        {k.tahap === 'APPROVED' && <span className="ws-p hijau">Tinggal Mark as Done</span>}
        {baruSaja(k.briefDiubahPada) && <span className="ws-p merah">Brief diubah</span>}
        {k.revisiSelesai > 0 && <span className="ws-p hijau">{k.revisiSelesai} revisi selesai</span>}
        {hariIni && <span className="ws-p hijau panjang">Hari ini{hariIni.nama && !orang ? ` (${hariIni.nama})` : ''}: {hariIni.target || 'dikerjakan'}</span>}
        {mulaiNanti && <span className="ws-p kuning">Mulai {tglLabel(mulaiNanti)}</span>}
        {k.catatanImpor && <span className="ws-p abu panjang">{k.catatanImpor}</span>}
      </span>
      {k.cek[1] > 0 && <><span className="ws-bar"><i style={{ width: `${(k.cek[0] / k.cek[1]) * 100}%` }} /></span><span className="redup kecil">Checklist {k.cek[0]}/{k.cek[1]}</span></>}
    </button>
  )
}

export default function Workspace({ studioId, mode = 'papan' }) {
  const [d, setD] = useState(null), [galat, setGalat] = useState(''), [buka, setBuka] = useState(null), [baru, setBaru] = useState(false), [impor, setImpor] = useState(false)
  const [filter, setFilter] = useState(''), [orang, setOrang] = useState(null), [atas, setAtas] = useState(null)
  const muat = useCallback(() => api(`/api/circle/ws?studioId=${studioId}`).then(x => { setD(x); setGalat('') }).catch(e => setGalat(e.message)), [studioId])
  useEffect(() => { muat() }, [muat])
  const tabOrang = useMemo(() => {
    if (!d) return []
    if (!d.kelola) return [{ id: d.saya, nama: 'Tugas saya' }]
    const ada = new Set(d.kartu.flatMap(k => [k.illustratorId, ...k.jadwal.filter(j => j.tanggal >= d.hariIni).map(j => j.userId)]).filter(Boolean))
    return d.tim.filter(t => ada.has(t.id)).map(t => ({ id: t.id, nama: `Tugas ${t.nama.split(' ')[0]}` }))
  }, [d])
  if (!d) return <div className={galat ? 'galat' : 'redup'}>{galat || 'Memuat…'}</div>
  const orangAktif = mode === 'tugas' ? (orang && tabOrang.some(t => t.id === orang) ? orang : tabOrang[0]?.id) : null
  let kartu = d.kartu
  if (mode === 'tugas') kartu = orangAktif ? kartu.filter(k => milikOrang(k, orangAktif, d.hariIni)) : []
  else if (filter) kartu = kartu.filter(k => filter === '-' ? !k.illustratorId : milikOrang(k, filter, d.hariIni))
  const bisaSeret = d.kelola && mode === 'papan'
  const jatuh = async (e, tahap) => {
    e.preventDefault(); setAtas(null)
    const id = e.dataTransfer.getData('text/kartu'); const k = d.kartu.find(x => x.id === id)
    if (!k || kolomDari(k.tahap) === tahap) return
    try { await api(`/api/circle/ws/kartu/${id}/aksi`, { method: 'POST', body: { aksi: 'pindah', tahap } }); await muat() } catch (er) { setGalat(er.message) }
  }
  const kolomTampil = mode === 'tugas' ? KOLOM.filter(([t]) => kartu.some(k => kolomDari(k.tahap) === t)) : KOLOM
  const jml = { aktif: kartu.filter(k => !['DONE', 'APPROVED'].includes(k.tahap)).length, revisi: kartu.filter(k => k.tahap === 'REVISI').length, tunggu: kartu.filter(k => k.tahap === 'TUNGGU').length }
  const terdekat = kartu.filter(k => k.deadline && !['DONE', 'APPROVED'].includes(k.tahap)).map(k => k.deadline).sort()[0]
  return (
    <div className="ws">
      {galat && <div className="galat" style={{ marginBottom: 10 }}>{galat}</div>}
      {mode === 'papan' ? (
        <div className="baris" style={{ marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
          {d.kelola && <button type="button" className="btn utama" onClick={() => setBaru(true)}>+ Card baru</button>}
          {d.kelola && <button type="button" className="btn" onClick={() => setImpor(true)}>Impor dari Trello</button>}
          {!d.kelola && <span className="chip">Lihat saja · klik card untuk membuka brief</span>}
          <label className="redup kecil ws-baris" style={{ marginLeft: 'auto' }}>Illustrator{' '}
            <select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Saring illustrator"><option value="">Semua</option>{d.tim.map(t => <option key={t.id} value={t.id}>{t.nama}</option>)}<option value="-">Belum ditentukan</option></select>
          </label>
        </div>
      ) : (
        <>
          {tabOrang.length > 1 && <div className="ws-tab" role="tablist" aria-label="Pilih illustrator">{tabOrang.map(t => <button key={t.id} type="button" role="tab" aria-selected={t.id === orangAktif} className={t.id === orangAktif ? 'on' : ''} onClick={() => setOrang(t.id)}>{t.nama}</button>)}</div>}
          <div className="ws-angka">
            <div><span className="redup">Card aktif</span><b>{jml.aktif}</b></div>
            <div><span className="redup">Perlu revisi</span><b style={jml.revisi ? { color: 'var(--red)' } : undefined}>{jml.revisi}</b></div>
            <div><span className="redup">Menunggu approval</span><b>{jml.tunggu}</b></div>
            <div><span className="redup">Deadline terdekat</span><b>{tglPendek(terdekat)}</b></div>
          </div>
          {!tabOrang.length && <div className="panel redup">Belum ada card yang dijadwalkan untuk illustrator.</div>}
        </>
      )}
      <div className="ws-papan">
        {kolomTampil.map(([t, c]) => {
          const isi = kartu.filter(k => kolomDari(k.tahap) === t)
          return (
            <section key={t} className={'ws-kolom ' + (c ?? '') + (atas === t ? ' sasaran' : '')} aria-label={NAMA_TAHAP[t]}
              onDragOver={bisaSeret ? e => { e.preventDefault(); setAtas(t) } : undefined} onDragLeave={bisaSeret ? () => setAtas(null) : undefined} onDrop={bisaSeret ? e => jatuh(e, t) : undefined}>
              <h4><span>{NAMA_TAHAP[t]}</span><span>{isi.length}</span></h4>
              {isi.map(k => <Kartu key={k.id} k={k} hari={d.hariIni} orang={orangAktif} bisaSeret={bisaSeret} buka={setBuka} />)}
            </section>
          )
        })}
      </div>
      {buka && <DetailKartu id={buka} papan={d} tutup={() => setBuka(null)} segarkan={muat} />}
      {baru && <CardBaru studioId={studioId} papan={d} tutup={() => setBaru(false)} selesai={() => { setBaru(false); muat() }} />}
      {impor && <ImporTrello studioId={studioId} papan={d} tutup={() => { setImpor(false); muat() }} />}
    </div>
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

function CardBaru({ studioId, papan, tutup, selesai }) {
  const [f, setF] = useState({ judul: '', jenis: '', akunNama: papan.akun[0] ?? '', illustratorId: '', deadline: '', tahap: 'TODO', briefDetail: '', cek: '' }), [galat, setGalat] = useState(''), [kirim, setKirim] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const simpan = async (e) => {
    e.preventDefault(); setKirim(true); setGalat('')
    try { await api('/api/circle/ws/kartu', { method: 'POST', body: { ...f, studioId, cek: f.cek.split('\n') } }); selesai() } catch (er) { setGalat(er.message); setKirim(false) }
  }
  return (
    <Modal judul="Card baru" tutup={tutup}>
      <form onSubmit={simpan}>
        <h3>Card baru</h3>
        <p className="redup kecil" style={{ marginTop: -6 }}>Untuk pekerjaan yang tidak lewat Daily Sheet. Order dari Daily Sheet otomatis jadi card.</p>
        {galat && <div className="galat">{galat}</div>}
        <label>Judul card (nama klien - pekerjaan)<input value={f.judul} onChange={set('judul')} required maxLength={200} placeholder="Contoh: Croissanting - Trailer Scene 2" /></label>
        <div className="dua">
          <label>Jenis pekerjaan<input value={f.jenis} onChange={set('jenis')} maxLength={80} placeholder="Contoh: Anime Illustration" /></label>
          <label>Akun<select value={f.akunNama} onChange={set('akunNama')}><option value="">—</option>{papan.akun.map(a => <option key={a}>{a}</option>)}</select></label>
          <label>Illustrator<select value={f.illustratorId} onChange={set('illustratorId')}><option value="">Belum ditentukan</option>{papan.tim.map(t => <option key={t.id} value={t.id}>{t.nama}</option>)}</select></label>
          <label>Deadline<input type="date" value={f.deadline} onChange={set('deadline')} /></label>
          <label>Mulai di tahap<select value={f.tahap} onChange={set('tahap')}>{['TODO', ...TAHAP_KERJA].map(t => <option key={t} value={t}>{NAMA_TAHAP[t]}</option>)}</select></label>
        </div>
        <label>Detail brief<textarea rows={3} value={f.briefDetail} onChange={set('briefDetail')} maxLength={6000} /></label>
        <label>Checklist tahap pertama (satu baris satu poin)<textarea rows={3} value={f.cek} onChange={set('cek')} placeholder={'Sketch pose utama\nSketch ekspresi'} /></label>
        <div className="modal-aksi"><button type="button" className="btn" onClick={tutup}>Batal</button><button className="btn utama" disabled={kirim}>{kirim ? 'Menyimpan…' : 'Simpan card'}</button></div>
      </form>
    </Modal>
  )
}

export function DetailKartu({ id, papan, tutup, segarkan }) {
  const [k, setK] = useState(null), [galat, setGalat] = useState(''), [sibuk, setSibuk] = useState(false)
  const [edit, setEdit] = useState(null), [notes, setNotes] = useState(''), [kabari, setKabari] = useState(true), [rev, setRev] = useState(null), [cekBaru, setCekBaru] = useState(''), [jadwal, setJadwal] = useState(null)
  const muat = useCallback(() => api(`/api/circle/ws/kartu/${id}`).then(x => { setK(x); setGalat('') }).catch(e => setGalat(e.message)), [id])
  useEffect(() => { muat() }, [muat])
  const jalan = async (fn) => { setSibuk(true); setGalat(''); try { await fn(); await muat(); segarkan() } catch (er) { setGalat(er.message) } finally { setSibuk(false) } }
  const aksi = (aksi, ekstra = {}) => jalan(() => api(`/api/circle/ws/kartu/${id}/aksi`, { method: 'POST', body: { aksi, ...ekstra } }))
  if (!k) return <Modal judul="Detail card" tutup={tutup} lebar><div className={galat ? 'galat' : 'redup'}>{galat || 'Memuat…'}</div></Modal>
  const kelola = k.kelola, kerja = kelola || k.milikSaya
  const revAktif = k.revisiDaftar.find(r => r.status !== 'SELESAI')
  const kunciCek = k.tahap === 'REVISI' && revAktif ? 'REV:' + revAktif.id : (TAHAP_KERJA.includes(k.tahap) ? k.tahap : null)
  const cekAktif = kunciCek ? k.cekDaftar.filter(c => c.tahap === kunciCek) : []
  const cekLain = k.cekDaftar.filter(c => c.tahap !== kunciCek && !String(c.tahap ?? '').startsWith('REV:'))
  const kurang = cekAktif.filter(c => !c.selesai).length
  const sisaRev = (t) => papan.maksRevisi - k.revisiDaftar.filter(r => r.tahap === t).length
  const tahapRev = k.tahap === 'TUNGGU' ? k.tahapKerja : TAHAP_KERJA.includes(k.tahap) ? k.tahap : k.tahap === 'APPROVED' ? 'RENDER' : null
  const urutTahap = ['TODO', ...TAHAP_KERJA, 'DONE'], posisi = urutTahap.indexOf(k.tahap === 'TUNGGU' || k.tahap === 'REVISI' ? k.tahapKerja : k.tahap === 'APPROVED' ? 'DONE' : k.tahap)
  const centang = (c, v) => jalan(() => api(`/api/circle/ws/cek/${c.id}`, { method: 'PUT', body: { selesai: v } }))
  const daftarCek = (daftar, bisa) => daftar.map(c => (
    <label key={c.id} className="ws-cek"><input type="checkbox" checked={c.selesai} disabled={!bisa || sibuk} onChange={e => centang(c, e.target.checked)} /> <span>{c.teks}</span>
      {kelola && <button type="button" className="btn kecil" style={{ marginLeft: 'auto' }} onClick={e => { e.preventDefault(); if (window.confirm('Hapus poin checklist ini?')) jalan(() => api(`/api/circle/ws/cek/${c.id}`, { method: 'DELETE' })) }} aria-label={`Hapus ${c.teks}`}>×</button>}
    </label>
  ))
  const simpanBrief = () => jalan(async () => { await api(`/api/circle/ws/kartu/${id}`, { method: 'PUT', body: edit }); setEdit(null) })
  return (
    <Modal judul={k.judul} tutup={tutup} lebar>
      <div className="baris" style={{ gap: 6, flexWrap: 'wrap', paddingRight: 44 }}>
        {k.tahap === 'REVISI' && <span className="ws-p merah">REVISI</span>}
        {k.perluDicek && <span className="ws-p kuning">Perlu dicek</span>}
        {(k.pelemparNama || k.akunNama) && <span className="ws-label">{k.pelemparNama ? `PH · ${k.pelemparNama}` : k.akunNama}</span>}
        <h3 style={{ margin: 0 }}>{k.judul}</h3>
        <span className="redup kecil" style={{ marginLeft: 'auto' }}>Deadline {tglPendek(k.deadline)} · {NAMA_TAHAP[k.tahap]}{k.tahapKerja ? ` (${NAMA_TAHAP[k.tahapKerja]})` : ''}</span>
      </div>
      <div className="ws-tahap" aria-label="Tahap">{urutTahap.map((t, i) => <span key={t} className={i < posisi ? 'ok' : i === posisi ? 'kini' : ''}>{NAMA_TAHAP[t]}</span>)}</div>
      {galat && <div className="galat" style={{ marginBottom: 8 }}>{galat}</div>}
      {k.perluDicek && kelola && <div className="ws-kotak kuning">Order ini masuk dari form dan belum dicek. <button type="button" className="btn kecil utama" disabled={sibuk} onClick={() => jalan(() => api(`/api/circle/ws/kartu/${id}`, { method: 'PUT', body: { perluDicek: false } }))}>Sudah dicek</button></div>}

      <div className="ws-dua">
        <div>
          {k.tahap === 'REVISI' && revAktif && (
            <div className="ws-kotak merah">
              <b>Revisi yang harus dikerjakan · ke-{revAktif.ke} dari {papan.maksRevisi} ({NAMA_TAHAP[revAktif.tahap]})</b>
              <div className="redup kecil">Notes {revAktif.olehNama ?? 'admin'} · {tglPendek(revAktif.createdAt)}</div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{revAktif.notes}</div>
            </div>
          )}
          <h4 className="ws-h">{k.tahap === 'REVISI' ? 'Checklist revisi' : kunciCek ? `Checklist ${NAMA_TAHAP[kunciCek]}` : 'Checklist'}</h4>
          {kunciCek ? (cekAktif.length ? daftarCek(cekAktif, kerja) : <p className="redup kecil">Belum ada poin untuk tahap ini.</p>) : null}
          {kelola && TAHAP_KERJA.includes(k.tahap) && (
            <form className="baris" style={{ gap: 6, marginTop: 6 }} onSubmit={e => { e.preventDefault(); const t = cekBaru.trim(); if (t) jalan(async () => { await api(`/api/circle/ws/kartu/${id}/cek`, { method: 'POST', body: { teks: t, tahap: k.tahap } }); setCekBaru('') }) }}>
              <input value={cekBaru} onChange={e => setCekBaru(e.target.value)} placeholder={`Tambah poin ${NAMA_TAHAP[k.tahap]}`} maxLength={200} style={{ flex: 1 }} aria-label="Poin checklist baru" /><button className="btn kecil" disabled={sibuk}>+ Tambah</button>
            </form>
          )}
          {cekLain.length > 0 && <details className="ws-lain"><summary className="redup kecil">Checklist lain ({cekLain.filter(c => c.selesai).length}/{cekLain.length})</summary>{daftarCek(cekLain, kerja)}</details>}

          <div className="ws-aksi">
            {k.tahap === 'TODO' && kerja && <button type="button" className="btn utama" disabled={sibuk} onClick={() => aksi('mulai')}>▶ Mulai kerjakan</button>}
            {TAHAP_KERJA.includes(k.tahap) && kerja && <button type="button" className="btn utama" disabled={sibuk || kurang > 0} onClick={() => aksi('kirim')}>Kirim ke admin untuk approval</button>}
            {k.tahap === 'REVISI' && kerja && <button type="button" className="btn utama" disabled={sibuk || kurang > 0} onClick={() => aksi('kirimRevisi')}>Kirim hasil revisi ke admin</button>}
            {k.tahap === 'TUNGGU' && kelola && <button type="button" className="btn utama" disabled={sibuk} onClick={() => aksi('approve')}>✓ Approve{k.tahapKerja === 'RENDER' ? ' final' : `, lanjut ${NAMA_TAHAP[TAHAP_KERJA[TAHAP_KERJA.indexOf(k.tahapKerja) + 1]] ?? ''}`}</button>}
            {kelola && tahapRev && !rev && <button type="button" className="btn" disabled={sibuk || sisaRev(tahapRev) <= 0} onClick={() => setRev({ notes: '', cek: '' })} title={sisaRev(tahapRev) <= 0 ? 'Batas revisi tahap ini habis' : undefined}>↺ Minta revisi{sisaRev(tahapRev) <= 0 ? ' (batas habis)' : ''}</button>}
            {k.tahap === 'APPROVED' && kerja && <button type="button" className="btn utama" disabled={sibuk} onClick={() => aksi('done')}>✓ Mark as Done</button>}
            {(TAHAP_KERJA.includes(k.tahap) || k.tahap === 'REVISI') && kerja && kurang > 0 && <span className="redup kecil">Centang {kurang} poin lagi sebelum kirim.</span>}
            {k.tahap === 'APPROVED' && <span className="redup kecil">Pastikan file final sudah di Drive. Card masuk Archive 24 jam setelah Done.</span>}
          </div>
          {rev && (
            <form className="ws-kotak merah" onSubmit={e => { e.preventDefault(); aksi('revisi', { notes: rev.notes, cek: rev.cek.split('\n') }).then(() => setRev(null)) }}>
              <b>Minta revisi {NAMA_TAHAP[tahapRev]} · sisa {sisaRev(tahapRev)} dari {papan.maksRevisi}</b>
              <label>Notes revisi untuk illustrator<textarea rows={3} required value={rev.notes} onChange={e => setRev({ ...rev, notes: e.target.value })} maxLength={3000} /></label>
              <label>Poin yang harus dikerjakan (satu baris satu poin, opsional)<textarea rows={2} value={rev.cek} onChange={e => setRev({ ...rev, cek: e.target.value })} /></label>
              <div className="baris" style={{ gap: 6 }}><button type="button" className="btn" onClick={() => setRev(null)}>Batal</button><button className="btn utama" disabled={sibuk}>Kirim revisi</button></div>
            </form>
          )}
          {kelola && (
            <label className="redup kecil ws-baris" style={{ marginTop: 10 }}>Pindah tahap manual{' '}
              <select value={k.tahap} disabled={sibuk} onChange={e => aksi('pindah', { tahap: e.target.value })}>{Object.keys(NAMA_TAHAP).map(t => <option key={t} value={t}>{NAMA_TAHAP[t]}</option>)}</select>
            </label>
          )}

          <h4 className="ws-h">Riwayat revisi {k.revisiDaftar.length > 0 && <span className="ws-p abu">{k.revisiDaftar.length}</span>}</h4>
          {k.revisiDaftar.length === 0 ? <p className="redup kecil">Belum ada revisi.</p> : k.revisiDaftar.map(r => (
            <div key={r.id} className="ws-rev"><div className="baris" style={{ gap: 6 }}><b>Revisi ke-{r.ke} · {NAMA_TAHAP[r.tahap]}</b><span className={'ws-p ' + (r.status === 'SELESAI' ? 'hijau' : r.status === 'DIKIRIM' ? 'kuning' : 'merah')} style={{ marginLeft: 'auto' }}>{r.status === 'SELESAI' ? `Selesai · ${tglPendek(r.selesaiPada)}` : r.status === 'DIKIRIM' ? 'Dikirim, menunggu cek' : 'Harus dikerjakan'}</span></div>
              <div className="redup kecil">Notes {r.olehNama ?? 'admin'} · {tglPendek(r.createdAt)}</div><div style={{ whiteSpace: 'pre-wrap' }}>{r.notes}</div></div>
          ))}
        </div>

        <div>
          <div className="baris" style={{ gap: 6 }}><h4 className="ws-h" style={{ margin: 0 }}>Brief</h4>{baruSaja(k.briefDiubahPada) && <span className="ws-p merah">Brief diubah {tglPendek(k.briefDiubahPada)}</span>}
            {kelola && !edit && <button type="button" className="btn kecil" style={{ marginLeft: 'auto' }} onClick={() => setEdit({ judul: k.judul, jenis: k.jenis ?? '', akunNama: k.akunNama ?? '', illustratorId: k.illustratorId ?? '', deadline: k.deadline ? String(k.deadline).slice(0, 10) : '', briefDetail: k.briefDetail ?? '', briefSize: k.briefSize ?? '', briefSource: k.briefSource ?? '', driveUrl: k.driveUrl ?? '', orderId: k.orderId ?? '' })}>✎ Edit brief</button>}</div>
          {edit ? (
            <form onSubmit={e => { e.preventDefault(); simpanBrief() }}>
              <label>Judul<input value={edit.judul} onChange={e => setEdit({ ...edit, judul: e.target.value })} required maxLength={200} /></label>
              <div className="dua">
                <label>Jenis pekerjaan<input value={edit.jenis} onChange={e => setEdit({ ...edit, jenis: e.target.value })} maxLength={80} /></label>
                <label>Akun<select value={edit.akunNama} onChange={e => setEdit({ ...edit, akunNama: e.target.value })}><option value="">—</option>{[...new Set([...papan.akun, edit.akunNama].filter(Boolean))].map(a => <option key={a}>{a}</option>)}</select></label>
                <label>Illustrator<select value={edit.illustratorId} onChange={e => setEdit({ ...edit, illustratorId: e.target.value })}><option value="">Belum ditentukan</option>{papan.tim.map(t => <option key={t.id} value={t.id}>{t.nama}</option>)}</select></label>
                <label>Delivery time<input type="date" value={edit.deadline} onChange={e => setEdit({ ...edit, deadline: e.target.value })} /></label>
                <label>Size artboard<input value={edit.briefSize} onChange={e => setEdit({ ...edit, briefSize: e.target.value })} maxLength={200} /></label>
                <label>Source files<input value={edit.briefSource} onChange={e => setEdit({ ...edit, briefSource: e.target.value })} maxLength={300} /></label>
              </div>
              <label>Detail brief<textarea rows={5} value={edit.briefDetail} onChange={e => setEdit({ ...edit, briefDetail: e.target.value })} maxLength={6000} /></label>
              <label>Link folder Drive (source files)<input value={edit.driveUrl} onChange={e => setEdit({ ...edit, driveUrl: e.target.value })} placeholder="https://drive.google.com/…" /></label>
              <label>Order Daily Sheet<select value={edit.orderId} onChange={e => setEdit({ ...edit, orderId: e.target.value })}><option value="">Tidak terhubung</option>{k.orderId && <option value={k.orderId}>Order yang terhubung sekarang</option>}{papan.orderBebas.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
              <div className="modal-aksi"><button type="button" className="btn" onClick={() => setEdit(null)}>Batal</button><button className="btn utama" disabled={sibuk}>✓ Simpan brief</button></div>
            </form>
          ) : (
            <dl className="ws-dl">
              <dt>Jenis pekerjaan</dt><dd>{k.jenis ?? '—'}</dd>
              <dt>Detail brief</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{k.briefDetail ?? '—'}</dd>
              <dt>Size artboard</dt><dd>{k.briefSize ?? '—'}</dd>
              <dt>Source files</dt><dd>{k.briefSource ?? '—'}</dd>
              <dt>Delivery time</dt><dd>{tglPendek(k.deadline)}</dd>
              <dt>Illustrator</dt><dd>{k.illustrator ?? 'Belum ditentukan'}</dd>
              <dt>Link source files (Drive)</dt><dd>{k.driveUrl ? <a href={k.driveUrl} target="_blank" rel="noopener noreferrer">📁 Buka folder Drive</a> : '—'}</dd>
              {kelola && <><dt>Daily Sheet</dt><dd>{k.orderId ? 'Terhubung. Progres order ikut tahap card.' : 'Belum terhubung'}</dd></>}
              {k.trelloUrl && <><dt>Dari Trello</dt><dd><a href={k.trelloUrl} target="_blank" rel="noopener noreferrer">Buka card lama di Trello</a></dd></>}
            </dl>
          )}

          <h4 className="ws-h">Notes tambahan</h4>
          {k.notes.length === 0 ? <p className="redup kecil">Belum ada notes.</p> : <ul className="ws-list">{k.notes.map(n => <li key={n.id}><b>{tglPendek(n.createdAt)} · {n.olehNama ?? 'admin'}:</b> <span style={{ whiteSpace: 'pre-wrap' }}>{n.teks}</span></li>)}</ul>}
          {kelola && (
            <form onSubmit={e => { e.preventDefault(); const t = notes.trim(); if (t) jalan(async () => { await api(`/api/circle/ws/kartu/${id}/notes`, { method: 'POST', body: { teks: t, kabari } }); setNotes('') }) }}>
              <label>Tulis notes baru<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} maxLength={3000} placeholder="Contoh: Klien minta warna mata lebih terang" /></label>
              <label className="kecil ws-baris"><input type="checkbox" checked={kabari} onChange={e => setKabari(e.target.checked)} /> Kabari illustrator (tanda Brief diubah di card)</label>
              <button className="btn kecil utama" disabled={sibuk}>+ Tambah notes</button>
            </form>
          )}

          <h4 className="ws-h">Dikerjakan oleh (per hari)</h4>
          {jadwal ? (
            <form onSubmit={e => { e.preventDefault(); jalan(async () => { await api(`/api/circle/ws/kartu/${id}/jadwal`, { method: 'PUT', body: { jadwal: jadwal.filter(j => j.tanggal && j.userId) } }); setJadwal(null) }) }}>
              {jadwal.map((j, i) => (
                <div key={i} className="ws-jadwal">
                  <input type="date" value={j.tanggal} onChange={e => setJadwal(jadwal.map((x, y) => y === i ? { ...x, tanggal: e.target.value } : x))} aria-label="Tanggal" />
                  <select value={j.userId} onChange={e => setJadwal(jadwal.map((x, y) => y === i ? { ...x, userId: e.target.value } : x))} aria-label="Illustrator"><option value="">Pilih</option>{papan.tim.map(t => <option key={t.id} value={t.id}>{t.nama}</option>)}</select>
                  <input value={j.target ?? ''} onChange={e => setJadwal(jadwal.map((x, y) => y === i ? { ...x, target: e.target.value } : x))} placeholder="Target, mis. LA 100%" aria-label="Target" />
                  <button type="button" className="btn kecil" onClick={() => setJadwal(jadwal.filter((_, y) => y !== i))} aria-label="Hapus baris">×</button>
                </div>
              ))}
              <div className="baris" style={{ gap: 6, marginTop: 6 }}><button type="button" className="btn kecil" onClick={() => setJadwal([...jadwal, { tanggal: papan.hariIni, userId: k.illustratorId ?? '', target: '' }])}>+ Tambah hari</button><button type="button" className="btn kecil" onClick={() => setJadwal(null)}>Batal</button><button className="btn kecil utama" disabled={sibuk}>Simpan jadwal</button></div>
            </form>
          ) : (
            <>
              {k.jadwal.length === 0 ? <p className="redup kecil">Belum dijadwalkan per hari. Card tampil di tugas illustrator pemegangnya.</p> : <ul className="ws-list">{k.jadwal.map((j, i) => <li key={i} className={j.tanggal === papan.hariIni ? 'kini' : ''}><b>{tglLabel(j.tanggal)}</b> · {j.nama ?? '—'}{j.target ? ` · ${j.target}` : ''}</li>)}</ul>}
              {kelola && <button type="button" className="btn kecil" onClick={() => setJadwal(k.jadwal.map(j => ({ tanggal: j.tanggal, userId: j.userId, target: j.target ?? '' })))}>✎ Atur jadwal</button>}
            </>
          )}

          {k.lampiranDaftar.length > 0 && (
            <>
              <h4 className="ws-h">Lampiran ({k.lampiranDaftar.length})</h4>
              <ul className="ws-list">{k.lampiranDaftar.slice(0, 30).map(l => <li key={l.id}>{l.url ? <a href={l.url} target="_blank" rel="noopener noreferrer">{l.nama}</a> : l.nama} <span className="redup kecil">· {l.olehNama ?? ''}</span></li>)}</ul>
              {k.lampiranDaftar.some(l => l.olehNama === 'Trello') && <p className="redup kecil">Lampiran dari Trello dibuka di Trello (perlu login Trello).</p>}
            </>
          )}

          <details className="ws-lain"><summary className="redup kecil">Riwayat card</summary><ul className="ws-list">{k.riwayat.map(r => <li key={r.id}><span className="redup kecil">{new Date(r.createdAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span> · {r.olehNama ? `${r.olehNama}: ` : ''}{r.teks}</li>)}</ul></details>
          {kelola && !k.orderId && <button type="button" className="btn kecil bahaya" style={{ marginTop: 10 }} disabled={sibuk} onClick={() => { if (window.confirm(`Hapus card "${k.judul}"? Tidak bisa dibatalkan.`)) jalan(async () => { await api(`/api/circle/ws/kartu/${id}`, { method: 'DELETE' }); tutup() }) }}>Hapus card</button>}
        </div>
      </div>
    </Modal>
  )
}

// ── Impor Trello ─────────────────────────────────────────────────────────────────────────────
const LABEL_TAHAP = { SKETCH: 'SKETCH', LINEART: 'LINEART', 'LINE ART': 'LINEART', 'BASE COLOR': 'BASE', RENDERING: 'RENDER' }
const LABEL_STATUS = new Set(['READY TO PREVIEW', 'WIP', 'MARKET', 'PH', 'PRIORITY', 'REVISION', 'ASSETING', ...Object.keys(LABEL_TAHAP)])
const KHUSUS = { Ph: 'PH', Pfp: 'PFP', Live2d: 'Live2D', Ych: 'YCH' }
const judulRapi = (s) => String(s).toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace(/\b(Ph|Pfp|Live2d|Ych)\b/g, m => KHUSUS[m])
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
  const akunDari = (labels, nama) => {
    const teksCari = [...labels, nama].join(' ').toLowerCase()
    return akunStudio.find(a => teksCari.includes(a.toLowerCase().split(' ')[0])) ?? null
  }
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
    hasil.push({
      trelloId: c.id, trelloUrl: c.shortUrl ?? c.url, judul: String(c.name ?? '').slice(0, 200), jenis: li.jenis ?? (jenisLabel ? judulRapi(jenisLabel) : null),
      akunNama: akunDari(labels, c.name), tahap, tahapKerja, illustrator: li.orang, deadline: c.due ?? null, brief: c.desc || null, catatan: li.catatan,
      arsip: li.arsip, selesaiPada: c.dateLastActivity ?? null,
      cek: (cl.get(c.id) ?? []).flatMap(x => (x.checkItems ?? []).sort((a, b) => a.pos - b.pos).map(i => ({ teks: i.name, selesai: i.state === 'complete' }))),
      lampiran: (c.attachments ?? []).slice(0, li.arsip ? 5 : 60).map(a => ({ nama: a.name, url: a.url })),
    })
  }
  return hasil
}

function ImporTrello({ studioId, papan, tutup }) {
  const [daftar, setDaftar] = useState(null), [ikutArsip, setIkutArsip] = useState(true), [galat, setGalat] = useState(''), [jalan, setJalan] = useState(null)
  const baca = (e) => {
    const f = e.target.files?.[0]; if (!f) return
    setGalat(''); setDaftar(null)
    f.text().then(t => setDaftar(ubahTrello(JSON.parse(t), papan.akun))).catch(() => setGalat('File bukan export JSON Trello yang sah'))
  }
  const aktif = daftar?.filter(x => !x.arsip) ?? [], arsip = daftar?.filter(x => x.arsip) ?? []
  const mulai = async () => {
    const kirim = [...aktif, ...(ikutArsip ? arsip : [])]
    let baru = 0, lewat = 0
    setJalan({ selesai: 0, total: kirim.length })
    try {
      for (let i = 0; i < kirim.length; i += 25) {
        const r = await api('/api/circle/ws/impor', { method: 'POST', body: { studioId, kartu: kirim.slice(i, i + 25) } })
        baru += r.baru; lewat += r.lewat; setJalan({ selesai: Math.min(i + 25, kirim.length), total: kirim.length })
      }
      setJalan({ selesai: kirim.length, total: kirim.length, baru, lewat })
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
      {daftar && !jalan && (
        <div className="panel" style={{ margin: '10px 0' }}>
          <div><b>{aktif.length}</b> card yang masih jalan masuk ke Workspace.</div>
          <label className="kecil ws-baris" style={{ marginTop: 6 }}><input type="checkbox" checked={ikutArsip} onChange={e => setIkutArsip(e.target.checked)} /> Ikutkan <b>{arsip.length}</b> card archive (masuk Archive)</label>
          <p className="redup kecil" style={{ margin: '6px 0 0' }}>Template, Guidelines, dan card yang sudah dihapus di Trello dilewati. Gambar ikut sebagai link ke Trello. Impor ulang aman: card yang sudah masuk tidak dobel.</p>
        </div>
      )}
      {jalan && <div className="panel" style={{ margin: '10px 0' }}>{jalan.baru != null ? <><b>Selesai.</b> {jalan.baru} card baru masuk, {jalan.lewat} dilewati (sudah ada).</> : <>Memindahkan… {jalan.selesai}/{jalan.total} card</>}</div>}
      <div className="modal-aksi">
        <button type="button" className="btn" onClick={tutup} disabled={jalan && jalan.baru == null}>{jalan?.baru != null ? 'Tutup' : 'Batal'}</button>
        {daftar && !jalan && <button type="button" className="btn utama" onClick={mulai} disabled={!aktif.length && !(ikutArsip && arsip.length)}>Mulai pindahkan</button>}
      </div>
    </Modal>
  )
}
