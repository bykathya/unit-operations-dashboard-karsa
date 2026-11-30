import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { useSegarkan } from './realtime'

// ORDER SAYA (Karsa, 30 Nov 2026): order Daily Sheet yang kamu kerjakan (Talent 1/2), tanpa nilai uang.
// Menggantikan "Kinerja saya" yang membaca alur tugas lama (selalu kosong di Karsa).
const LABEL = { WIP: 'Dikerjakan', REVISI: 'Revisi', WAITLIST: 'Antre', DONE: 'Selesai' }
const KELAS = { WIP: 'jenis-PRODUKSI', REVISI: 'revisi', WAITLIST: '', DONE: 'jenis-SELESAI' }
const tgl = (d) => (d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }) : '—')
const sisaHari = (d) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 86400000) : null)

export default function OrderSaya({ studioId }) {
  const [d, setD] = useState(null), [galat, setGalat] = useState('')
  const muat = useCallback(() => api(`/api/circle/daily-sheet/order-saya?studioId=${studioId}`).then(x => { setD(x); setGalat('') }).catch(e => setGalat(e.message)), [studioId])
  useEffect(() => { muat() }, [muat])
  useSegarkan(muat)
  const aktif = (d ?? []).filter(o => o.progres !== 'DONE'), selesai = (d ?? []).filter(o => o.progres === 'DONE')
  const Baris = ({ o }) => {
    const sisa = o.progres === 'DONE' ? null : sisaHari(o.deadline)
    return (
      <div className="panel" style={{ marginBottom: 10 }}>
        <div className="meta" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <b>{o.produk}</b>
          <span className={'lencana ' + (KELAS[o.progres] ?? '')}>{LABEL[o.progres] ?? o.progres}</span>
        </div>
        <div className="redup kecil" style={{ marginTop: 4 }}>
          Klien {o.klien}{o.akun ? ` · ${o.akun}` : ''} · masuk {tgl(o.tanggalMasuk)}
          {o.deadline && <> · deadline <b className={sisa != null && sisa <= 1 ? 'nada-warn' : ''}>{tgl(o.deadline)}{sisa != null ? (sisa < 0 ? ` (lewat ${-sisa} hari)` : sisa === 0 ? ' (hari ini)' : ` (${sisa} hari lagi)`) : ''}</b></>}
          {o.tim.length > 1 && <> · dikerjakan oleh {o.tim.join(' & ')}</>}
        </div>
      </div>
    )
  }
  return (
    <div>
      <h2>Order saya</h2>
      <p className="redup">Order yang kamu kerjakan, dari Daily Sheet. Progres diubah oleh Koordinator atau Admin. Kalau ada yang belum sesuai, kabari mereka.</p>
      {galat && <div className="galat blok">{galat}</div>}
      {!d ? <div className="redup">Memuat…</div> : (
        <>
          <h3 className="judul-bagian">Sedang berjalan · {aktif.length}</h3>
          {aktif.length === 0 ? <div className="panel redup">Belum ada order yang sedang kamu kerjakan.</div> : aktif.map(o => <Baris key={o.id} o={o} />)}
          {selesai.length > 0 && <><h3 className="judul-bagian" style={{ marginTop: 18 }}>Selesai 30 hari terakhir · {selesai.length}</h3>{selesai.map(o => <Baris key={o.id} o={o} />)}</>}
        </>
      )}
    </div>
  )
}
