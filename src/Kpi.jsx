import { Fragment, useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { NAMA_BULAN } from './api-util'

// KPI ADMIN (Karsa Circle, 9 Des 2026): check-in harian & mingguan pemegang akun jualan.
//   KPI saya  : diisi orangnya sendiri (centang, What I did, evaluasi, alasan hari di bawah ambang).
//   Rekap     : Koordinator & Secondline melihat semua yang punya KPI di unit ini.
//   Atur      : daftar indikator per unit + siapa memakai daftar mana.
// Minggu = minggu Daily Sheet (1–7, 8–14, 15–21, 22–akhir). Indikator otomatis dibaca server dari Daily Sheet.
const A = '/api/circle/kpi'
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const hariDari = (t) => HARI[new Date(`${t}T00:00:00Z`).getUTCDay()]
const tglDari = (t) => Number(t.slice(8, 10))
const namaBulan = (b) => `${NAMA_BULAN[Number(b.slice(5, 7)) - 1]} ${b.slice(0, 4)}`
const rentang = (hari) => (hari?.length ? `${tglDari(hari[0])}–${tglDari(hari[hari.length - 1])} ${NAMA_BULAN[Number(hari[0].slice(5, 7)) - 1].slice(0, 3)}` : '')
const status = (p) => (p == null ? null : p >= 80 ? ['Bagus', 'kp-bagus'] : p >= 60 ? ['Cukup', 'kp-cukup'] : ['Perlu perhatian', 'kp-kurang'])
function geser({ bulan, minggu }, n) {
  let [t, b] = bulan.split('-').map(Number), w = minggu + n
  if (w < 1) { w = 4; b -= 1 } else if (w > 4) { w = 1; b += 1 }
  if (b < 1) { b = 12; t -= 1 } else if (b > 12) { b = 1; t += 1 }
  return { bulan: `${t}-${String(b).padStart(2, '0')}`, minggu: w }
}
const LABEL_OTOMATIS = { ORDER_HARI: 'Otomatis: order per hari', ORDER_MINGGU: 'Otomatis: order per minggu', TANPA_TELAT: 'Otomatis: tidak ada order telat' }

function Periode({ p, setP, hari }) {
  if (!p) return null
  return (
    <div className="chips" style={{ marginBottom: 0 }}>
      <button type="button" onClick={() => setP(geser(p, -1))} aria-label="Minggu sebelumnya">‹</button>
      <span className="chip">W{p.minggu} {namaBulan(p.bulan)}{hari ? ` · ${rentang(hari)}` : ''}</span>
      <button type="button" onClick={() => setP(geser(p, 1))} aria-label="Minggu berikutnya">›</button>
    </div>
  )
}

export default function Kpi({ studioId }) {
  const [tab, setTab] = useState('saya')
  const [p, setP] = useState(null) // { bulan, minggu }
  const [lihat, setLihat] = useState(null) // userId orang yang dilihat (pengelola)
  const [boleh, setBoleh] = useState(false)
  return (
    <div className="kd">
      {boleh && (
        <div className="chips" style={{ marginBottom: 16 }}>
          {[['saya', 'Isian KPI'], ['rekap', 'Rekap tim'], ['atur', 'Atur indikator']].map(([k, l]) => <button key={k} type="button" className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        </div>
      )}
      {tab === 'saya' && <Isian studioId={studioId} p={p} setP={setP} lihat={lihat} setLihat={setLihat} setBoleh={setBoleh} />}
      {tab === 'rekap' && <Rekap studioId={studioId} p={p} setP={setP} buka={(id) => { setLihat(id); setTab('saya') }} />}
      {tab === 'atur' && <Atur studioId={studioId} />}
    </div>
  )
}

// ── Isian KPI (KPI saya / lihat isian orang lain) ─────────────────────────────────────────────
function Isian({ studioId, p, setP, lihat, setLihat, setBoleh }) {
  const [d, setD] = useState(null)
  const [galat, setGalat] = useState('')
  const [hariCatat, setHariCatat] = useState(null)
  const muat = useCallback(() => {
    const q = new URLSearchParams({ studioId, ...(p ? { bulan: p.bulan, minggu: String(p.minggu) } : {}), ...(lihat ? { userId: lihat } : {}) })
    return api(`${A}?${q}`).then(x => { setD(x); setBoleh(!!x.bolehAtur); setGalat(''); if (!p) setP({ bulan: x.bulan, minggu: x.minggu }) }).catch(e => setGalat(e.message))
  }, [studioId, p?.bulan, p?.minggu, lihat]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { muat() }, [muat])
  useEffect(() => { if (d?.hari) setHariCatat(h => (h && d.hari.includes(h) ? h : (d.hari.filter(x => x <= d.kini).pop() ?? d.hari[0]))) }, [d?.hari?.[0], d?.kini]) // eslint-disable-line react-hooks/exhaustive-deps

  async function centang(ind, tanggal, nilai) {
    setD(x => ({ ...x, harian: x.harian.map(b => (b.id === ind.id ? { ...b, hari: { ...b.hari, [tanggal]: nilai } } : b)), mingguan: x.mingguan.map(b => (b.id === ind.id ? { ...b, nilai } : b)) }))
    try { await api(`${A}/centang`, { method: 'PUT', body: { studioId, indikatorId: ind.id, tanggal, nilai } }); muat() } catch (e) { setGalat(e.message); muat() }
  }
  async function simpanCatatan(tanggal, jenis, isi) {
    try { await api(`${A}/catatan`, { method: 'PUT', body: { studioId, tanggal, jenis, isi } }); muat() } catch (e) { setGalat(e.message) }
  }

  if (!d) return galat ? <div className="galat blok">{galat}</div> : <div className="redup">Memuat…</div>
  const pilihOrang = d.bolehAtur && d.orang.length > 0 && (
    <label className="kp-lihat"><span>Lihat</span>
      <select value={lihat ?? ''} onChange={e => setLihat(e.target.value || null)}>
        <option value="">KPI saya</option>
        {d.orang.map(o => <option key={o.userId} value={o.userId}>{o.nama} · {o.daftar}</option>)}
      </select>
    </label>
  )
  if (!d.target) {
    return (
      <>
        <div className="toolbar">{pilihOrang}<Periode p={p} setP={setP} /></div>
        <div className="kosong">{lihat ? 'Orang ini belum punya KPI.' : d.bolehAtur ? 'Kamu belum punya KPI di unit ini. Pilih nama di atas untuk melihat isian tim, atau atur siapa yang punya KPI di tab Atur indikator.' : 'Kamu belum punya KPI di unit ini.'}</div>
      </>
    )
  }
  const bisa = !!d.bisaIsi
  const sk = d.skor
  const hariBerjalan = d.hari.filter(h => h <= d.kini)
  const hariIni = d.perHari?.[d.kini]
  const st = status(sk.persen)
  const catatan = (t, j) => d.catatan.find(c => c.tanggal === t && c.jenis === j)?.isi ?? ''
  // kelompok berurutan
  const grup = []
  for (const b of d.harian) { const g = b.kelompok ?? ''; if (!grup.length || grup[grup.length - 1].g !== g) grup.push({ g, isi: [] }); grup[grup.length - 1].isi.push(b) }
  return (
    <>
      <div className="toolbar">{pilihOrang}<Periode p={p} setP={setP} hari={d.hari} /></div>
      {galat && <div className="galat blok">{galat}</div>}
      <div className="kp-judul"><b>{d.daftar.nama}</b><span className="redup">{d.target.nama}{bisa ? '' : ' · hanya lihat'}</span></div>

      <div className="kp-stat">
        <div style={{ background: 'var(--accent)' }}><span>Skor harian</span><b>{sk.harian}</b><small>dari {sk.harianMaks} centang minggu ini</small></div>
        <div style={{ background: 'var(--pink-candy)' }}><span>Skor hari ini</span><b>{hariIni ? hariIni.n : '—'}</b><small>{hariIni ? `dari ${hariIni.maks} tugas, ${hariDari(d.kini)} ${tglDari(d.kini)}` : 'bukan minggu ini'}</small></div>
        <div style={{ background: 'var(--kd-biru)' }}><span>Target mingguan</span><b>{sk.mingguan}</b><small>dari {d.mingguan.length} target</small></div>
        <div style={{ background: 'var(--kd-oranye)' }}><span>Capaian</span><b>{sk.persen == null ? '—' : `${sk.persen}%`}</b><small>{st ? st[0] : 'minggu belum mulai'}</small></div>
      </div>

      <div className="kartu ds-kotak">
        <div className="toolbar" style={{ justifyContent: 'space-between' }}><div><h2>Daily check-in</h2><span className="redup kecil">{bisa ? 'Centang yang sudah dikerjakan hari itu.' : 'Isian harian.'} Kotak bergaris putus terisi otomatis dari Daily Sheet. Tanggal merah (libur) dikosongkan dan tidak dihitung.</span></div></div>
        <div className="ds-gulir">
          <table className="ds-tabel kp-tabel">
            <thead><tr><th>Tugas harian</th>{d.hari.map(h => <th key={h} className={(h === d.kini ? 'kp-kini' : '') + (d.libur?.[h] ? ' kp-libur' : '')} title={d.libur?.[h] ?? undefined}>{hariDari(h)}<small>{tglDari(h)}</small>{d.libur?.[h] && <small className="kp-libur-nama">Libur</small>}</th>)}</tr></thead>
            <tbody>
              {grup.map(g => (
                <Fragment key={g.g + g.isi[0].id}>
                  {g.g && <tr className="ds-bagian"><td colSpan={d.hari.length + 1}>{g.g}</td></tr>}
                  {g.isi.map(b => (
                    <tr key={b.id}>
                      <td className="kp-ind">{b.teks}{b.otomatis && <span className="kp-tag">otomatis</span>}</td>
                      {d.hari.map(h => {
                        const v = b.hari[h]
                        if (d.libur?.[h]) return <td key={h} className="kp-libur" aria-label={`Libur: ${d.libur[h]}`} />
                        return <td key={h} className={h === d.kini ? 'kp-kini' : ''}><button type="button" className={`kp-cek${v ? ' on' : ''}${b.otomatis ? ' auto' : ''}`} disabled={!bisa || v === null || !!b.otomatis} onClick={() => centang(b, h, !v)} aria-label={`${b.teks}, ${hariDari(h)} ${tglDari(h)}`}>{v ? '✓' : ''}</button></td>
                      })}
                    </tr>
                  ))}
                </Fragment>
              ))}
              <tr className="kp-skor"><td>Skor</td>{d.hari.map(h => <td key={h} className={(h === d.kini ? 'kp-kini' : '') + (d.libur?.[h] ? ' kp-libur' : '')}>{d.libur?.[h] ? '' : d.perHari[h] ? d.perHari[h].n : '–'}</td>)}</tr>
            </tbody>
          </table>
        </div>
      </div>

      {d.daftar.ketentuan && <Ketentuan d={d} bisa={bisa} catatan={catatan} simpan={simpanCatatan} />}

      <div className="kp-dua">
        <div className="kartu ds-kotak">
          <div className="toolbar" style={{ justifyContent: 'space-between' }}><div><h2>Weekly check-in</h2><span className="redup kecil">Centang saat target minggu ini tercapai.</span></div><span className="chip">{sk.mingguan}/{d.mingguan.length}</span></div>
          {d.mingguan.length === 0 && <div className="redup">Belum ada target mingguan.</div>}
          {d.mingguan.map(b => (
            <div key={b.id} className="kp-mg">
              <button type="button" className={`kp-cek${b.nilai ? ' on' : ''}${b.otomatis ? ' auto' : ''}`} disabled={!bisa || b.nilai === null || !!b.otomatis} onClick={() => centang(b, d.awal, !b.nilai)} aria-label={b.teks}>{b.nilai ? '✓' : ''}</button>
              <span>{b.teks}{b.otomatis && <span className="kp-tag">otomatis</span>}</span>
            </div>
          ))}
        </div>
        <div className="kartu ds-kotak">
          <h2>What I did</h2>
          <span className="redup kecil">Catatan singkat per hari.</span>
          <div className="chips" style={{ margin: '10px 0' }}>{hariBerjalan.map(h => <button key={h} type="button" className={hariCatat === h ? 'on' : ''} onClick={() => setHariCatat(h)}>{hariDari(h)} {tglDari(h)}</button>)}</div>
          {hariCatat && hariCatat <= d.kini
            ? <textarea key={`h${hariCatat}${d.target.userId}`} className="kp-area" defaultValue={catatan(hariCatat, 'HARIAN')} readOnly={!bisa} placeholder={bisa ? 'Hari ini aku…' : 'Belum diisi.'} onBlur={e => bisa && e.target.value !== catatan(hariCatat, 'HARIAN') && simpanCatatan(hariCatat, 'HARIAN', e.target.value)} />
            : <div className="redup">Minggu ini belum mulai.</div>}
          <div className="kp-lbl">Evaluasi minggu ini</div>
          <textarea key={`e${d.awal}${d.target.userId}`} className="kp-area" defaultValue={catatan(d.awal, 'EVALUASI')} readOnly={!bisa} placeholder={bisa ? 'Apa yang berhasil, apa yang perlu diperbaiki minggu depan…' : 'Belum diisi.'} onBlur={e => bisa && e.target.value !== catatan(d.awal, 'EVALUASI') && simpanCatatan(d.awal, 'EVALUASI', e.target.value)} />
          {bisa && <div className="redup kecil" style={{ marginTop: 6 }}>Tersimpan otomatis saat kamu selesai mengetik.</div>}
        </div>
      </div>
    </>
  )
}

function Ketentuan({ d, bisa, catatan, simpan }) {
  const tahap = d.daftar.ketentuan.split('\n').map(x => x.trim()).filter(Boolean)
  const rendah = Object.entries(d.perHari).filter(([t, v]) => t < d.kini && v.persen != null && v.persen < d.daftar.ambang).map(([t, v]) => ({ t, persen: v.persen }))
  const dihitung = rendah.filter(x => !catatan(x.t, 'ALASAN')).length
  const aktif = dihitung >= 2 ? 1 : dihitung === 1 ? 0 : -1
  return (
    <div className="kartu ds-kotak">
      <div className="toolbar" style={{ justifyContent: 'space-between' }}>
        <div><h2>Ketentuan evaluasi</h2><span className="redup kecil">Ambang checklist harian {d.daftar.ambang}%.</span></div>
        <span className="chip">{dihitung === 0 ? 'Aman minggu ini' : dihitung === 1 ? `1 hari di bawah ${d.daftar.ambang}%` : `${dihitung} hari di bawah ${d.daftar.ambang}%: evaluasi dengan supervisor`}</span>
      </div>
      <ol className="kp-tangga">{tahap.map((x, i) => <li key={i} className={i === aktif ? 'aktif' : ''}>{x}</li>)}</ol>
      <div className="kp-lbl">Hari di bawah {d.daftar.ambang}%</div>
      {rendah.length === 0 && <div className="redup kecil">Belum ada. Semua hari yang sudah lewat di atas {d.daftar.ambang}%.</div>}
      {rendah.map(x => (
        <div key={x.t} className="kp-alasan">
          <span className="chip">{hariDari(x.t)} {tglDari(x.t)}: {x.persen}%</span>
          <input key={`${x.t}${catatan(x.t, 'ALASAN')}`} type="text" defaultValue={catatan(x.t, 'ALASAN')} readOnly={!bisa} placeholder={bisa ? 'Tulis alasannya kalau ada (misalnya sakit, izin)' : 'Tanpa alasan'} onBlur={e => bisa && e.target.value !== catatan(x.t, 'ALASAN') && simpan(x.t, 'ALASAN', e.target.value)} />
        </div>
      ))}
      <div className="redup kecil" style={{ marginTop: 6 }}>Hari yang ada alasannya tidak ikut dihitung.</div>
    </div>
  )
}

// ── Rekap tim ─────────────────────────────────────────────────────────────────────────────────
function Rekap({ studioId, p, setP, buka }) {
  const [d, setD] = useState(null)
  const [galat, setGalat] = useState('')
  useEffect(() => {
    const q = new URLSearchParams({ studioId, ...(p ? { bulan: p.bulan, minggu: String(p.minggu) } : {}) })
    api(`${A}/rekap?${q}`).then(x => { setD(x); if (!p) setP({ bulan: x.bulan, minggu: x.minggu }) }).catch(e => setGalat(e.message))
  }, [studioId, p?.bulan, p?.minggu]) // eslint-disable-line react-hooks/exhaustive-deps
  if (galat) return <div className="galat blok">{galat}</div>
  if (!d) return <div className="redup">Memuat…</div>
  return (
    <>
      <div className="toolbar"><Periode p={p} setP={setP} /></div>
      <div className="kartu ds-kotak">
        <h2>Rekap KPI</h2>
        <span className="redup kecil">Klik nama untuk melihat isian lengkapnya.</span>
        {d.baris.length === 0 ? <div className="kosong" style={{ marginTop: 12 }}>Belum ada yang punya KPI di unit ini. Atur di tab Atur indikator.</div> : (
          <div className="ds-gulir" style={{ marginTop: 10 }}>
            <table className="ds-tabel">
              <thead><tr><th>Nama</th><th>Daftar</th><th className="kanan">Harian</th><th style={{ width: 160 }}></th><th className="kanan">Mingguan</th><th>Capaian</th><th>Evaluasi</th></tr></thead>
              <tbody>
                {d.baris.map(b => {
                  const st = status(b.persen)
                  return (
                    <tr key={b.userId}>
                      <td><button type="button" className="kp-tautan" onClick={() => buka(b.userId)}>{b.nama}</button>{b.ketentuan && b.hariRendah > 0 && <span className="kp-tag merah">{b.hariRendah} hari di bawah ambang</span>}</td>
                      <td className="redup">{b.daftar}</td>
                      <td className="kanan"><b>{b.harian}/{b.harianMaks}</b></td>
                      <td><div className="kp-meter"><i style={{ width: `${b.harianMaks ? (b.harian / b.harianMaks) * 100 : 0}%` }} /></div></td>
                      <td className="kanan"><b>{b.mingguan}/{b.mingguanMaks}</b></td>
                      <td>{st ? <span className={`kp-status ${st[1]}`}>{b.persen}% · {st[0]}</span> : '—'}</td>
                      <td className={b.evaluasi ? '' : 'redup'}>{b.evaluasi ? 'Sudah diisi' : 'Belum'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

// ── Atur indikator & anggota ───────────────────────────────────────────────────────────────────
const barisKosong = () => ({ teks: '', kelompok: '', frekuensi: 'HARIAN', otomatis: '', nominal: '' })
function Atur({ studioId }) {
  const [d, setD] = useState(null)
  const [galat, setGalat] = useState('')
  const [ok, setOk] = useState('')
  const [form, setForm] = useState(null) // daftar yang sedang disunting
  const muat = useCallback(() => api(`${A}/atur?studioId=${studioId}`).then(x => { setD(x); setGalat('') }).catch(e => setGalat(e.message)), [studioId])
  useEffect(() => { muat() }, [muat])

  function sunting(x) {
    setOk(''); setGalat('')
    setForm(x ? { id: x.id, nama: x.nama, ambang: x.ambang, ketentuan: x.ketentuan ?? '', milikSaya: x.milikSaya, indikator: x.indikator.map(i => ({ ...i, kelompok: i.kelompok ?? '', otomatis: i.otomatis ?? '', nominal: i.nominal ?? '' })) } : { nama: '', ambang: 80, ketentuan: '', indikator: [barisKosong()] })
  }
  const ubahInd = (i, k, v) => setForm(f => ({ ...f, indikator: f.indikator.map((x, j) => (j === i ? { ...x, [k]: v, ...(k === 'otomatis' && v === 'ORDER_HARI' ? { frekuensi: 'HARIAN' } : k === 'otomatis' && v ? { frekuensi: 'MINGGUAN' } : {}) } : x)) }))
  const pindah = (i, n) => setForm(f => { const a = [...f.indikator]; const j = i + n; if (j < 0 || j >= a.length) return f; [a[i], a[j]] = [a[j], a[i]]; return { ...f, indikator: a } })
  async function simpan() {
    try {
      await api(`${A}/atur/daftar`, { method: 'PUT', body: { studioId, id: form.id, nama: form.nama, ambang: Number(form.ambang), ketentuan: form.ketentuan, indikator: form.indikator.map(x => ({ ...x, otomatis: x.otomatis || null, nominal: x.nominal === '' ? null : Number(x.nominal) })) } })
      setOk('Daftar tersimpan.'); setForm(null); muat()
    } catch (e) { setGalat(e.message) }
  }
  async function hapus(x) {
    if (!window.confirm(`Hapus daftar "${x.nama}"?`)) return
    try { await api(`${A}/atur/daftar/${x.id}?studioId=${studioId}`, { method: 'DELETE' }); muat() } catch (e) { setGalat(e.message) }
  }
  async function pasang(userId, daftarId) {
    try { await api(`${A}/atur/anggota`, { method: 'PUT', body: { studioId, userId, daftarId: daftarId || null } }); setOk('Tersimpan.'); muat() } catch (e) { setGalat(e.message) }
  }
  if (!d) return galat ? <div className="galat blok">{galat}</div> : <div className="redup">Memuat…</div>

  if (form) {
    const kunci = form.milikSaya && !d.atasan
    return (
      <div className="kartu ds-kotak">
        <h2>{form.id ? 'Ubah daftar' : 'Daftar baru'}</h2>
        {kunci && <div className="galat blok">Ini daftar KPI-mu sendiri. Perubahannya dilakukan Kepala Circle.</div>}
        {galat && <div className="galat blok">{galat}</div>}
        <div className="kp-form">
          <label>Nama daftar<input type="text" value={form.nama} onChange={e => setForm({ ...form, nama: e.target.value })} placeholder="Misalnya Admin, Admin + PM" /></label>
          <label>Ambang harian (%)<input type="number" min="1" max="100" value={form.ambang} onChange={e => setForm({ ...form, ambang: e.target.value })} /></label>
        </div>
        <label className="kp-lbl" style={{ display: 'block' }}>Ketentuan evaluasi (opsional, satu baris satu tahap)
          <textarea className="kp-area" value={form.ketentuan} onChange={e => setForm({ ...form, ketentuan: e.target.value })} placeholder="Kosongkan kalau daftar ini tidak memakai ketentuan evaluasi" />
        </label>
        <div className="ds-gulir" style={{ marginTop: 12 }}>
          <table className="ds-tabel kp-edit">
            <thead><tr><th>Indikator</th><th>Kelompok</th><th>Frekuensi</th><th>Cara isi</th><th>Target $</th><th></th></tr></thead>
            <tbody>
              {form.indikator.map((x, i) => (
                <tr key={i}>
                  <td><input type="text" value={x.teks} onChange={e => ubahInd(i, 'teks', e.target.value)} placeholder="Tulis tugasnya" /></td>
                  <td><input type="text" value={x.kelompok} onChange={e => ubahInd(i, 'kelompok', e.target.value)} placeholder="Misalnya X (Twitter)" style={{ width: 150 }} /></td>
                  <td><select value={x.frekuensi} onChange={e => ubahInd(i, 'frekuensi', e.target.value)} disabled={!!x.otomatis}><option value="HARIAN">Harian</option><option value="MINGGUAN">Mingguan</option></select></td>
                  <td><select style={{ minWidth: 230 }} value={x.otomatis} onChange={e => ubahInd(i, 'otomatis', e.target.value)}><option value="">Dicentang sendiri</option>{d.otomatis.map(o => <option key={o} value={o}>{LABEL_OTOMATIS[o]}</option>)}</select></td>
                  <td>{x.otomatis?.startsWith('ORDER') ? <input type="number" min="1" value={x.nominal} onChange={e => ubahInd(i, 'nominal', e.target.value)} style={{ width: 80 }} /> : <span className="redup">—</span>}</td>
                  <td><div style={{ display: 'flex' }}>
                    <button type="button" className="btn-ikon" onClick={() => pindah(i, -1)} aria-label="Naikkan">↑</button>
                    <button type="button" className="btn-ikon" onClick={() => pindah(i, 1)} aria-label="Turunkan">↓</button>
                    <button type="button" className="btn-ikon" onClick={() => setForm(f => ({ ...f, indikator: f.indikator.filter((_, j) => j !== i) }))} aria-label="Hapus">×</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="toolbar" style={{ marginTop: 12 }}>
          <button type="button" className="btn" onClick={() => setForm(f => ({ ...f, indikator: [...f.indikator, barisKosong()] }))}>+ Tambah indikator</button>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={() => setForm(null)}>Batal</button>
          <button type="button" className="btn utama" disabled={kunci || !form.nama.trim()} onClick={simpan}>Simpan</button>
        </div>
        <div className="redup kecil">Indikator yang dihapus tidak menghapus riwayat centang lama.</div>
      </div>
    )
  }

  return (
    <>
      {galat && <div className="galat blok">{galat}</div>}
      {ok && <div className="ok-info" style={{ marginBottom: 12 }}>{ok}</div>}
      <div className="kartu ds-kotak">
        <div className="toolbar" style={{ justifyContent: 'space-between' }}><div><h2>Daftar indikator</h2><span className="redup kecil">Satu daftar bisa dipakai beberapa orang. Buat daftar khusus kalau tugas seseorang berbeda.</span></div><button type="button" className="btn utama" onClick={() => sunting(null)}>+ Daftar baru</button></div>
        {d.daftar.length === 0 && <div className="kosong">Belum ada daftar indikator.</div>}
        {d.daftar.map(x => (
          <div key={x.id} className="kp-daftar">
            <div style={{ flex: 1 }}>
              <b>{x.nama}</b>
              <div className="redup kecil">{x.indikator.filter(i => i.frekuensi === 'HARIAN').length} tugas harian · {x.indikator.filter(i => i.frekuensi === 'MINGGUAN').length} target mingguan · dipakai {x.dipakai} orang{x.ketentuan ? ' · ada ketentuan evaluasi' : ''}</div>
            </div>
            <button type="button" className="btn kecil" onClick={() => sunting(x)}>Ubah</button>
            {x.dipakai === 0 && <button type="button" className="btn kecil bahaya" onClick={() => hapus(x)}>Hapus</button>}
          </div>
        ))}
      </div>
      <div className="kartu ds-kotak">
        <h2>Siapa yang punya KPI</h2>
        <span className="redup kecil">Pilih daftar untuk tiap anggota. Pilih "Tidak punya KPI" untuk yang tidak ikut (misalnya admin Fiverr atau Etsy yang belum punya daftar).</span>
        <div style={{ marginTop: 10 }}>
          {d.orang.map(o => (
            <div key={o.userId} className="kp-daftar">
              <span style={{ flex: 1 }}>{o.nama}</span>
              <select value={o.daftarId ?? ''} disabled={o.userId === d.saya && !d.atasan} onChange={e => pasang(o.userId, e.target.value)}>
                <option value="">Tidak punya KPI</option>
                {d.daftar.map(x => <option key={x.id} value={x.id}>{x.nama}</option>)}
              </select>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
