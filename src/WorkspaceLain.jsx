import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ambilToken } from './api'
import { formatRp } from './format'
import NotifPush from './NotifPush'
import { cetakInvoice, Penerbit } from './Tagihan'
import { NAMA_TAHAP, TAHAP_KERJA, pakaiAlur, tglPendek, Gambar, mintaBuka, DetailIlus, DetailAdmin, bersihMd, kirimDenganProgres, unggahPotong, EKST_SUMBER, MAKS_SUMBER_MB } from './Workspace'

// Workspace tahap 3 (22 Des 2026, konsep "Konsep PM & PH Sorai"): Timeline hari ini, Order PH (link form & pantau),
// Archive, Art Style Guidelines, Kabar card di Beranda, serta halaman publik Form Order PH & Pantau status.
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const hariIni = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
const geserHari = (t, n) => new Date(new Date(t + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10)
const tglWa = (t) => { const d = new Date(t + 'T00:00:00Z'); return `${HARI[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}` }
const salin = async (t) => { try { await navigator.clipboard.writeText(t); return true } catch { return false } }
const asalWeb = () => window.location.origin

// ── Timeline hari ini ────────────────────────────────────────────────────────────────────────────────────────────
export function Timeline({ studioId }) {
  const [sesi, setSesi] = useState(() => (new Date(Date.now() + 7 * 3600000).getUTCHours() < 12 ? 'pagi' : 'sore')), [manual, setManual] = useState({})
  const [tanggal, setTanggal] = useState(hariIni()), [pilihUntuk, setPilihUntuk] = useState(null), [orangExtra, setOrangExtra] = useState([]), [d, setD] = useState(null), [lajur, setLajur] = useState({}), [galat, setGalat] = useState(''), [ket, setKet] = useState(''), [ubah, setUbah] = useState(false), [seret, setSeret] = useState(null), [atas, setAtas] = useState(null)
  const muat = useCallback(() => api(`/api/circle/ws/timeline?studioId=${studioId}&tanggal=${tanggal}`).then(x => {
    pakaiAlur(x.alur)
    setD(x); setUbah(false)
    const l = Object.fromEntries(x.tim.map(t => [t.id, []]))
    for (const k of x.kartu) for (const j of k.jadwal) (l[j.userId] ??= []).push({ kartuId: k.id, target: j.target ?? '', step: j.step ?? '', urutan: j.urutan })
    for (const id in l) l[id].sort((a, b) => a.urutan - b.urutan)
    setLajur(l); setGalat('')
  }).catch(e => setGalat(e.message)), [studioId, tanggal])
  useEffect(() => { setManual({}) }, [tanggal])
  useEffect(() => { muat() }, [muat])
  if (!d) return <div className={galat ? 'galat' : 'redup'}>{galat || 'Memuat…'}</div>
  const judul = Object.fromEntries(d.kartu.map(k => [k.id, k.judul])), kartuDi = Object.fromEntries(d.kartu.map(k => [k.id, k]))
  // 27 Des 2026: studio musik (Karsa) memakai singkatan tahap musik
  const kata = d.musik ? 'producer' : 'illustrator', Kata = d.musik ? 'Producer' : 'Illustrator'
  const CHIP = d.musik ? [['DM', 'Demo'], ['AR', 'Aransemen'], ['LR', 'Lirik'], ['VG', 'Vocal guide'], ['MX', 'Mixing'], ['MS', 'Mastering'], ['Rev', 'Revisi'], ['100%', '']] : [['SK', 'Sketch'], ['LA', 'Line Art'], ['BS', 'Base Color'], ['RD', 'Rendering'], ['Rev', 'Revision'], ['100%', '']]
  const orangTampil = d.tim.filter(t => (lajur[t.id]?.length ?? 0) > 0 || d.kartu.some(k => k.illustratorId === t.id || (k.illustratorLain ?? []).includes(t.id)) || orangExtra.includes(t.id))
  // Card yang dipilih masuk ke kolom orang ini; satu card boleh ada di kolom beberapa illustrator sekaligus. Yang tidak dicentang lagi keluar dari kolom orang ini saja
  const terapkan = (uid, tambah, lepas) => { const l = Object.fromEntries(Object.entries(lajur).map(([k, v]) => [k, v.filter(x => k !== uid || !lepas.includes(x.kartuId))])); l[uid] = [...(l[uid] ?? []), ...tambah.map(id => ({ kartuId: id, target: '', step: '' }))]
    // Card dengan dua illustrator otomatis masuk juga ke kolom illustrator lainnya
    for (const id of tambah) { const k = d.kartu.find(x => x.id === id); for (const u of [k?.illustratorId, ...(k?.illustratorLain ?? [])].filter(u => u && u !== uid)) if (!(l[u] ?? []).some(x => x.kartuId === id)) l[u] = [...(l[u] ?? []), { kartuId: id, target: '' }] }
    set(l) }
  const set = (l) => { setLajur(l); setUbah(true) }
  const pindah = (kartuId, dari, ke, pos) => {
    const l = Object.fromEntries(Object.entries(lajur).map(([k, v]) => [k, [...v]]))
    let item = { kartuId, target: '', step: '' }
    if (dari) { const i = l[dari].findIndex(x => x.kartuId === kartuId); if (i >= 0) [item] = l[dari].splice(i, 1) }
    if (ke) { l[ke] ??= []; const ada = l[ke].findIndex(x => x.kartuId === kartuId); if (ada >= 0 && ke !== dari) l[ke].splice(ada, 1); l[ke].splice(pos ?? l[ke].length, 0, item) }
    set(l)
  }
  const simpan = async () => {
    setGalat(''); setKet('')
    try { await api('/api/circle/ws/timeline', { method: 'PUT', body: { studioId, tanggal, baris: Object.entries(lajur).flatMap(([userId, v]) => v.map((x, i) => ({ kartuId: x.kartuId, userId, target: x.target, step: x.step || null, urutan: i }))) } }); setKet(`Timeline tersimpan. Card muncul di Tugas ${kata} masing-masing.`); await muat() } catch (er) { setGalat(er.message) }
  }
  const salinKemarin = async () => {
    try {
      const r = await api('/api/circle/ws/timeline/salin', { method: 'POST', body: { studioId, tanggal } })
      const l = Object.fromEntries(Object.entries(lajur).map(([k, v]) => [k, [...v]]))
      let n = 0
      for (const b of r.baris) { if ((l[b.userId] ?? []).some(x => x.kartuId === b.kartuId)) continue; (l[b.userId] ??= []).push({ kartuId: b.kartuId, target: b.target ?? '', step: b.step ?? '' }); n++ }
      set(l); setKet(n ? `${n} card dari kemarin dimasukkan. Cek targetnya lalu Simpan.` : 'Tidak ada card kemarin yang belum selesai.')
    } catch (er) { setGalat(er.message) }
  }
  // 28 Des 2026: pesan WA 2x sehari. Pagi = daftar [ ] timeline; Sore = laporan, [✓] otomatis bila terlaksana (bisa dikoreksi manual)
  const kunciE = (uid, kartuId) => `${uid}|${kartuId}`
  const otomatis = (uid, kartuId) => !!kartuDi[kartuId]?.jadwal?.find(j => j.userId === uid)?.selesai
  const sudah = (uid, kartuId) => manual[kunciE(uid, kartuId)] ?? otomatis(uid, kartuId)
  const pesan = (hanya = null) => { // hanya = userId: pesan satu orang saja (29 Des 2026, studio musik: pesan dipisah per producer)
    const sore = d.musik && sesi === 'sore' // 28 Des 2026: pagi/sore hanya studio musik (Karsa)
    let t = sore ? `Selamat sore semuanya, aku izin share update timeline team hari ini, ${tglWa(tanggal)}\n` : `Selamat pagi semuanya, aku izin share untuk target penyelesaian timeline team yang harus diselesaikan hari ini, ${tglWa(tanggal)}\n`
    let n = 0, ok = 0
    for (const o of d.tim) {
      if (hanya && o.id !== hanya) continue
      const isi = lajur[o.id] ?? []; if (!isi.length) { if (hanya) t += `\nTIMELINE ${o.nama.split(' ')[0].toUpperCase()} @${o.nama}\n(belum ada card, klik + Pilih card di kolomnya)\n`; continue }
      const okO = isi.filter(x => sudah(o.id, x.kartuId)).length
      t += `\nTIMELINE ${o.nama.split(' ')[0].toUpperCase()} @${o.nama}${sore ? ` (${okO}/${isi.length} terlaksana)` : ''}\n`
      isi.forEach((x, i) => { const tg = [x.step, x.target].filter(Boolean).join(' '); t += `${i + 1}. ${!d.musik ? '' : sore && sudah(o.id, x.kartuId) ? '[✓] ' : '[ ] '}${judul[x.kartuId] ?? ''}${tg ? ` - ${tg}` : ''} (${asalWeb()}/?kartu=${x.kartuId})\n` })
      n += isi.length; ok += okO
    }
    if (sore) return t + `\nTotal terlaksana hari ini: ${ok} dari ${n}${n ? ` (${Math.round((ok / n) * 100)}%)` : ''}.\n` + (ok < n ? 'Yang belum tercentang mohon dikabari kendalanya ya, supaya bisa dijadwalkan lagi besok. ' : 'Semua timeline hari ini terlaksana, terima kasih banyak! ') + 'Terima kasih atas kerja samanya teman-teman 🙏💗'
    return t + '\nMohon komitmennya untuk menyelesaikan seluruh timeline di atas hari ini ya, apabila ada kendala teknis boleh segera mengabari. Terima kasih atas kerja samanya teman-teman 🙏💗'
  }
  const Kartu = ({ x, dari, i }) => (
    <div className="ws-tk" draggable={d.kelola} onDragStart={e => { setSeret({ kartuId: x.kartuId, dari }); e.dataTransfer.effectAllowed = 'move' }} onDragOver={e => d.kelola && e.preventDefault()} onDrop={e => { e.preventDefault(); e.stopPropagation(); setAtas(null); if (seret) pindah(seret.kartuId, seret.dari, dari, i) ; setSeret(null) }}>
      <div className="baris" style={{ gap: 6, flexWrap: 'nowrap', alignItems: 'flex-start' }}>{dari && <b className="ws-no">{i + 1}.</b>}<b className="kecil" style={{ flex: 1 }}>{judul[x.kartuId]}</b></div>
      {dari && d.musik && (() => { const k = kartuDi[x.kartuId], ubahX = (v) => set({ ...lajur, [dari]: lajur[dari].map((y, j) => j === i ? { ...y, ...v } : y) })
        const opsi = [...(k?.langkah ?? []), 'Revisi'], persen = ['25%', '50%', '75%', '100%']
        return <>
          <label className="ws-tk-lbl">Step<select value={x.step} disabled={!d.kelola} onChange={e => ubahX({ step: e.target.value })}><option value="">— pilih step</option>{opsi.map(o => <option key={o}>{o}</option>)}{x.step && !opsi.includes(x.step) && <option>{x.step}</option>}</select></label>
          <div className="ws-chip">{persen.map(p => <button key={p} type="button" className={x.target === p ? 'aktif' : ''} disabled={!d.kelola} onClick={() => ubahX({ target: x.target === p ? '' : p })}>{p}</button>)}</div>
          {x.target && !persen.includes(x.target) && <p className="redup kecil" style={{ margin: 0 }}>Target lama: {x.target}</p>}
          {(k?.lain ?? []).length > 0 && <p className="redup kecil ws-tk-lain">{k.lain.sort((a, b) => a.tanggal.localeCompare(b.tanggal)).map(l => `${l.tanggal < tanggal ? 'Kemarin' : 'Besok'}: ${l.step || l.target || 'dijadwalkan'} oleh ${(l.nama ?? '').split(' ')[0]}`).join(' · ')}</p>}
        </> })()}
      {!d.musik && <>
      {dari && <input value={x.target} disabled={!d.kelola} onChange={e => set({ ...lajur, [dari]: lajur[dari].map((y, j) => j === i ? { ...y, target: e.target.value } : y) })} placeholder={d.musik ? 'Target hari ini, mis. DM 60%' : 'Target hari ini, mis. SK 2 Potraits'} aria-label={`Target untuk ${judul[x.kartuId]}`} />}
      {dari && d.kelola && <div className="ws-chip">{CHIP.map(([c, n]) => <button key={c} type="button" title={n || undefined} onClick={() => set({ ...lajur, [dari]: lajur[dari].map((y, j) => j === i ? { ...y, target: (y.target ? y.target + ' ' : '') + c } : y) })}>{c}</button>)}</div>}
      </>}
      {d.kelola && <select value={dari ?? ''} onChange={e => pindah(x.kartuId, dari, e.target.value || null)} aria-label={`${Kata} untuk ${judul[x.kartuId]}`}><option value="">— belum dijadwalkan</option>{d.tim.map(t => <option key={t.id} value={t.id}>{t.nama}</option>)}</select>}
    </div>
  )
  const lajurProps = (id) => d.kelola ? { onDragOver: e => { e.preventDefault(); setAtas(id ?? '-') }, onDragLeave: () => setAtas(null), onDrop: e => { e.preventDefault(); setAtas(null); if (seret) pindah(seret.kartuId, seret.dari, id); setSeret(null) } } : {}
  return (
    <div className="ws">
      <p className="sub" style={{ marginTop: 0 }}>Klik <b>＋ Pilih card</b> di kolom {kata}, centang card dari Workspace, {d.musik ? 'pilih step dan target,' : 'isi target hari ini,'} simpan, lalu kirim pesannya ke grup WA.</p>
      {galat && <div className="galat" style={{ marginBottom: 8 }}>{galat}</div>}
      <div className="panel baris ws-atas" style={{ padding: '10px 14px' }}>
        <label className="ws-baris kecil"><b>Tanggal</b> <input type="date" value={tanggal} onChange={e => setTanggal(e.target.value)} style={{ width: 'auto' }} /></label>
        <span className="baris" style={{ gap: 4 }}>{[['Hari ini', hariIni()], ['Besok', geserHari(hariIni(), 1)]].map(([n, t]) => <button key={n} type="button" className={'btn kecil' + (tanggal === t ? ' utama' : '')} onClick={() => setTanggal(t)}>{n}</button>)}</span>
        {!d.musik && <span className="redup kecil">Singkatan: {CHIP.filter(([, n]) => n).map(([c, n], i) => <span key={c}>{i > 0 && ' · '}<b>{c}</b> {n}</span>)}</span>}
        {d.kelola && <span className="ws-saring"><button type="button" className="btn kecil" onClick={salinKemarin}>↺ Salin dari kemarin</button><button type="button" className="btn kecil utama" disabled={!ubah} onClick={simpan}>{ubah ? 'Simpan timeline' : 'Tersimpan'}</button></span>}
      </div>
      {ket && <p className="redup kecil">{ket}</p>}
      <div className="ws-tl">
        {orangTampil.map(o => <section key={o.id} className={'ws-lajur' + (atas === o.id ? ' sasaran' : '')} {...lajurProps(o.id)}><h4><span>{o.nama}</span><span>{lajur[o.id]?.length ?? 0}</span></h4>
          {(lajur[o.id] ?? []).map((x, i) => <Kartu key={x.kartuId} x={x} dari={o.id} i={i} />)}
          {d.kelola && <button type="button" className="btn kecil ws-pilih-btn" onClick={() => setPilihUntuk(o.id)}>＋ Pilih card</button>}
        </section>)}
        {d.kelola && d.tim.some(t => !orangTampil.includes(t)) && <section className="ws-lajur ws-lajur-tambah"><label className="kecil">Tambah kolom {kata}<select value="" onChange={e => e.target.value && setOrangExtra([...orangExtra, e.target.value])}><option value="">Pilih orang…</option>{d.tim.filter(t => !orangTampil.includes(t)).map(t => <option key={t.id} value={t.id}>{t.nama}</option>)}</select></label></section>}
      </div>
      {pilihUntuk && <PilihCard kata={kata} kartu={d.kartu} tim={d.tim} lajur={lajur} untuk={pilihUntuk} tutup={() => setPilihUntuk(null)} simpan={(tambah, lepas) => { terapkan(pilihUntuk, tambah, lepas); setPilihUntuk(null) }} />}
      <div className="panel" style={{ marginTop: 14 }}>
        <div className="baris" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>Pesan untuk grup WA</h3>
          {d.musik ? <span className="baris" style={{ gap: 4 }}>{[['pagi', 'Pagi · daftar timeline'], ['sore', 'Sore · laporan']].map(([v, n]) => <button key={v} type="button" className={'btn kecil' + (sesi === v ? ' utama' : '')} onClick={() => setSesi(v)}>{n}</button>)}</span> : <span className="redup kecil">Terisi otomatis dari timeline di atas</span>}</div>
        {d.musik && sesi === 'sore' && <div className="ws-sore">
          <p className="redup kecil" style={{ margin: '6px 0' }}>Tercentang otomatis kalau step-nya sudah dicentang di Tahapan produksi, atau card sudah dikirim, di-approve, atau selesai hari ini. Klik untuk mengoreksi sebelum dikirim.</p>
          {d.tim.filter(o => (lajur[o.id] ?? []).length).map(o => <div key={o.id} className="ws-sore-org"><b className="kecil">{o.nama}</b>
            {lajur[o.id].map(x => <label key={x.kartuId} className="ws-cek"><input type="checkbox" checked={sudah(o.id, x.kartuId)} onChange={e => setManual({ ...manual, [kunciE(o.id, x.kartuId)]: e.target.checked })} /> <span>{judul[x.kartuId]}{x.step ? ` - ${x.step}` : ''}</span>{manual[kunciE(o.id, x.kartuId)] !== undefined && manual[kunciE(o.id, x.kartuId)] !== otomatis(o.id, x.kartuId) && <span className="redup kecil"> · diubah manual</span>}</label>)}
          </div>)}
        </div>}
        {(() => {
          const orang = d.musik ? orangTampil : [] // 29 Des 2026: tiap kolom producer punya kotak pesan sendiri, walau belum ada card
          const kotak = (uid, nama) => <div key={uid ?? 'semua'} style={{ marginTop: nama ? 14 : 0 }}>
            {nama && <h4 className="ws-h" style={{ margin: '0 0 6px' }}>{nama}</h4>}
            <div className="ws-wa">{pesan(uid)}</div>
            <div className="baris" style={{ marginTop: 10 }}>
              <button type="button" className="btn utama kecil" onClick={async () => setKet((await salin(pesan(uid))) ? `Pesan${nama ? ' ' + nama : ''} tersalin. Tempel di grup WA.` : 'Tidak bisa menyalin otomatis. Blok teksnya lalu salin manual.')}>Salin pesan{nama ? ` ${nama.split(' ')[0]}` : ''}</button>
              <button type="button" className="btn kecil" onClick={() => window.open('https://wa.me/?text=' + encodeURIComponent(pesan(uid)), '_blank', 'noopener')}>Buka WhatsApp</button>
              {ubah && <span className="redup kecil">Jangan lupa Simpan timeline dulu supaya muncul di Tugas {kata}.</span>}
            </div>
          </div>
          return orang.length ? orang.map(o => kotak(o.id, o.nama)) : kotak(null, null)
        })()}
        <p className="redup kecil" style={{ marginBottom: 0 }}>Link di pesan membuka card di Workspace. Target hari ini juga muncul di card Tugas {kata}.</p>
      </div>
    </div>
  )
}

function PilihCard({ kartu, tim, lajur, untuk, tutup, simpan, kata = 'illustrator' }) {
  const awal = new Set((lajur[untuk] ?? []).map(x => x.kartuId))
  const [pilih, setPilih] = useState(awal), [cari, setCari] = useState(''), [semua, setSemua] = useState(false)
  const daftar = kartu.filter(k => (semua || k.illustratorId === untuk || (k.illustratorLain ?? []).includes(untuk) || awal.has(k.id) || !k.illustratorId) && (!cari || k.judul.toLowerCase().includes(cari.toLowerCase())))
  const nama = tim.find(t => t.id === untuk)?.nama ?? ''
  useEffect(() => { const f = (e) => { if (e.key === 'Escape') tutup() }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [tutup])
  return (
    <div className="modal-latar" onMouseDown={e => { if (e.target === e.currentTarget) tutup() }}>
      <div className="modal ws-modal" role="dialog" aria-modal="true" aria-label={`Pilih card untuk ${nama}`}>
        <button type="button" className="ws-tutup" onClick={tutup} aria-label="Tutup">×</button>
        <h3>Pilih card untuk {nama}</h3>
        <input value={cari} onChange={e => setCari(e.target.value)} placeholder="Cari judul card…" aria-label="Cari card" autoFocus />
        <label className="kecil ws-baris" style={{ margin: '8px 0' }}><input type="checkbox" checked={semua} onChange={e => setSemua(e.target.checked)} /> Tampilkan semua card Workspace (termasuk milik {kata} lain)</label>
        <div className="ws-pilih-daftar">
          {daftar.length === 0 && <p className="redup kecil">Tidak ada card. Centang "Tampilkan semua card" di atas.</p>}
          {daftar.map(k => (
            <label key={k.id} className="ws-cek">
              <input type="checkbox" checked={pilih.has(k.id)} onChange={e => { const n = new Set(pilih); if (e.target.checked) n.add(k.id); else n.delete(k.id); setPilih(n) }} />
              <span style={{ flex: 1, minWidth: 0 }}><b className="kecil">{k.judul}</b><span className="redup kecil" style={{ display: 'block' }}>{k.kolom ?? `${NAMA_TAHAP[k.tahap]}${k.tahapKerja ? ` (${NAMA_TAHAP[k.tahapKerja]})` : ''}`} · deadline {tglPendek(k.deadline)}</span></span>
            </label>
          ))}
        </div>
        <div className="modal-aksi"><span className="redup kecil" style={{ marginRight: 'auto' }}>{pilih.size} card dipilih</span><button type="button" className="btn" onClick={tutup}>Batal</button><button type="button" className="btn utama" onClick={() => simpan([...pilih].filter(id => !awal.has(id)), [...awal].filter(id => !pilih.has(id)))}>Masukkan ke timeline</button></div>
      </div>
    </div>
  )
}

// ── Order PH: link form untuk studio luar + daftar order PH dengan link pantau ─────────────────────────────────────
// 29 Des 2026: di Tugas producer (studio musik), producer menyalin sendiri pesan WA timeline-nya hari ini (pagi = daftar, sore = laporan [✓])
export function PesanWaSaya({ studioId, userId }) {
  const [d, setD] = useState(null), [sesi, setSesi] = useState(() => (new Date(Date.now() + 7 * 3600000).getUTCHours() < 12 ? 'pagi' : 'sore')), [ket, setKet] = useState('')
  useEffect(() => { api('/api/circle/ws/timeline?studioId=' + studioId).then(x => { pakaiAlur(x.alur); setD(x) }).catch(() => setD(null)) }, [studioId])
  if (!d?.musik) return null
  const saya = d.tim.find(o => o.id === userId)
  const isi = d.kartu.flatMap(k => k.jadwal.filter(j => j.userId === userId).map(j => ({ k, j }))).sort((a, b) => (a.j.urutan ?? 0) - (b.j.urutan ?? 0))
  const sore = sesi === 'sore', ok = isi.filter(x => x.j.selesai).length
  const nama = saya?.nama ?? 'aku'
  let t = sore ? `Selamat sore, aku izin share update timeline hari ini, ${tglWa(d.tanggal)}\n` : `Selamat pagi, aku izin share target timeline hari ini, ${tglWa(d.tanggal)}\n`
  t += `\nTIMELINE ${nama.split(' ')[0].toUpperCase()} @${nama}${sore ? ` (${ok}/${isi.length} terlaksana)` : ''}\n`
  if (!isi.length) t += '(belum ada timeline dari admin hari ini)\n'
  isi.forEach(({ k, j }, i) => { const tg = [j.step, j.target].filter(Boolean).join(' '); t += `${i + 1}. ${sore && j.selesai ? '[✓] ' : '[ ] '}${k.judul}${tg ? ` - ${tg}` : ''} (${asalWeb()}/?kartu=${k.id})\n` })
  t += sore ? (ok < isi.length ? '\nYang belum tercentang masih aku kerjakan / ada kendala, nanti aku kabari ya 🙏' : '\nSemua timeline hari ini sudah terlaksana 🙏💗') : '\nAku usahakan selesai semua hari ini, kalau ada kendala aku kabari ya 🙏💗'
  return <div className="panel" style={{ marginTop: 14 }}>
    <div className="baris" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>Pesan WA timeline-ku</h3>
      <span className="baris" style={{ gap: 4 }}>{[['pagi', 'Pagi · daftar'], ['sore', 'Sore · laporan']].map(([v, n]) => <button key={v} type="button" className={'btn kecil' + (sesi === v ? ' utama' : '')} onClick={() => setSesi(v)}>{n}</button>)}</span></div>
    <p className="redup kecil" style={{ margin: '6px 0' }}>Isinya dari Timeline hari ini yang disusun admin. Di pesan sore, [✓] otomatis kalau step-nya sudah kamu centang di Tahapan produksi atau card sudah dipindah ke kolom cek.</p>
    <div className="ws-wa">{t}</div>
    <div className="baris" style={{ marginTop: 10 }}>
      <button type="button" className="btn utama kecil" onClick={async () => setKet((await salin(t)) ? 'Pesan tersalin. Tempel di grup WA.' : 'Tidak bisa menyalin otomatis. Blok teksnya lalu salin manual.')}>Salin pesan</button>
      <button type="button" className="btn kecil" onClick={() => window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener')}>Buka WhatsApp</button>
      {ket && <span className="redup kecil">{ket}</span>}
    </div>
  </div>
}
export function OrderPh({ studioId }) {
  const [d, setD] = useState(null), [galat, setGalat] = useState(''), [ket, setKet] = useState('')
  const muat = useCallback(() => api(`/api/circle/ws/order-ph?studioId=${studioId}`).then(setD).catch(e => setGalat(e.message)), [studioId])
  useEffect(() => { muat() }, [muat])
  if (!d) return <div className={galat ? 'galat' : 'redup'}>{galat || 'Memuat…'}</div>
  const linkForm = `${asalWeb()}/order/${d.kodeForm}`
  return (
    <div className="ws">
      <p className="sub" style={{ marginTop: 0 }}>Satu link untuk semua studio luar. Siapa pun yang punya link bisa mengisi tanpa login. Order masuk Workspace dengan label <span className="ws-p kuning">Perlu dicek</span>.</p>
      {galat && <div className="galat">{galat}</div>}
      <div className="panel">
        <h3 className="ws-h0">Link Form Order PH</h3>
        <div className="baris"><code className="ws-kode">{linkForm}</code><button type="button" className="btn utama kecil" onClick={async () => setKet((await salin(linkForm)) ? 'Link tersalin.' : 'Blok link-nya lalu salin manual.')}>Salin link</button><a className="btn kecil" href={linkForm} target="_blank" rel="noopener noreferrer">Lihat form</a>
          <button type="button" className="btn kecil" onClick={async () => { if (!window.confirm('Ganti link? Link lama langsung tidak bisa dipakai.')) return; try { await api('/api/circle/ws/order-ph/ganti-link', { method: 'POST', body: { studioId } }); await muat(); setKet('Link baru dibuat. Link lama sudah mati.') } catch (er) { setGalat(er.message) } }}>Ganti link</button></div>
        {ket && <p className="redup kecil">{ket}</p>}
        <p className="redup kecil" style={{ marginBottom: 0 }}>Studio luar mengisi circle, studio, PIC, kontak, brief, dan gambar referensi. Gambar referensi langsung jadi moodboard card, source file (PSD dll.) masuk ke card. Setelah dicek, pilih illustrator lalu klik Sudah dicek supaya order masuk Daily Sheet.</p>
      </div>
      <InvoicePhStudio studioId={studioId} />
      <div className="panel" style={{ marginTop: 14 }}>
        <h3 className="ws-h0">Order PH & link pantau</h3>
        {!d.kartu.length ? <p className="redup kecil">Belum ada order PH.</p> : (
          <div className="ws-tabel">
            {d.kartu.map(k => {
              const link = `${asalWeb()}/pantau/${k.kodePantau}`
              return (
                <div key={k.id} className="ws-tabel-baris">
                  <div style={{ minWidth: 0 }}><b className="kecil">{k.judul}</b><div className="redup kecil">{k.pelemparNama}{k.pelemparCircle ? ` · ${k.pelemparCircle}` : ''}{k.picNama ? ` · PIC ${k.picNama}` : ''}{k.hargaPh ? ` · ${formatRp(k.hargaPh)}` : ''} · deadline {tglPendek(k.deadline)}</div></div>
                  <span className={'ws-p ' + (k.perluDicek ? 'kuning' : k.tahap === 'DONE' ? 'hijau' : 'abu')}>{k.perluDicek ? 'Perlu dicek' : NAMA_TAHAP[k.tahap]}</span>
                  <button type="button" className="btn kecil" onClick={async () => setKet((await salin(link)) ? `Link pantau ${k.pelemparNama} tersalin. Kirim ke studionya.` : link)}>Salin link pantau</button>
                </div>
              )
            })}
          </div>
        )}
        <p className="redup kecil" style={{ marginBottom: 0 }}>Studio pelempar hanya melihat status tahap dan gambar terakhir yang sudah di-approve. Revisi dan notes internal tidak tampil.</p>
      </div>
    </div>
  )
}

// ── Archive ──────────────────────────────────────────────────────────────────────────────────────────────────────
export function Arsip({ studioId }) {
  const [d, setD] = useState(null), [jenis, setJenis] = useState(''), [cari, setCari] = useState(''), [halaman, setHalaman] = useState(1), [galat, setGalat] = useState(''), [buka, setBuka] = useState(null), [papan, setPapan] = useState(null), [segar, setSegar] = useState(0)
  useEffect(() => { const t = setTimeout(() => api(`/api/circle/ws/arsip?studioId=${studioId}&jenis=${encodeURIComponent(jenis)}&cari=${encodeURIComponent(cari)}&halaman=${halaman}`).then(setD).catch(e => setGalat(e.message)), 250); return () => clearTimeout(t) }, [studioId, jenis, cari, halaman, segar])
  useEffect(() => { api(`/api/circle/ws?studioId=${studioId}`).then(setPapan).catch(() => {}) }, [studioId])
  if (!d) return <div className={galat ? 'galat' : 'redup'}>{galat || 'Memuat…'}</div>
  const totalSemua = d.jenis.reduce((a, j) => a + j.jumlah, 0)
  // 26 Des 2026: admin membuka card Archive di halaman detail admin (bisa Edit brief, isi data PH, masukkan ke Daily Sheet)
  if (buka && (papan?.kelola || papan?.musik)) return <DetailAdmin id={buka} papan={papan} studioId={studioId} kembali={() => { setBuka(null); setSegar(x => x + 1) }} segarkan={() => {}} terbatas={!papan.kelola} />
  return (
    <div className="ws">
      <p className="sub" style={{ marginTop: 0 }}>Card yang sudah Mark as Done otomatis masuk ke sini dalam 24 jam, dikelompokkan sesuai jenis pekerjaannya.</p>
      <div className="ws-tab" role="group" aria-label="Jenis pekerjaan">
        <button type="button" className={!jenis ? 'on' : ''} aria-pressed={!jenis} onClick={() => { setJenis(''); setHalaman(1) }}>Semua <span className="redup">{totalSemua}</span></button>
        {d.jenis.map(j => <button key={j.jenis ?? '-'} type="button" className={jenis === (j.jenis ?? '-') ? 'on' : ''} aria-pressed={jenis === (j.jenis ?? '-')} onClick={() => { setJenis(j.jenis ?? '-'); setHalaman(1) }}>{j.jenis ?? 'Lainnya'} <span className="redup">{j.jumlah}</span></button>)}
      </div>
      <input className="ws-cari" value={cari} onChange={e => { setCari(e.target.value); setHalaman(1) }} placeholder="Cari judul card…" aria-label="Cari card archive" />
      {!d.kartu.length ? <div className="panel redup">Belum ada card di archive.</div> : (
        <div className="ws-arsip">
          {d.kartu.map(k => (
            <button key={k.id} type="button" className="ws-arsip-item" onClick={() => setBuka(k.id)}>
              {k.cover ? <Gambar id={k.cover} className="ws-arsip-cover" /> : <span className="ws-arsip-cover ws-arsip-kosong">{(k.jenis ?? '?').slice(0, 2)}</span>}
              <b className="kecil">{k.judul}</b>
              <span className="redup kecil">{[k.pelemparNama ? `PH ${k.pelemparNama}` : k.akunNama, k.illustrator, tglPendek(k.selesaiPada)].filter(Boolean).join(' · ')}</span>
              <span className="ws-pil">{k.jenis && <span className="ws-p biru">{k.jenis}</span>}{k.revisi > 0 && <span className="ws-p abu">{k.revisi} revisi</span>}{k.trelloUrl && <span className="ws-p abu">Trello</span>}</span>
            </button>
          ))}
        </div>
      )}
      {d.total > d.per && <div className="baris" style={{ marginTop: 12 }}><button type="button" className="btn kecil" disabled={halaman <= 1} onClick={() => setHalaman(halaman - 1)}>← Sebelumnya</button><span className="redup kecil">Halaman {halaman} dari {Math.ceil(d.total / d.per)}</span><button type="button" className="btn kecil" disabled={halaman * d.per >= d.total} onClick={() => setHalaman(halaman + 1)}>Berikutnya →</button></div>}
      {buka && papan && !papan.kelola && !papan.musik && <DetailIlus id={buka} papan={papan} studioId={studioId} tutup={() => setBuka(null)} />}
    </div>
  )
}

// ── Art Style Guidelines ─────────────────────────────────────────────────────────────────────────────────────────
const cacheGaya = new Map()
function GambarGaya({ id, alt }) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    let hidup = true
    if (!cacheGaya.has(id)) cacheGaya.set(id, fetch(`/api/circle/ws/gaya-gambar/${id}`, { headers: { Authorization: `Bearer ${ambilToken()}` }, credentials: 'include' }).then(r => (r.ok ? r.blob() : Promise.reject(new Error('x')))).then(b => URL.createObjectURL(b)).catch(e => { cacheGaya.delete(id); throw e }))
    cacheGaya.get(id).then(u => hidup && setSrc(u)).catch(() => {})
    return () => { hidup = false }
  }, [id])
  return <span className="ws-gaya-gambar">{src ? <img src={src} alt={alt} loading="lazy" /> : null}</span>
}
// 29 Des 2026 (Kepala Circle): guidelines per niche (Ilustrasi, Musik, 3D, Animasi), gambar contoh bertanda ✓/✕,
// contoh suara, dan video guide MP4 maks 500 MB / 720p. Video & audio diputar lewat tautan bertanda tangan (stream).
const LABEL_NICHE = { ILUSTRASI: '🎨 Ilustrasi', MUSIK: '🎵 Musik', '3D': '🧊 3D', ANIMASI: '🎞️ Animasi' }
const MAKS_VIDEO_GUIDE = 500 * 1024 * 1024
function MediaGaya({ g }) {
  const [src, setSrc] = useState(null), [galat, setGalat] = useState('')
  useEffect(() => { let hidup = true; api(`/api/circle/ws/gaya-gambar/${g.id}/tautan`, { method: 'POST' }).then(x => hidup && setSrc(x.url)).catch(e => hidup && setGalat(e.message)); return () => { hidup = false } }, [g.id])
  if (galat) return <span className="redup kecil">{galat}</span>
  if (!src) return <span className="redup kecil">Memuat…</span>
  return g.mime?.startsWith('video/') ? <video className="ws-gaya-video" src={src} controls preload="metadata" playsInline /> : <audio src={src} controls preload="none" style={{ width: '100%' }} />
}
const resolusiVideo = (f) => new Promise((ok) => {
  const v = document.createElement('video'), u = URL.createObjectURL(f)
  v.preload = 'metadata'; v.onloadedmetadata = () => { ok([v.videoWidth, v.videoHeight]); URL.revokeObjectURL(u) }; v.onerror = () => { ok(null); URL.revokeObjectURL(u) }; v.src = u
})
function TandaMedia({ g, kelola, ubah }) {
  const [cat, setCat] = useState(g.catatan ?? '')
  const ikon = g.tanda === 'OK' ? <b className="ws-tanda ok">✓ Contoh benar</b> : g.tanda === 'NO' ? <b className="ws-tanda no">✕ Jangan ditiru</b> : null
  if (!kelola) return (ikon || g.catatan) ? <span className="ws-gaya-cap">{ikon}{g.catatan && <span>{g.catatan}</span>}</span> : null
  return (
    <span className="ws-gaya-cap">
      <select value={g.tanda ?? ''} onChange={e => ubah(g.id, { tanda: e.target.value || null })} aria-label="Tanda contoh"><option value="">Tanpa tanda</option><option value="OK">✓ Contoh benar</option><option value="NO">✕ Jangan ditiru</option></select>
      <input value={cat} onChange={e => setCat(e.target.value)} onBlur={() => { if (cat !== (g.catatan ?? '')) ubah(g.id, { catatan: cat }) }} maxLength={300} placeholder="Keterangan" aria-label="Keterangan" />
    </span>
  )
}
// Pratinjau gambar draf PDF (sebelum disimpan)
function GambarDraf({ src, alt }) {
  const [u, setU] = useState(null)
  useEffect(() => { let hidup = true, url = null; fetch(src, { headers: { Authorization: `Bearer ${ambilToken()}` }, credentials: 'include' }).then(r => (r.ok ? r.blob() : null)).then(b => { if (b && hidup) { url = URL.createObjectURL(b); setU(url) } }).catch(() => {}); return () => { hidup = false; if (url) URL.revokeObjectURL(url) } }, [src])
  return <span className="ws-gaya-gambar">{u ? <img src={u} alt={alt} /> : null}</span>
}
function BukaPdf({ g }) {
  const [sibuk, setSibuk] = useState(false)
  return <button type="button" className="btn kecil" disabled={sibuk} onClick={async () => { setSibuk(true); try { const x = await api(`/api/circle/ws/gaya-gambar/${g.id}/tautan`, { method: 'POST' }); window.open(x.url, '_blank', 'noopener') } catch { /* abaikan */ } finally { setSibuk(false) } }}>📄 {g.nama}</button>
}
// 29 Des 2026 (Kepala Circle): guidelines dari PDF — teks dan gambar dibaca website, dicek dulu, lalu disimpan
function DariPdf({ studioId, niche, judulNiche, tutup, selesai }) {
  const [d, setD] = useState(null), [mode, setMode] = useState('pecah'), [tanda, setTanda] = useState({}), [progres, setProgres] = useState(null), [galat, setGalat] = useState(''), [sibuk, setSibuk] = useState(false)
  const pilih = useRef(null)
  const kirim = (f) => {
    if (!f) return
    if (f.size > 20 * 1024 * 1024) { setGalat('PDF maksimal 20 MB'); return }
    setGalat(''); setProgres(0)
    const fd = new FormData(); fd.append('studioId', studioId); fd.append('niche', niche); fd.append('berkas', f)
    const x = new XMLHttpRequest(); x.open('POST', '/api/circle/ws/gaya/pdf'); x.withCredentials = true; x.setRequestHeader('Authorization', `Bearer ${ambilToken()}`)
    x.upload.onprogress = (e) => { if (e.lengthComputable) setProgres(Math.round((e.loaded / e.total) * 100)) }
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText) } catch { /* abaikan */ } setProgres(null); if (x.status < 300 && j.success !== false) setD(j.data); else setGalat(j.message || 'Gagal membaca PDF') }
    x.onerror = () => { setProgres(null); setGalat('Koneksi terputus saat mengunggah') }
    x.send(fd)
  }
  const batal = async () => { if (d) await api(`/api/circle/ws/gaya/pdf/${d.draf}`, { method: 'DELETE' }).catch(() => {}); tutup() }
  const simpan = async () => { setSibuk(true); setGalat(''); try { await api(`/api/circle/ws/gaya/pdf/${d.draf}/simpan`, { method: 'POST', body: { mode, tanda } }); selesai() } catch (e) { setGalat(e.message) } finally { setSibuk(false) } }
  const jmlGambar = d ? d.bagian.reduce((n, b) => n + b.gambar.length, 0) : 0
  const daftar = !d ? [] : mode === 'satu' || !d.bagian.length ? [{ judul: d.judul, isi: d.bagian.map(b => [b.judul, b.isi].filter(Boolean).join('\n')).join('\n\n'), gambar: d.bagian.flatMap((b, bi) => b.gambar.map((g, gi) => ({ ...g, bi, gi }))) }] : d.bagian.map((b, bi) => ({ ...b, judul: b.judul || d.judul, gambar: b.gambar.map((g, gi) => ({ ...g, bi, gi })) }))
  return (
    <div className="panel" style={{ marginBottom: 14 }}>
      <h3 className="ws-h0">＋ Dari PDF ke {judulNiche}</h3>
      {galat && <div className="galat" style={{ marginBottom: 8 }}>{galat}</div>}
      {!d ? <>
        <div className="ws-kotak kecil" style={{ textAlign: 'center', padding: 20, border: '1.5px dashed var(--border)' }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); kirim(e.dataTransfer.files?.[0]) }}>
          <div style={{ fontSize: 30 }}>📄</div>
          <p style={{ margin: '4px 0 8px' }}><b>Tarik PDF ke sini</b> atau</p>
          <button type="button" className="btn utama" disabled={progres !== null} onClick={() => pilih.current?.click()}>{progres !== null ? (progres < 100 ? `Mengunggah… ${progres}%` : 'Membaca PDF…') : 'Pilih file PDF'}</button>
          <input ref={pilih} type="file" accept="application/pdf,.pdf" hidden onChange={e => { kirim(e.target.files?.[0]); e.target.value = '' }} />
          <p className="redup kecil" style={{ margin: '8px 0 0' }}>Maks 20 MB. Dari Google Docs pakai File → Download → PDF (hasil "Print → Save as PDF" sering tanpa gambar).</p>
        </div>
        <div className="modal-aksi"><button type="button" className="btn" onClick={tutup}>Batal</button></div>
      </> : <>
        <p style={{ margin: '0 0 4px' }}>📄 <b>{d.nama}</b> <span className="redup kecil">· {(d.ukuran / 1048576).toFixed(1).replace('.', ',')} MB</span></p>
        <p className="redup kecil" style={{ marginTop: 0 }}>{!d.dukung ? 'Server belum bisa membaca PDF. PDF tetap tersimpan sebagai lampiran.' : `Terbaca: ${d.bagian.length} judul, ${jmlGambar} gambar.`}</p>
        {d.bagian.length > 1 && <div className="baris" style={{ gap: 6, marginBottom: 8 }}><button type="button" className={'btn kecil' + (mode === 'pecah' ? ' utama' : '')} onClick={() => setMode('pecah')}>Pecah per judul ({d.bagian.length} bagian)</button><button type="button" className={'btn kecil' + (mode === 'satu' ? ' utama' : '')} onClick={() => setMode('satu')}>Jadi 1 bagian</button></div>}
        <h4 className="ws-h">Hasil (cek dulu sebelum disimpan)</h4>
        {daftar.map((b, i) => (
          <div key={i} className="ws-kotak" style={{ marginBottom: 8 }}>
            <b>{b.judul || '(tanpa judul)'}</b>
            {b.isi && <div className="ws-teks kecil" style={{ marginTop: 4, maxHeight: 180, overflow: 'auto' }}>{b.isi}</div>}
            {b.gambar.length > 0 && <div className="ws-gaya-galeri" style={{ marginTop: 6 }}>{b.gambar.map(g => { const k = `${g.bi}-${g.gi}`, t = tanda[k]; return (
              <span key={k} className={'ws-gaya-item' + (t ? ' ' + t.toLowerCase() : '')}>
                <GambarDraf src={`/api/circle/ws/gaya/pdf/${d.draf}/gambar/${g.bi}/${g.gi}`} alt={g.catatan || 'Gambar dari PDF'} />
                <span className="ws-gaya-cap">{g.catatan && <span>{g.catatan}</span>}<span className="baris" style={{ gap: 4 }}><button type="button" className={'btn kecil' + (t === 'OK' ? ' utama' : '')} aria-pressed={t === 'OK'} onClick={() => setTanda({ ...tanda, [k]: t === 'OK' ? null : 'OK' })}>✓ Benar</button><button type="button" className={'btn kecil' + (t === 'NO' ? ' merah' : '')} aria-pressed={t === 'NO'} onClick={() => setTanda({ ...tanda, [k]: t === 'NO' ? null : 'NO' })}>✕ Jangan</button></span></span>
              </span>) })}</div>}
          </div>
        ))}
        <p className="redup kecil">File PDF aslinya ikut disimpan dan bisa dibuka dari bagian {mode === 'satu' || d.bagian.length <= 1 ? 'itu' : 'pertama'}.</p>
        <div className="modal-aksi"><button type="button" className="btn" disabled={sibuk} onClick={batal}>Batal</button><button type="button" className="btn utama" disabled={sibuk} onClick={simpan}>{sibuk ? 'Menyimpan…' : `Simpan ke ${judulNiche}`}</button></div>
      </>}
    </div>
  )
}
export function Gaya({ studioId }) {
  const [d, setD] = useState(null), [galat, setGalat] = useState(''), [form, setForm] = useState(null), [sibuk, setSibuk] = useState(false), [tab, setTab] = useState(null), [aturN, setAturN] = useState(null), [progres, setProgres] = useState(null), [pdf, setPdf] = useState(false)
  const pilih = useRef({})
  const muat = useCallback(() => api(`/api/circle/ws/gaya?studioId=${studioId}`).then(setD).catch(e => setGalat(e.message)), [studioId])
  useEffect(() => { muat() }, [muat])
  const jalan = async (fn) => { setSibuk(true); setGalat(''); try { await fn(); await muat() } catch (er) { setGalat(er.message) } finally { setSibuk(false) } }
  const kirimBerkas = (id, files) => new Promise((ok, gagal) => {
    const fd = new FormData(); for (const f of files) fd.append('gambar', f)
    const x = new XMLHttpRequest(); x.open('POST', `/api/circle/ws/gaya/${id}/gambar`); x.withCredentials = true; x.setRequestHeader('Authorization', `Bearer ${ambilToken()}`)
    x.upload.onprogress = (e) => { if (e.lengthComputable) setProgres(Math.round((e.loaded / e.total) * 100)) }
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText) } catch { /* abaikan */ } if (x.status >= 200 && x.status < 300 && j.success !== false) ok(); else gagal(new Error(j.message || 'Gagal mengunggah')) }
    x.onerror = () => gagal(new Error('Koneksi terputus saat mengunggah'))
    x.send(fd)
  })
  const unggah = (id, files, jenis) => jalan(async () => {
    const daftar = [...files]
    if (jenis === 'video') {
      for (const f of daftar) {
        if (f.size > MAKS_VIDEO_GUIDE) throw new Error(`${f.name}: maksimal 500 MB`)
        const r = await resolusiVideo(f)
        if (!r) throw new Error(`${f.name}: video tidak bisa dibaca. Pakai MP4 (H.264).`)
        if (Math.min(r[0], r[1]) > 720) throw new Error(`${f.name} berukuran ${r[0]}×${r[1]}. Export ulang videonya ke 720p dulu, lalu unggah lagi.`)
      }
    }
    setProgres(0)
    try { await kirimBerkas(id, daftar) } finally { setProgres(null) }
  })
  const ubahMedia = (id, body) => jalan(() => api(`/api/circle/ws/gaya-gambar/${id}`, { method: 'PUT', body }))
  if (!d) return <div className={galat ? 'galat' : 'redup'}>{galat || 'Memuat…'}</div>
  const niche = tab && d.niche.includes(tab) ? tab : d.niche[0]
  const bagian = d.bagian.filter(b => b.niche === niche)
  const musikN = niche === 'MUSIK', kata = { MUSIK: 'producer', '3D': 'modeler', ANIMASI: 'animator' }[niche] ?? 'illustrator'
  return (
    <div className="ws">
      {d.niche.length > 1 && <div className="ws-tab-niche" role="tablist">{d.niche.map(n => <button key={n} type="button" role="tab" aria-selected={n === niche} className={n === niche ? 'on' : ''} onClick={() => { setTab(n); setForm(null); setPdf(false) }}>{LABEL_NICHE[n]} · {d.judulNiche[n]}</button>)}</div>}
      <p className="sub" style={{ marginTop: 0 }}><b>{d.judulNiche[niche]}</b>. {d.kelola ? 'Kamu bisa mengubah panduan ini.' : `Hanya admin dan koordinator yang bisa mengubah, ${kata} membaca saja.`}
        {d.kelola && <button type="button" className="btn kecil" style={{ marginLeft: 8 }} onClick={() => setAturN(aturN ? null : [...d.niche])}>⚙ Niche studio</button>}</p>
      {aturN && (
        <div className="panel" style={{ marginBottom: 12 }}>
          <h3 className="ws-h0">Niche studio</h3>
          <p className="redup kecil" style={{ marginTop: 0 }}>Tiap niche punya guidelines sendiri. Isi niche yang dimatikan tidak dihapus, hanya disembunyikan.</p>
          {Object.keys(LABEL_NICHE).map(n => <label key={n} className="ws-baris kecil"><input type="checkbox" checked={aturN.includes(n)} onChange={e => setAturN(e.target.checked ? [...aturN, n] : aturN.filter(x => x !== n))} /> {LABEL_NICHE[n]} · {d.judulNiche[n]}</label>)}
          <div className="modal-aksi"><button type="button" className="btn" onClick={() => setAturN(null)}>Batal</button><button type="button" className="btn utama" disabled={sibuk || !aturN.length} onClick={() => jalan(async () => { await api('/api/circle/ws/niche', { method: 'PUT', body: { studioId, niche: Object.keys(LABEL_NICHE).filter(n => aturN.includes(n)) } }); setAturN(null) })}>Simpan</button></div>
        </div>
      )}
      {galat && <div className="galat" style={{ marginBottom: 8 }}>{galat}</div>}
      {progres !== null && <div className="ws-kotak kuning kecil" style={{ marginBottom: 8 }}>Mengunggah… {progres}%. Jangan tutup halaman ini.</div>}
      {d.kelola && !form && !pdf && <div className="baris" style={{ gap: 6, marginBottom: 12 }}><button type="button" className="btn utama" onClick={() => setForm({ judul: '', isi: '' })}>+ Tambah bagian</button><button type="button" className="btn" onClick={() => setPdf(true)}>＋ Dari PDF</button></div>}
      {pdf && <DariPdf key={niche} studioId={studioId} niche={niche} judulNiche={d.judulNiche[niche]} tutup={() => setPdf(false)} selesai={() => { setPdf(false); muat() }} />}
      {form && (
        <form className="panel" style={{ marginBottom: 14 }} onSubmit={e => { e.preventDefault(); jalan(async () => { if (form.id) await api(`/api/circle/ws/gaya/${form.id}`, { method: 'PUT', body: form }); else await api('/api/circle/ws/gaya', { method: 'POST', body: { ...form, studioId, niche } }); setForm(null) }) }}>
          <h3 className="ws-h0">{form.id ? 'Ubah bagian' : `Bagian baru di ${d.judulNiche[niche]}`}</h3>
          <label>Judul<input value={form.judul} onChange={e => setForm({ ...form, judul: e.target.value })} required maxLength={160} placeholder={{ MUSIK: 'Contoh: Format export', '3D': 'Contoh: Topologi & poly count', ANIMASI: 'Contoh: Timing & keyframe' }[niche] ?? 'Contoh: Proporsi wajah'} /></label>
          <label>Isi panduan<textarea rows={6} value={form.isi ?? ''} onChange={e => setForm({ ...form, isi: e.target.value })} maxLength={8000} /></label>
          <div className="modal-aksi"><button type="button" className="btn" onClick={() => setForm(null)}>Batal</button><button className="btn utama" disabled={sibuk}>Simpan</button></div>
        </form>
      )}
      {!bagian.length ? <div className="panel redup">Belum ada panduan {d.judulNiche[niche]}.{d.kelola ? ' Klik + Tambah bagian untuk mulai.' : ''}</div> : (
        <div className="ws-gaya">
          {bagian.map(b => {
            const berkas = b.gambar.filter(g => g.adaBerkas), gambar = berkas.filter(g => !g.mime || g.mime.startsWith('image/')), pdfB = berkas.filter(g => g.mime === 'application/pdf'), audio = berkas.filter(g => g.mime?.startsWith('audio/')), video = berkas.filter(g => g.mime?.startsWith('video/'))
            const hapus = (g) => d.kelola && <button type="button" className="ws-hapus" aria-label={`Hapus ${g.nama}`} onClick={() => { if (window.confirm(`Hapus ${g.nama}?`)) jalan(() => api(`/api/circle/ws/gaya-gambar/${g.id}`, { method: 'DELETE' })) }}>×</button>
            return (
            <div key={b.id} className="panel">
              <div className="baris" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}><h3 className="ws-h0" style={{ margin: 0 }}>{b.judul}</h3>
                {d.kelola && <span className="baris" style={{ gap: 4, flexWrap: 'nowrap' }}><button type="button" className="ws-ikon-btn" title="Ubah" aria-label={`Ubah ${b.judul}`} onClick={() => setForm({ id: b.id, judul: b.judul, isi: b.isi ?? '' })}>✎</button><button type="button" className="ws-ikon-btn" title="Hapus" aria-label={`Hapus ${b.judul}`} disabled={sibuk} onClick={() => { if (window.confirm(`Hapus bagian "${b.judul}"?`)) jalan(() => api(`/api/circle/ws/gaya/${b.id}`, { method: 'DELETE' })) }}>×</button></span>}</div>
              {b.isi && <div className="ws-teks" style={{ marginTop: 6 }}>{bersihMd(b.isi)}</div>}
              {gambar.length > 0 && <><h4 className="ws-h">Gambar contoh</h4><div className="ws-gaya-galeri">{gambar.map(g => <span key={g.id} className={'ws-gaya-item' + (g.tanda ? ' ' + g.tanda.toLowerCase() : '')} style={{ position: 'relative' }}><GambarGaya id={g.id} alt={g.catatan || g.nama} />{hapus(g)}<TandaMedia g={g} kelola={d.kelola} ubah={ubahMedia} /></span>)}</div></>}
              {audio.length > 0 && <><h4 className="ws-h">Contoh suara</h4>{audio.map(g => <div key={g.id} className={'ws-gaya-audio' + (g.tanda ? ' ' + g.tanda.toLowerCase() : '')} style={{ position: 'relative' }}><MediaGaya g={g} />{hapus(g)}<TandaMedia g={g} kelola={d.kelola} ubah={ubahMedia} /></div>)}</>}
              {video.length > 0 && <><h4 className="ws-h">Video guide</h4>{video.map(g => <div key={g.id} className="ws-gaya-vid" style={{ position: 'relative' }}><MediaGaya g={g} />{hapus(g)}<TandaMedia g={g} kelola={d.kelola} ubah={ubahMedia} /></div>)}</>}
              {pdfB.length > 0 && <div className="baris" style={{ gap: 6, marginTop: 8 }}><span className="redup kecil">Sumber:</span>{pdfB.map(g => <span key={g.id} style={{ position: 'relative' }}><BukaPdf g={g} />{hapus(g)}</span>)}</div>}
              {b.gambar.some(g => !g.adaBerkas) && <p className="redup kecil" style={{ margin: '6px 0 0' }}>{b.gambar.filter(g => !g.adaBerkas).map((g, i) => <span key={g.id}>{i > 0 && ' · '}<a href={g.url} target="_blank" rel="noopener noreferrer">{g.nama}</a></span>)}</p>}
              {d.kelola && <div className="baris" style={{ gap: 6, marginTop: 8 }}>
                <button type="button" className="btn kecil" disabled={sibuk} onClick={() => pilih.current[b.id + 'g']?.click()}>＋ Gambar contoh</button>
                {musikN && <button type="button" className="btn kecil" disabled={sibuk} onClick={() => pilih.current[b.id + 'a']?.click()}>＋ Contoh suara</button>}
                <button type="button" className="btn kecil" disabled={sibuk} onClick={() => pilih.current[b.id + 'v']?.click()}>＋ Video guide</button>
                <input ref={el => { pilih.current[b.id + 'g'] = el }} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={e => { unggah(b.id, e.target.files, 'gambar'); e.target.value = '' }} />
                <input ref={el => { pilih.current[b.id + 'a'] = el }} type="file" accept="audio/mpeg,audio/wav,.mp3,.wav" multiple hidden onChange={e => { unggah(b.id, e.target.files, 'audio'); e.target.value = '' }} />
                <input ref={el => { pilih.current[b.id + 'v'] = el }} type="file" accept="video/mp4" hidden onChange={e => { unggah(b.id, e.target.files, 'video'); e.target.value = '' }} />
                <span className="redup kecil">Gambar maks 20 MB{musikN ? ', suara MP3/WAV maks 50 MB' : ''}, video MP4 maks 500 MB dan 720p</span>
              </div>}
              <p className="redup kecil" style={{ margin: '6px 0 0' }}>Diubah {b.olehNama ?? ''} · {tglPendek(b.updatedAt)}</p>
            </div>)
          })}
        </div>
      )}
    </div>
  )
}

