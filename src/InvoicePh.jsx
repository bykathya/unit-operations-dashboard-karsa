import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { formatRp } from './format'

// INVOICE PH BULANAN (27 Des 2026, keputusan Kepala Circle): menu Uang › Invoice PH. Order PH dari Daily Sheet dikelompokkan per studio
// pemesan (satu studio = satu invoice). Admin mencentang order yang ditagih (Done & WIP; Waitlist belum bisa), lalu Unduh invoice.
// Yang tidak dicentang tetap belum ditagih dan terbawa ke bulan berikutnya. Info transfer per studio diisi di atas dan langsung dipakai invoice.
// Bisa dibuka Koordinator, Admin, dan Art Director unit (server yang menjaga).
const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const BLN3 = BLN.map(b => b.slice(0, 3).replace('Agu', 'Agu'))
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const wib = (d) => new Date(new Date(d).getTime() + 7 * 3600000)
const tglPendek = (d) => { if (!d) return '—'; const x = wib(d); return `${x.getUTCDate()} ${BLN3[x.getUTCMonth()]} ${x.getUTCFullYear()}` }
const tglPanjang = (d) => { const x = wib(d ?? Date.now()); return `${x.getUTCDate()} ${BLN[x.getUTCMonth()]} ${x.getUTCFullYear()}` }
const bulanIni = () => wib(Date.now()).toISOString().slice(0, 7)
const LABEL = { DONE: ['Done', 'hijau'], WIP: ['WIP', 'kuning'], REVISI: ['Revisi', 'kuning'], WAITLIST: ['Waitlist', 'abu'] }