// ── Kabar card di Beranda ────────────────────────────────────────────────────────────────────────────────────────
const LABEL_KABAR = { BARU: ['Card baru', 'biru'], REVISI: ['Revisi', 'merah'], NOTES: ['Notes baru', 'kuning'], BRIEF: ['Brief diubah', 'kuning'], APPROVE: ['Approve', 'hijau'], JADWAL: ['Timeline', 'biru'], KIRIM: ['Dikirim', 'kuning'], DONE: ['Done', 'hijau'], MULAI: ['Mulai', 'abu'] }
export function KabarCard({ studioId, buka }) {
  const [d, setD] = useState(null)
  const kunci = `ws-kabar-dilihat:${studioId}`
  const [dilihat] = useState(() => { try { return Number(localStorage.getItem(kunci)) || 0 } catch { return 0 } })
  useEffect(() => { api(`/api/circle/ws/kabar?studioId=${studioId}`).then(x => { setD(x); try { localStorage.setItem(kunci, String(Date.now())) } catch { /* abaikan */ } }).catch(() => {}) }, [studioId, kunci])
  if (!d?.aktif) return null
  const baru = d.kabar.filter(k => new Date(k.waktu).getTime() > dilihat).length
  return (
    <div className="panel ws" style={{ marginBottom: 12 }}>
      <div className="baris" style={{ justifyContent: 'space-between' }}><h3 className="ws-h0" style={{ margin: 0 }}>Kabar card</h3>{baru > 0 && <span className="ws-p merah">{baru} baru</span>}</div>
      <NotifPush />
      {!d.kabar.length ? <p className="redup kecil" style={{ marginBottom: 0 }}>Belum ada kabar 7 hari terakhir.</p> : (
        <div className="ws-kabar">
          {d.kabar.slice(0, 8).map(k => {
            const [l, w] = LABEL_KABAR[k.jenis] ?? ['Kabar', 'abu']
            return (
              <button key={k.id} type="button" className={new Date(k.waktu).getTime() > dilihat ? 'baru' : ''} onClick={() => buka(k.kartuId)}>
                <span className={'ws-p ' + w}>{l}</span>
                <span className="ws-kabar-isi"><b>{k.judul}</b> · {k.teks}{k.oleh ? ` (${k.oleh})` : ''}</span>
                <small className="redup">{new Date(k.waktu).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
export const bukaCard = (id, setTab) => { mintaBuka(id); setTab('ws') }

// ── Halaman publik (tanpa login) ─────────────────────────────────────────────────────────────────────────────────
export function Publik() {
  const [, jenis, kode] = window.location.pathname.split('/')
  return <div className="ws-publik">{jenis === 'order' ? <FormPublik kode={kode} /> : jenis === 'freelance' ? <FreelancePublik token={kode} /> : <PantauPublik kode={kode} />}</div>
}
function FormPublik({ kode }) {
  const [studio, setStudio] = useState(null), [galat, setGalat] = useState(''), [kirim, setKirim] = useState(false), [hasil, setHasil] = useState(null), [files, setFiles] = useState([]), [harga, setHarga] = useState(''), [persen, setPersen] = useState(null)
  useEffect(() => { fetch(`/api/circle/ws/publik/form/${encodeURIComponent(kode ?? '')}`).then(r => r.json()).then(j => (j.success ? setStudio(j.data.studio) : setGalat(j.message))).catch(() => setGalat('Form tidak bisa dibuka')) }, [kode])
  const submit = async (e) => {
    e.preventDefault(); setKirim(true); setGalat('')
    const fd = new FormData(e.currentTarget); fd.delete('gambar'); for (const f of files) fd.append('gambar', f)
    const pdf = fd.get('briefPdf')
    if (!(pdf instanceof File) || !pdf.size) fd.delete('briefPdf')
    else if (pdf.size > 20 * 1024 * 1024) { setGalat('PDF brief maksimal 20 MB.'); setKirim(false); return }
    if (!String(fd.get('brief') ?? '').trim() && !fd.has('briefPdf')) { setGalat('Isi detail brief atau lampirkan PDF brief.'); setKirim(false); return }
    const sumber = fd.get('sumber'); if (!(sumber instanceof File) || !sumber.size) fd.delete('sumber')
    else if (sumber.size > MAKS_SUMBER_MB * 1024 * 1024) { setGalat(`Source file maksimal ${MAKS_SUMBER_MB} MB. Kirim link Google Drive di kolom link referensi.`); setKirim(false); return }
    try {
      setPersen(0)
      const s = fd.get('sumber')
      if (s instanceof File) { // source file dikirim per potongan paralel dulu, form menyusul dengan tokennya
        fd.delete('sumber')
        const token = await unggahPotong(s, async () => { const r = await fetch(`/api/circle/ws/publik/potong/${encodeURIComponent(kode)}/mulai`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nama: s.name, ukuran: s.size }) }); const j = await r.json().catch(() => ({})); if (!r.ok || j.success === false) throw new Error(j.message || 'Gagal memulai unggah'); return j.data }, p => setPersen(Math.round(p * 0.95)))
        fd.append('sumberToken', token)
      }
      const d = await kirimDenganProgres(`/api/circle/ws/publik/form/${encodeURIComponent(kode)}`, fd, p => setPersen(prev => Math.max(prev ?? 0, s instanceof File ? 95 + Math.round(p * 0.05) : p)))
      setHasil(d.kodePantau)
    } catch (er) { setGalat(er.message) } finally { setKirim(false); setPersen(null) }
  }
  if (hasil) {
    const link = `${window.location.origin}/pantau/${hasil}`
    return <div className="panel"><h2>Order terkirim ✓</h2><p>Terima kasih. Admin {studio} akan mengecek order-mu. Simpan link ini untuk memantau progresnya:</p><p><a href={link}>{link}</a></p><button type="button" className="btn kecil" onClick={() => salin(link)}>Salin link pantau</button></div>
  }
  if (!studio) return <div className={galat ? 'galat' : 'redup'}>{galat || 'Memuat…'}</div>
  return (
    <form className="panel" onSubmit={submit}>
      <h2 style={{ marginTop: 0 }}>Form Order PH · {studio}</h2>
      <p className="redup kecil">Isi brief pekerjaan yang ingin kamu lempar ke {studio}. Setelah dikirim, kamu mendapat link untuk memantau progres.</p>
      {galat && <div className="galat">{galat}</div>}
      <div className="dua">
        <label>Dari circle<input name="circle" maxLength={120} placeholder="Nama circle" /></label>
        <label>Dari studio *<input name="studio" required maxLength={120} placeholder="Nama studio" /></label>
        <label>Nama PIC *<input name="pic" required maxLength={120} /></label>
        <label>Kontak (WhatsApp atau Discord) *<input name="kontak" required maxLength={160} /></label>
        <label>Jenis pekerjaan<input name="jenis" maxLength={80} placeholder="Contoh: VTuber Model" /></label>
        <label>Deadline yang diinginkan<input name="deadline" type="date" /></label>
        <label>Harga (Rp) *<input name="harga" required inputMode="numeric" value={harga} onChange={e => { const n = e.target.value.replace(/\D/g, '').slice(0, 10); setHarga(n ? Number(n).toLocaleString('id-ID') : '') }} placeholder="Contoh: 1.500.000" /></label>
      </div>
      <label>Brief (PDF, maks 20 MB)<input name="briefPdf" type="file" accept="application/pdf,.pdf" /></label>
      <label>Detail brief {"(wajib kalau tidak ada PDF)"}<textarea name="brief" rows={5} maxLength={6000} placeholder="Apa yang harus digambar, gaya, jumlah ekspresi, kegunaan, dll. Kalau sudah ada PDF brief, boleh dikosongkan." /></label>
      <label>Size artboard (opsional)<input name="size" maxLength={200} placeholder="Contoh: 4000 × 6000 px" /></label>
      <label>Gambar referensi (JPG, PNG, WebP, maks 20 MB, maks 6 gambar)<input name="gambar" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={e => setFiles([...e.target.files].filter(f => f.size <= 20 * 1024 * 1024).slice(0, 6))} /></label>
      <label>Source file (opsional: PSD, CLIP, ZIP, maks {MAKS_SUMBER_MB} MB)<input name="sumber" type="file" accept={EKST_SUMBER} /></label>
      <label>Link referensi tambahan (opsional, mis. Pinterest atau Google Drive, pisahkan dengan spasi)<input name="linkRef" maxLength={2000} placeholder="https://…" /></label>
      {persen != null && <div className="ws-progres" role="progressbar" aria-valuenow={persen} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${persen}%` }} /></div>}
      <button className="btn utama" disabled={kirim}>{kirim ? (persen != null && persen < 100 ? `Mengunggah… ${persen}%` : 'Mengirim…') : 'Kirim order'}</button>
    </form>
  )
}
function PantauPublik({ kode }) {
  const [d, setD] = useState(null), [galat, setGalat] = useState('')
  useEffect(() => { fetch(`/api/circle/ws/publik/pantau/${encodeURIComponent(kode ?? '')}`).then(r => r.json()).then(j => { if (j.success) pakaiAlur(j.data.alur); return j.success ? setD(j.data) : setGalat(j.message) }).catch(() => setGalat('Link pantau tidak bisa dibuka')) }, [kode])
  if (!d) return <div className={galat ? 'galat' : 'redup'}>{galat || 'Memuat…'}</div>
  const tahap = d.tahap === 'TUNGGU' || d.tahap === 'REVISI' ? d.tahapKerja : d.tahap === 'APPROVED' ? 'DONE' : d.tahap
  const URUT_PUBLIK = ['TODO', ...TAHAP_KERJA, 'DONE']
  const pos = URUT_PUBLIK.indexOf(tahap)
  return (
    <div className="panel">
      <p className="redup kecil" style={{ margin: 0 }}>Status order PH di {d.studio}</p>
      <h2 style={{ margin: '4px 0 10px' }}>{d.judul}</h2>
      {d.perluDicek ? <div className="ws-kotak kuning">Order sudah diterima dan sedang dicek admin.</div> : (
        <>
          <div className="ws-track" aria-label="Kemajuan">{URUT_PUBLIK.map((t, i) => <i key={t} className={i < pos ? 'ok' : i === pos ? 'kini' : ''} />)}</div>
          <div className="redup kecil">{URUT_PUBLIK.map((t, i) => <span key={t}>{i > 0 && ' · '}{i === pos ? <b>{t === 'TODO' ? 'Antre' : NAMA_TAHAP[t]} (sekarang)</b> : t === 'TODO' ? 'Antre' : NAMA_TAHAP[t]}</span>)}</div>
        </>
      )}
      <div className="ws-angka" style={{ marginTop: 12 }}>
        <div><span className="redup">Status</span><b>{d.perluDicek ? 'Dicek admin' : tahap === 'TODO' ? 'Antre' : NAMA_TAHAP[tahap]}</b></div>
        <div><span className="redup">Deadline</span><b>{tglPendek(d.deadline)}</b></div>
        {d.antrean != null && <div><span className="redup">Antrean illustrator</span><b>{d.antrean} order</b></div>}
      </div>
      {d.gambar && <div style={{ marginTop: 12 }}><b className="kecil">Progres terakhir · {NAMA_TAHAP[d.gambar.tahap]} · {tglPendek(d.gambar.waktu)}</b><img className="ws-pantau-img" src={`/api/circle/ws/publik/pantau/${encodeURIComponent(kode)}/gambar`} alt="Progres terakhir" /></div>}
      <p className="redup kecil" style={{ marginBottom: 0 }}>Halaman ini hanya menampilkan status dan gambar terakhir yang sudah di-approve.</p>
    </div>
  )
}

// ── Panduan Produksi (23 Des 2026): server memilih isi sesuai peran (admin/koordinator atau illustrator) ─────────────
function sebaris(t) { // **tebal** saja
  return t.split(/(\*\*[^*]+\*\*)/g).map((x, i) => x.startsWith('**') && x.endsWith('**') ? <b key={i}>{x.slice(2, -2)}</b> : x)
}
function MdRingan({ md }) {
  const baris = md.replace(/\r/g, '').split('\n'), out = []
  for (let i = 0; i < baris.length;) {
    const b = baris[i]
    if (!b.trim()) { i++; continue }
    if (b.startsWith('# ')) { out.push(<h2 key={i} style={{ marginTop: 0 }}>{sebaris(b.slice(2))}</h2>); i++; continue }
    if (b.startsWith('## ')) { out.push(<h3 key={i}>{sebaris(b.slice(3))}</h3>); i++; continue }
    if (b.startsWith('|')) {
      const t = []; while (i < baris.length && baris[i].startsWith('|')) t.push(baris[i++])
      const sel = (r) => r.replace(/^\||\|$/g, '').split('|').map(x => x.trim())
      const [kepala, , ...isi] = t
      out.push(<div key={'t' + i} className="tabel-wrap"><table className="tabel"><thead><tr>{sel(kepala).map((c, j) => <th key={j}>{sebaris(c)}</th>)}</tr></thead><tbody>{isi.map((r, j) => <tr key={j}>{sel(r).map((c, k) => <td key={k}>{sebaris(c)}</td>)}</tr>)}</tbody></table></div>); continue
    }
    if (/^(\d+\.|-) /.test(b)) {
      const urut = /^\d+\./.test(b), l = []
      while (i < baris.length && /^(\d+\.|-) /.test(baris[i])) l.push(baris[i++].replace(/^(\d+\.|-) /, ''))
      const El = urut ? 'ol' : 'ul'
      out.push(<El key={'l' + i} className="pd-daftar">{l.map((x, j) => <li key={j}>{sebaris(x)}</li>)}</El>); continue
    }
    out.push(<p key={i}>{sebaris(b)}</p>); i++
  }
  return out
}
// Panduan di dalam tiap menu Produksi (23 Des 2026). Server memilih isi sesuai peran; satu kali ambil per studio.
const cachePanduan = new Map()
function ambilPanduan(studioId) {
  if (!cachePanduan.has(studioId)) cachePanduan.set(studioId, api(`/api/circle/ws/panduan?studioId=${studioId}`).catch(e => { cachePanduan.delete(studioId); throw e }))
  return cachePanduan.get(studioId)
}
function potongBagian(md, judul) {
  const b = md.replace(/\r/g, '').split('\n'), i = b.findIndex(x => x.trim() === `## ${judul}`)
  if (i < 0) return ''
  let j = i + 1; while (j < b.length && !b[j].startsWith('## ')) j++
  return b.slice(i + 1, j).join('\n').trim()
}
export function PanduanTab({ studioId, bagian }) {
  const [md, setMd] = useState('')
  const kunci = `panduan-tutup:${bagian}`
  const [buka, setBuka] = useState(() => { try { return localStorage.getItem(kunci) !== '1' } catch { return true } })
  useEffect(() => { ambilPanduan(studioId).then(d => setMd([potongBagian(d.md, bagian), bagian === 'Workspace' ? (potongBagian(d.md, 'Hal yang perlu diingat') || potongBagian(d.md, 'Tips')) : ''].filter(Boolean).join('\n\n**Perlu diingat**\n\n'))).catch(() => {}) }, [studioId, bagian])
  if (!md) return null
  return (
    <details className="panduan-tab" open={buka} onToggle={e => { const o = e.currentTarget.open; setBuka(o); try { localStorage.setItem(kunci, o ? '0' : '1') } catch { /* abaikan */ } }}>
      <summary>📖 Cara pakai {bagian}</summary>
      <div className="panduan-ws"><MdRingan md={md} /></div>
    </details>
  )
}
export function PanduanWs({ studioId }) {
  const [d, setD] = useState(null), [galat, setGalat] = useState('')
  useEffect(() => { api(`/api/circle/ws/panduan?studioId=${studioId}`).then(setD).catch(e => setGalat(e.message)) }, [studioId])
  if (galat) return <div className="panel"><p className="merah">{galat}</p></div>
  if (!d) return <div className="panel"><p className="redup">Memuat panduan…</p></div>
  return <div className="panel panduan-ws"><MdRingan md={d.md} /></div>
}

// INVOICE PH PER STUDIO (26 Des 2026): satu invoice untuk semua order PH yang sudah Done dan belum ditagih, per studio pelempar.
function InvoicePhStudio({ studioId }) {
  const [d, setD] = useState(null), [galat, setGalat] = useState(''), [ket, setKet] = useState(''), [pilih, setPilih] = useState({}), [sibuk, setSibuk] = useState(''), [atur, setAtur] = useState(false), [manual, setManual] = useState(false)
  const muat = useCallback(() => api(`/api/circle/tagihan/ph?studioId=${studioId}`).then(x => { setD(x); setPilih(Object.fromEntries(x.grup.map(g => [g.pelempar, new Set(g.order.filter(o => o.tahap === 'DONE').map(o => o.id))]))) }).catch(e => setGalat(e.message)), [studioId])
  useEffect(() => { muat() }, [muat])
  const cetak = async (kunci, jalan) => {
    setSibuk(kunci); setGalat(''); setKet('')
    const w = window.open('', '_blank')
    try { const t = await jalan(); cetakInvoice(t, w); return t } catch (e) { w?.close(); setGalat(e.message) } finally { setSibuk('') }
  }
  const buat = async (g) => {
    const ids = g.order.map(o => o.id).filter(id => pilih[g.pelempar]?.has(id))
    if (!ids.length) { setGalat('Centang minimal satu order'); return }
    const t = await cetak(g.pelempar, () => api('/api/circle/tagihan/ph', { method: 'POST', body: { studioId, pelempar: g.pelempar, orderIds: ids } }))
    if (t) { setKet(`Invoice ${t.nomor} untuk ${g.pelempar} dibuat.`); muat() }
  }
  const centang = (g, id, on) => setPilih(p => { const n = new Set(p[g.pelempar]); if (on) n.add(id); else n.delete(id); return { ...p, [g.pelempar]: n } })
  if (!d) return <div className="panel" style={{ marginTop: 14 }}><h3 className="ws-h0">Invoice PH</h3><div className={galat ? 'galat' : 'redup kecil'}>{galat || 'Memuat…'}</div></div>
  return (
    <div className="panel" style={{ marginTop: 14 }}>
      <div className="baris" style={{ justifyContent: 'space-between', alignItems: 'center' }}><h3 className="ws-h0" style={{ margin: 0 }}>Invoice PH</h3><span className="baris" style={{ gap: 8 }}><button type="button" className="btn kecil" onClick={() => setManual(v => !v)}>＋ Invoice manual</button><button type="button" className="btn kecil" onClick={() => setAtur(v => !v)}>Nama & rekening di invoice</button></span></div>
      <p className="redup kecil">Satu invoice per studio pelempar. Order yang sudah Done otomatis tercentang, order yang masih dikerjakan bisa dicentang sendiri. Order yang sudah masuk invoice tidak ikut lagi.</p>
      {atur && <div style={{ marginBottom: 10 }}><Penerbit studioId={studioId} onTutup={() => setAtur(false)} /></div>}
      {manual && <InvoiceManual studioId={studioId} saran={[...new Set([...d.grup.map(g => g.pelempar), ...d.invoice.map(t => t.klien)])]} cetak={cetak} sibuk={sibuk} selesai={t => { setManual(false); setKet(`Invoice ${t.nomor} untuk ${t.klien} dibuat.`); muat() }} tutup={() => setManual(false)} />}
      {galat && <div className="galat" style={{ marginBottom: 8 }}>{galat}</div>}
      {ket && <p className="kecil">{ket}</p>}
      {!d.grup.length ? <p className="redup kecil">Belum ada order PH yang perlu ditagih. Order PH muncul di sini setelah masuk Daily Sheet.</p> : d.grup.map(g => {
        const dipilih = g.order.filter(o => pilih[g.pelempar]?.has(o.id))
        return (
          <div key={g.pelempar} className="ws-kotak" style={{ marginBottom: 10 }}>
            <div className="baris" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <b>{g.pelempar}</b>
              <span className="kecil">{dipilih.length} order · <b>{formatRp(dipilih.reduce((a, o) => a + o.nilai, 0))}</b></span>
            </div>
            {g.order.map(o => (
              <label key={o.id} className="ws-cek kecil">
                <input type="checkbox" checked={!!pilih[g.pelempar]?.has(o.id)} onChange={e => centang(g, o.id, e.target.checked)} />
                <span style={{ flex: 1, minWidth: 0 }}>{o.judul} <span className="redup">· {o.tahap === 'DONE' ? `Done ${tglPendek(o.selesai)}` : (NAMA_TAHAP[o.tahap] ?? 'Belum ada card')}</span></span>
                <span>{formatRp(o.nilai)}</span>
              </label>
            ))}
            <button type="button" className="btn utama kecil" style={{ marginTop: 8 }} disabled={!!sibuk} onClick={() => buat(g)}>{sibuk === g.pelempar ? 'Menyiapkan…' : '🧾 Buat invoice'}</button>
          </div>
        )
      })}
      {d.invoice.length > 0 && (
        <details style={{ marginTop: 6 }}>
          <summary className="redup kecil">Invoice PH yang sudah dibuat ({d.invoice.length})</summary>
          {d.invoice.map(t => (
            <div key={t.id} className="baris kecil" style={{ justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <span>{t.nomor} · {t.klien} · {t.jumlahOrder} order · {tglPendek(t.tanggal)}</span>
              <span className="baris" style={{ gap: 8, alignItems: 'center' }}><b>{formatRp(t.total)}</b><button type="button" className="btn kecil" disabled={!!sibuk} onClick={() => cetak(t.id, () => api(`/api/circle/tagihan/ph/${t.id}`))}>Buka lagi</button></span>
            </div>
          ))}
        </details>
      )}
    </div>
  )
}

// Invoice PH manual (26 Des 2026): tujuan, baris pekerjaan & harga ditulis sendiri. Centang "Catat juga ke Daily Sheet" = tiap baris jadi order PH.
function InvoiceManual({ studioId, saran, cetak, sibuk, selesai, tutup }) {
  const hariIni = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
  const [kepada, setKepada] = useState(''), [baris, setBaris] = useState([{ pekerjaan: '', harga: '' }]), [catatan, setCatatan] = useState(''), [catat, setCatat] = useState(false), [tanggal, setTanggal] = useState(hariIni), [salah, setSalah] = useState('')
  const angka = v => Number(String(v).replace(/\D/g, '')) || 0
  const total = baris.reduce((a, b) => a + angka(b.harga), 0)
  const ubah = (i, v) => { setSalah(''); setBaris(bs => bs.map((b, j) => j === i ? { ...b, ...v } : b)) }
  const kirim = async e => {
    e.preventDefault()
    if (!kepada.trim()) return setSalah('Isi nama studio tujuan dulu')
    if (baris.some(b => !b.pekerjaan.trim() || !angka(b.harga))) return setSalah('Setiap baris perlu nama pekerjaan dan harga')
    if (catat && !tanggal) return setSalah('Pilih tanggal order')
    const t = await cetak('manual', () => api('/api/circle/tagihan/ph/manual', { method: 'POST', body: { studioId, kepada, baris: baris.map(b => ({ pekerjaan: b.pekerjaan, harga: angka(b.harga) })), catatan, catat, tanggal } }))
    if (t) selesai(t)
  }
  return (
    <form className="ws-kotak" style={{ marginBottom: 12 }} onSubmit={kirim}>
      <b>Invoice manual</b>
      <label style={{ marginTop: 8 }}>Kepada<input list="ph-kepada" value={kepada} onChange={e => { setSalah(''); setKepada(e.target.value) }} maxLength={120} placeholder="Nama studio tujuan" /></label>
      <datalist id="ph-kepada">{saran.map(n => <option key={n} value={n} />)}</datalist>
      {baris.map((b, i) => (
        <div key={i} className="baris" style={{ gap: 8, alignItems: 'flex-end', marginTop: 6 }}>
          <label style={{ flex: 1, minWidth: 0 }}>{i === 0 ? 'Pekerjaan' : ''}<input value={b.pekerjaan} onChange={e => ubah(i, { pekerjaan: e.target.value })} maxLength={200} aria-label={`Pekerjaan baris ${i + 1}`} /></label>
          <label style={{ width: 150 }}>{i === 0 ? 'Harga (Rp)' : ''}<input inputMode="numeric" style={{ textAlign: 'right' }} value={b.harga} onChange={e => { const n = angka(e.target.value); ubah(i, { harga: n ? n.toLocaleString('id-ID') : '' }) }} aria-label={`Harga baris ${i + 1}`} /></label>
          <button type="button" className="btn kecil" aria-label={`Hapus baris ${i + 1}`} disabled={baris.length === 1} onClick={() => setBaris(bs => bs.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <button type="button" className="btn kecil" style={{ marginTop: 6 }} onClick={() => setBaris(bs => [...bs, { pekerjaan: '', harga: '' }])}>＋ Tambah baris</button>
      <label style={{ marginTop: 8 }}>Catatan (opsional)<input value={catatan} onChange={e => setCatatan(e.target.value)} maxLength={500} placeholder="Mis. pembayaran paling lambat 7 hari" /></label>
      <label className="ws-cek" style={{ marginTop: 8 }}><input type="checkbox" checked={catat} onChange={e => setCatat(e.target.checked)} /><span>Catat juga ke Daily Sheet (masuk omset setelah dibayar)</span></label>
      {catat && <label>Tanggal order (omset masuk ke bulan ini)<input type="date" value={tanggal} max={hariIni} onChange={e => setTanggal(e.target.value)} /></label>}
      {catat && <p className="redup kecil" style={{ margin: '4px 0 0' }}>Jangan dicentang kalau pekerjaan ini sudah ada di Daily Sheet, supaya omset tidak dobel.</p>}
      <p aria-live="polite" className="galat" style={{ margin: salah ? '8px 0 0' : 0, display: salah ? 'block' : 'none' }}>{salah}</p>
      <div className="baris" style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 10, flexWrap: 'wrap', gap: 8 }}>
        <span>Total <b>{formatRp(total)}</b></span>
        <span className="baris" style={{ gap: 8 }}><button type="button" className="btn kecil" onClick={tutup}>Batal</button><button className="btn utama kecil" disabled={!!sibuk}>{sibuk === 'manual' ? 'Menyiapkan…' : '🧾 Buat invoice'}</button></span>
      </div>
    </form>
  )
}

// HALAMAN FREELANCE (26 Des 2026): link pribadi tanpa login. Freelance melihat card order yang ia pegang + fee-nya, mengunggah gambar
// hasil, menulis catatan progres, dan mengirim hasil ke admin. Approve/revisi tetap oleh admin.
const TAB_FL = { kerja: 'Perlu dikerjakan', revisi: 'Revisi', tunggu: 'Menunggu dicek', selesai: 'Selesai' }
const grupFl = (k) => (k.tahap === 'REVISI' ? 'revisi' : k.tahap === 'TUNGGU' ? 'tunggu' : ['APPROVED', 'DONE'].includes(k.tahap) ? 'selesai' : 'kerja')
function FreelancePublik({ token }) {
  const [d, setD] = useState(null), [galat, setGalat] = useState(''), [besar, setBesar] = useState(null), [tab, setTab] = useState('kerja'), [buka, setBuka] = useState(null)
  const dasar = `/api/circle/ws/publik/fl/${encodeURIComponent(token ?? '')}`
  const muat = useCallback(() => fetch(dasar).then(r => r.json()).then(j => { if (j.success) pakaiAlur(j.data.alur); return j.success ? setD(j.data) : setGalat(j.message) }).catch(() => setGalat('Gagal memuat. Periksa koneksi lalu muat ulang.')), [dasar])
  useEffect(() => { muat() }, [muat])
  if (!d) return <div><p className={galat ? 'galat' : 'redup'}>{galat || 'Memuat…'}</p></div>
  return (
    <div>
      <p className="redup kecil" style={{ margin: 0 }}>{d.studio}</p>
      <h2 style={{ margin: '4px 0' }}>Halo {d.nama}</h2>
      <p className="redup">Pekerjaan yang sedang kamu pegang. Unggah gambar hasil, lalu kirim ke admin untuk dicek.</p>
      {galat && <div className="galat" style={{ marginBottom: 10 }}>{galat}</div>}
      {!d.kartu.length && <div className="panel redup">Belum ada pekerjaan aktif.</div>}
      {d.kartu.length > 0 && <div className="ws-tab" role="tablist" aria-label="Status pekerjaan" style={{ marginBottom: 10 }}>{Object.entries(TAB_FL).map(([id, nama]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => { setTab(id); setBuka(null) }}>{nama} ({d.kartu.filter(k => grupFl(k) === id).length})</button>)}</div>}
      {d.kartu.length > 0 && !d.kartu.some(k => grupFl(k) === tab) && <p className="redup kecil">Tidak ada.</p>}
      {d.kartu.filter(k => grupFl(k) === tab).map(k => <KartuFreelance key={k.id} k={k} dasar={dasar} segarkan={muat} lihat={setBesar} buka={buka === k.id} toggle={() => setBuka(buka === k.id ? null : k.id)} />)}
      {besar && <div className="modal-latar ws-besar" role="dialog" aria-label="Pratinjau" onMouseDown={e => { if (e.target === e.currentTarget) setBesar(null) }}><button type="button" className="ws-tutup" onClick={() => setBesar(null)} aria-label="Tutup">×</button>{besar.video ? <video src={besar.src} controls autoPlay playsInline style={{ maxWidth: '92vw', maxHeight: '88vh', borderRadius: 12 }} /> : <img src={besar.src} alt="" />}</div>}
    </div>
  )
}
function KartuFreelance({ k, dasar, segarkan, lihat, buka, toggle }) {
  const [sibuk, setSibuk] = useState(''), [galat, setGalat] = useState(''), [catatan, setCatatan] = useState(''), [ket, setKet] = useState('')
  const jalan = async (kunci, fn, pesan) => {
    setSibuk(kunci); setGalat(''); setKet('')
    try { const r = await fn(); const j = await r.json(); if (!j.success) throw new Error(j.message); if (pesan) setKet(pesan); await segarkan() } catch (e) { setGalat(e.message || 'Gagal') } finally { setSibuk('') }
  }
  const aksi = (a, extra = {}, pesan) => jalan(a, () => fetch(`${dasar}/kartu/${k.id}/aksi`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aksi: a, ...extra }) }), pesan)
  const unggah = (files) => {
    // 26 Des 2026: gambar maks 20 MB (28 Des); video MP4 dan GIF maks 50 MB
    const ok = [...files].filter(f => f.size > 0 && (/^(video\/mp4|image\/gif)$/i.test(f.type) ? f.size <= 50 * 1024 * 1024 : /^image\/(png|jpe?g|webp)$/i.test(f.type) && f.size <= 20 * 1024 * 1024))
    if (ok.length < files.length) setGalat(`${files.length - ok.length} file dilewati. Gambar maksimal 20 MB, video MP4 dan GIF maksimal 50 MB. Kalau dari iCloud, simpan dulu ke perangkat.`)
    if (!ok.length) return
    const fd = new FormData(); ok.forEach(f => fd.append('gambar', f))
    jalan('unggah', () => fetch(`${dasar}/kartu/${k.id}/gambar`, { method: 'POST', body: fd }), `${ok.length} file terunggah`)
  }
  const kerja = TAHAP_KERJA.includes(k.tahap), revisi = k.tahap === 'REVISI'
  const tahapIni = kerja ? k.tahap : k.tahapKerja
  const hasilIni = k.hasil.filter(h => revisi ? h.revisiId === k.revisi?.id : (h.tahap === tahapIni && !h.revisiId))
  const src = id => `${dasar}/gambar/${id}`
  return (
    <div className="panel fl-kartu">
      <button type="button" className="fl-kepala" aria-expanded={buka} onClick={toggle}>
        <span><b>{k.judul}</b><br /><span className="redup kecil">{NAMA_TAHAP[k.tahap === 'TUNGGU' || k.tahap === 'REVISI' ? k.tahapKerja : k.tahap] ?? k.tahap} · deadline {k.deadline ? tglPendek(k.deadline) : '—'}</span></span>
        <span className="baris" style={{ gap: 6, alignItems: 'center' }}><span className={`ws-p ${k.tahap === 'REVISI' ? 'merah' : k.tahap === 'TUNGGU' ? 'kuning' : ''}`}>{NAMA_TAHAP[k.tahap] ?? k.tahap}</span><span aria-hidden="true">{buka ? '▴' : '▾'}</span></span>
      </button>
      {buka && <>
      <p className="redup kecil" style={{ margin: '8px 0 8px' }}>{k.jenis ? `${k.jenis} · ` : ''}Deadline {k.deadline ? tglPendek(k.deadline) : '—'}{k.fee ? ` · Fee kamu ${formatRp(k.fee)}` : ''}</p>
      {k.brief && <details><summary className="kecil">Lihat brief</summary><p className="kecil" style={{ whiteSpace: 'pre-wrap' }}>{k.brief}</p>{k.ukuran && <p className="kecil redup">Ukuran: {k.ukuran}</p>}{k.sumber && <p className="kecil redup">Source file: {k.sumber}</p>}</details>}
      {k.driveUrl && <p className="kecil"><a href={k.driveUrl} target="_blank" rel="noreferrer">Folder Drive ↗</a></p>}
      {k.moodboard.length > 0 && <><p className="kecil redup" style={{ margin: '6px 0 0' }}>Moodboard</p><div className="fl-gambar">{k.moodboard.map(id => <img key={id} src={src(id)} alt="Moodboard" loading="lazy" onClick={() => lihat({ src: src(id) })} />)}</div></>}
      {revisi && k.revisi && <div className="ws-kotak merah" style={{ margin: '8px 0' }}><b>Perlu revisi {NAMA_TAHAP[k.revisi.tahap]}:</b> <span style={{ whiteSpace: 'pre-wrap' }}>{k.revisi.notes}</span></div>}
      {k.tahap === 'TODO' && <button type="button" className="btn utama" disabled={!!sibuk} onClick={() => aksi('mulai', {}, 'Selamat mengerjakan!')}>Mulai kerjakan</button>}
      {(kerja || revisi) && (
        <>
          <p className="kecil" style={{ margin: '8px 0 4px' }}><b>Gambar hasil {revisi ? 'revisi' : NAMA_TAHAP[tahapIni]}</b></p>
          <div className="fl-gambar">{hasilIni.map(h => h.video ? <video key={h.id} src={src(h.id)} muted playsInline preload="metadata" onClick={() => lihat({ src: src(h.id), video: true })} aria-label="Video hasil" /> : <img key={h.id} src={src(h.id)} alt="Hasil" loading="lazy" onClick={() => lihat({ src: src(h.id) })} />)}</div>
          <label className="btn kecil" style={{ display: 'inline-block', cursor: 'pointer' }}>{sibuk === 'unggah' ? 'Mengunggah…' : '⬆ Unggah gambar / video (MP4, GIF maks. 50 MB)'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4" multiple hidden onChange={e => { unggah(e.target.files); e.target.value = '' }} /></label>
          <div className="baris" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <input value={catatan} onChange={e => setCatatan(e.target.value)} maxLength={280} placeholder="Catatan progres (mis. sketch 80%)" style={{ flex: 1, minWidth: 180 }} aria-label="Catatan progres" />
            <button type="button" className="btn kecil" disabled={!!sibuk || !catatan.trim()} onClick={() => aksi('catatan', { teks: catatan }, 'Catatan tersimpan').then(() => setCatatan(''))}>Simpan catatan</button>
          </div>
          <button type="button" className="btn utama" style={{ marginTop: 10 }} disabled={!!sibuk || !hasilIni.length} onClick={() => aksi(revisi ? 'kirimRevisi' : 'kirim', {}, 'Terkirim ke admin')}>{revisi ? 'Kirim hasil revisi' : `Kirim hasil ${NAMA_TAHAP[tahapIni]} ke admin`}</button>
          {!hasilIni.length && <p className="redup kecil" style={{ margin: '4px 0 0' }}>Unggah minimal 1 gambar atau video dulu sebelum kirim.</p>}
        </>
      )}
      {k.tahap !== 'TODO' && <SumberFreelance k={k} dasar={dasar} segarkan={segarkan} />}
      {k.tahap === 'TUNGGU' && <p className="redup kecil">Menunggu dicek admin. Kalau perlu revisi, catatannya muncul di sini.</p>}
      {(k.tahap === 'APPROVED' || k.tahap === 'DONE') && <p className="kecil" style={{ color: 'var(--green, inherit)' }}>Selesai. Terima kasih!</p>}
      {ket && <p className="kecil" style={{ margin: '6px 0 0' }}>{ket}</p>}
      {galat && <div className="galat" style={{ marginTop: 6 }}>{galat}</div>}
      </>}
    </div>
  )
}

// Source file dari freelance (26 Des 2026): link Drive atau file (PSD, CLIP, ZIP, dll.) maksimal 500 MB
const EKST_SUMBER_FL = '.psd,.psb,.clip,.csp,.sai,.sai2,.kra,.procreate,.ai,.tif,.tiff,.zip,.rar,.7z'
function SumberFreelance({ k, dasar, segarkan }) {
  const [url, setUrl] = useState(''), [persen, setPersen] = useState(null), [galat, setGalat] = useState(''), [ket, setKet] = useState('')
  const kirimLink = async () => {
    setGalat(''); setKet('')
    try { const r = await fetch(`${dasar}/kartu/${k.id}/aksi`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aksi: 'drive', url }) }); const j = await r.json(); if (!j.success) throw new Error(j.message); setUrl(''); setKet('Link terkirim'); segarkan() } catch (e) { setGalat(e.message || 'Gagal') }
  }
  const unggah = (f) => {
    if (!f) return
    setGalat(''); setKet('')
    if (!f.size) return setGalat('File kosong. Kalau dari iCloud, simpan dulu ke perangkat lalu pilih ulang.')
    if (f.size > 500 * 1024 * 1024) return setGalat('File terlalu besar. Maksimal 500 MB.')
    const fd = new FormData(); fd.append('berkas', f)
    const x = new XMLHttpRequest()
    x.open('POST', `${dasar}/kartu/${k.id}/sumber`)
    x.upload.onprogress = e => { if (e.lengthComputable) setPersen(Math.round(e.loaded / e.total * 100)) }
    x.onload = () => { setPersen(null); let j = null; try { j = JSON.parse(x.responseText) } catch { /* bukan JSON */ } if (j?.success) { setKet(`${f.name} terunggah`); segarkan() } else setGalat(j?.message || 'Gagal mengunggah') }
    x.onerror = () => { setPersen(null); setGalat('Koneksi terputus. Coba lagi.') }
    setPersen(0); x.send(fd)
  }
  return (
    <div className="ws-kotak" style={{ marginTop: 10 }}>
      <b className="kecil">Source file (PSD, CLIP, ZIP, dll.)</b>
      {k.sumberFile?.length > 0 && <ul className="kecil" style={{ margin: '4px 0', paddingLeft: 18 }}>{k.sumberFile.map(s => <li key={s.id}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.url}</a> : s.nama}</li>)}</ul>}
      <div className="baris" style={{ gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
        <input value={url} onChange={e => setUrl(e.target.value)} placeholder="Tempel link Google Drive" style={{ flex: 1, minWidth: 180 }} aria-label="Link source file" />
        <button type="button" className="btn kecil" disabled={!url.trim()} onClick={kirimLink}>Kirim link</button>
      </div>
      <label className="btn kecil" style={{ display: 'inline-block', marginTop: 8, cursor: persen != null ? 'default' : 'pointer' }}>{persen != null ? `Mengunggah… ${persen}%` : '⬆ Unggah file (maks. 500 MB)'}<input type="file" accept={EKST_SUMBER_FL} hidden disabled={persen != null} onChange={e => { unggah(e.target.files?.[0]); e.target.value = '' }} /></label>
      {ket && <p className="kecil" style={{ margin: '6px 0 0' }}>{ket}</p>}
      {galat && <div className="galat" style={{ marginTop: 6 }}>{galat}</div>}
    </div>
  )
}