export function cetakInvoicePh(t, jendela = null) {
  const p = t.penerbit ?? {}
  if (!p.nomorRekening && !p.rekening && !window.confirm('Info transfer studio BELUM diisi, jadi invoice tidak memuat nomor rekening. Tetap cetak?')) { jendela?.close(); return }
  const item = [...t.item].sort((a, b) => String(a.tanggalMasuk ?? '').localeCompare(String(b.tanggalMasuk ?? '')))
  const kosong = Math.max(0, 19 - item.length)
  const baris = item.map(i => `<tr><td>${esc(i.tanggalMasuk ? tglPendek(i.tanggalMasuk) : '')}</td><td>${esc(i.judul)}</td><td>${esc(formatRp(i.jumlah).replace(/\s/g, ''))}</td></tr>`).join('') + '<tr><td></td><td></td><td></td></tr>'.repeat(kosong)
  const alamat = (p.alamat ?? '').split(/\n|\s\/\s/).filter(Boolean).map(esc).join('<br>')
  const transfer = p.nomorRekening
    ? `Rekening : ${esc(p.nomorRekening)}${p.namaBank ? ` (${esc(p.namaBank)})` : ''}<br>${esc(p.atasNama ?? '')}`
    : esc(p.rekening ?? '').replace(/\n/g, '<br>')
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${esc(`PH ${t.klien} - Invoice ${t.nomor}`)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700&display=swap" rel="stylesheet"><style>
  @page{size:A4;margin:0}body{margin:0;font-family:Montserrat,Arial,sans-serif;color:#222}
  .lembar{width:210mm;min-height:297mm;padding:22mm 20mm;box-sizing:border-box}
  h1{text-align:center;font-size:24px;letter-spacing:.5px;margin:0 0 30px}
  .kop{display:flex;justify-content:space-between;gap:20px;font-size:10.5px;margin-bottom:34px}
  .kop b.nama{font-size:12.5px;display:block;margin-bottom:2px}
  .kanan{display:grid;grid-template-columns:auto auto;gap:2px 14px;align-content:start}
  table{width:100%;border-collapse:collapse;font-size:10.5px}th,td{border:1px solid #1f1f1f;height:16px;padding:0 6px}
  th{background:#a9c7ec;font-weight:400;text-align:left}td:first-child,th:first-child{width:17%;text-align:center;white-space:nowrap}
  td:nth-child(2){text-align:center}td:last-child,th:last-child{width:20%;text-align:center}
  tr.tot td{background:#a9c7ec}.transfer{font-size:10.5px;margin-top:36px;line-height:1.6}
  @media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><div class="lembar">
  <h1>INVOICE</h1>
  <div class="kop"><div><b class="nama">${esc((p.nama || '').toUpperCase())}${/studio/i.test(p.nama ?? '') ? '' : ' STUDIO'}</b>${alamat}</div>
    <div class="kanan"><span>Tanggal Invoice :</span><span>${esc(tglPanjang(t.ditagihPada))}</span><span>Atas Nama :</span><b>${esc((t.klien ?? '').toUpperCase())}</b></div></div>
  <table><tr><th>TANGGAL</th><th>DESKRIPSI</th><th>HARGA</th></tr>${baris}
    <tr class="tot"><td colspan="2" style="text-align:center">Total :</td><td style="text-align:right">Rp &nbsp;&nbsp;&nbsp; ${esc(Number(t.total ?? 0).toLocaleString('id-ID'))}</td></tr></table>
  <div class="transfer">Info Transfer:<br>${transfer || '(belum diisi)'}</div>
  </div><script>window.onload=()=>setTimeout(()=>window.print(),300)</script></body></html>`
  const w = jendela ?? window.open('', '_blank')
  if (!w) { alert('Jendela cetak diblokir browser. Izinkan pop-up untuk alamat ini.'); return }
  w.document.open(); w.document.write(html); w.document.close()
}

function InfoTransfer({ studioId, namaStudio }) {
  const [f, setF] = useState(null), [ket, setKet] = useState(''), [galat, setGalat] = useState('')
  useEffect(() => { api(`/api/circle/tagihan/penerbit?studioId=${studioId}`).then(setF).catch(e => setGalat(e.message)) }, [studioId])
  if (galat) return <div className="galat">{galat}</div>
  if (!f) return <div className="panel redup">Memuat info transfer…</div>
  const simpan = (k) => async (e) => {
    const v = e.target.value
    if (v === (f[k] ?? '')) return
    setKet('Menyimpan…')
    try { await api(`/api/circle/tagihan/penerbit?studioId=${studioId}`, { method: 'PUT', body: { [k]: v } }); setF({ ...f, [k]: v }); setKet('Tersimpan. Invoice berikutnya memakai data ini.') } catch (er) { setKet(er.message) }
  }
  const dis = !f.bisaUbah
  return (
    <div className="panel ivph-rek">
      <div className="baris" style={{ justifyContent: 'space-between' }}><b>Info transfer {namaStudio ?? 'studio'}</b><span className="redup kecil">{ket || (dis ? `Hanya ${f.yangBoleh?.join(', ') || 'pengelola unit'} yang bisa mengubah` : 'Tersimpan otomatis saat pindah kolom')}</span></div>
      <div className="ivph-isian">
        <label>Bank<input defaultValue={f.namaBank} onBlur={simpan('namaBank')} disabled={dis} maxLength={60} placeholder="mis. BCA" /></label>
        <label>No. rekening<input defaultValue={f.nomorRekening} onBlur={simpan('nomorRekening')} disabled={dis} maxLength={40} inputMode="numeric" placeholder="mis. 0132192438" /></label>
        <label>Atas nama<input defaultValue={f.atasNama} onBlur={simpan('atasNama')} disabled={dis} maxLength={120} placeholder="nama pemilik rekening" /></label>
        <label className="lebar">Alamat studio (di kop invoice, pisahkan baris dengan /)<input defaultValue={f.alamat} onBlur={simpan('alamat')} disabled={dis} maxLength={500} placeholder="Jalan / Kecamatan / Kota, kode pos" /></label>
      </div>
    </div>
  )
}

export default function InvoicePh({ studioId, namaStudio }) {
  const [bulan, setBulan] = useState(bulanIni()), [d, setD] = useState(null), [galat, setGalat] = useState(''), [pilih, setPilih] = useState({}), [sibuk, setSibuk] = useState(null)
  const muat = useCallback(() => api(`/api/circle/tagihan/ph?studioId=${studioId}&bulan=${bulan}`).then(x => {
    setD(x); setGalat('')
    setPilih(Object.fromEntries(x.grup.flatMap(g => g.order.map(o => [o.id, o.progres !== 'WAITLIST']))))
  }).catch(e => setGalat(e.message)), [studioId, bulan])
  useEffect(() => { muat() }, [muat])
  const unduh = async (g) => {
    const ids = g.order.filter(o => pilih[o.id]).map(o => o.id)
    if (!ids.length) return
    const w = window.open('', '_blank')
    setSibuk(g.pelempar); setGalat('')
    try { const t = await api('/api/circle/tagihan/ph', { method: 'POST', body: { studioId, pelempar: g.pelempar, orderIds: ids } }); cetakInvoicePh(t, w); await muat() } catch (e) { w?.close(); setGalat(e.message) } finally { setSibuk(null) }
  }
  const bukaLagi = async (id) => { const w = window.open('', '_blank'); try { cetakInvoicePh(await api(`/api/circle/tagihan/ph/${id}`), w) } catch (e) { w?.close(); setGalat(e.message) } }
  const [y, m] = bulan.split('-').map(Number)
  return (
    <div className="ivph">
      <p className="sub" style={{ marginTop: 0 }}>Terisi otomatis dari order PH di Daily Sheet. Centang order yang mau ditagih, lalu klik <b>Unduh invoice</b>. Satu studio pemesan = satu invoice. Order yang tidak dicentang terbawa ke bulan berikutnya.</p>
      <div className="baris" style={{ gap: 8, marginBottom: 10 }}>
        <label className="ws-baris kecil"><b>Bulan</b> <input type="month" value={bulan} max={bulanIni()} onChange={e => e.target.value && setBulan(e.target.value)} style={{ width: 'auto' }} /></label>
        <span className="redup kecil">Order masuk sampai akhir {BLN[m - 1]} {y} yang belum ditagih.</span>
      </div>
      <InfoTransfer key={studioId} studioId={studioId} namaStudio={namaStudio} />
      {galat && <div className="galat" style={{ margin: '10px 0' }}>{galat}</div>}
      {!d ? <div className="redup">Memuat…</div> : (
        <>
          {!d.grup.length && <div className="panel redup">Tidak ada order PH yang belum ditagih sampai {BLN[m - 1]} {y}.</div>}
          <div className="ivph-grid">
            {d.grup.map(g => {
              const dipilih = g.order.filter(o => pilih[o.id]), total = dipilih.reduce((a, o) => a + o.nilai, 0)
              return (
                <section key={g.pelempar} className="panel">
                  <h3 style={{ margin: 0 }}>{g.pelempar}</h3>
                  <span className="redup kecil">{g.order.length} order PH belum ditagih</span>
                  <div className="ivph-daftar">
                    {g.order.map(o => {
                      const [lbl, kls] = LABEL[o.progres] ?? [o.progres, 'abu']
                      return (
                        <label key={o.id} className="ivph-baris">
                          <input type="checkbox" checked={!!pilih[o.id]} disabled={o.progres === 'WAITLIST'} onChange={e => setPilih({ ...pilih, [o.id]: e.target.checked })} />
                          <span style={{ flex: 1, minWidth: 0 }}>{o.judul} <span className={`ws-p ${kls}`}>{lbl}</span>{o.bulanLalu && <span className="ws-p ungu">bulan lalu</span>}<span className="redup kecil" style={{ display: 'block' }}>masuk {tglPendek(o.tanggalMasuk)}</span></span>
                          <b className="kecil">{formatRp(o.nilai)}</b>
                        </label>
                      )
                    })}
                  </div>
                  <div className="baris" style={{ justifyContent: 'space-between', margin: '8px 0' }}><b>Total {dipilih.length} order dicentang</b><b>{formatRp(total)}</b></div>
                  <button type="button" className="btn utama" disabled={!dipilih.length || sibuk === g.pelempar} onClick={() => unduh(g)}>{sibuk === g.pelempar ? 'Membuat…' : '⤓ Unduh invoice'}</button>
                  <p className="redup kecil" style={{ marginBottom: 0 }}>Setelah diunduh, order yang dicentang tercatat sudah ditagih. Pilih “Simpan sebagai PDF” di jendela cetak.</p>
                </section>
              )
            })}
          </div>
          {d.invoice?.length > 0 && (
            <div className="panel" style={{ marginTop: 14 }}>
              <h3 style={{ marginTop: 0 }}>Invoice yang sudah dibuat</h3>
              {d.invoice.map(t => <div key={t.id} className="baris" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}><span>{t.klien} <span className="redup kecil">{t.nomor} · {tglPendek(t.tanggal)}</span></span><span className="baris" style={{ gap: 8 }}><b className="kecil">{formatRp(t.total)}</b><button type="button" className="btn kecil" onClick={() => bukaLagi(t.id)}>Unduh lagi</button></span></div>)}
            </div>
          )}
        </>
      )}
    </div>
  )
}
