// Tombol nyalakan notifikasi HP/laptop untuk Produksi (23 Des 2026). Langganan dikirim ke /api/circle/push/langganan.
import { useEffect, useState } from 'react'
import { api } from './api'

const dukung = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const iOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
const kunciBiner = (s) => { const b = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)) }
const daftarkan = (sub) => api('/api/circle/push/langganan', { method: 'POST', body: sub.toJSON() })

export default function NotifPush() {
  const [status, setStatus] = useState(() => (dukung() ? (Notification.permission === 'granted' ? 'cek' : Notification.permission) : 'tidak'))
  const [pesan, setPesan] = useState('')
  useEffect(() => {
    if (status !== 'cek') return
    navigator.serviceWorker.ready.then(r => r.pushManager.getSubscription()).then(s => {
      if (s) { setStatus('aktif'); daftarkan(s).catch(() => {}) } else setStatus('default')
    }).catch(() => setStatus('default'))
  }, [status])
  const nyalakan = async () => {
    setPesan('')
    try {
      const izin = await Notification.requestPermission()
      if (izin !== 'granted') { setStatus(izin); return }
      const reg = await navigator.serviceWorker.ready
      const { kunci } = await api('/api/circle/push/kunci')
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: kunciBiner(kunci) })
      await daftarkan(sub)
      setStatus('aktif')
    } catch (e) { setPesan(e.message || 'Gagal menyalakan notifikasi') }
  }
  const tes = async () => {
    setPesan('')
    try { await api('/api/circle/push/tes', { method: 'POST' }); setPesan('Tes dikirim. Notifikasi muncul dalam beberapa detik.') } catch (e) { setPesan(e.message) }
  }
  const matikan = async () => {
    try {
      const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
      if (s) { await api('/api/circle/push/langganan', { method: 'DELETE', body: { endpoint: s.endpoint } }).catch(() => {}); await s.unsubscribe() }
      setStatus('default')
    } catch (e) { setPesan(e.message) }
  }
  if (status === 'cek') return null
  return (
    <div className="notif-push">
      {status === 'aktif' ? <><span className="kecil">🔔 Notifikasi di perangkat ini menyala</span><span className="baris" style={{ gap: 6 }}><button type="button" className="btn kecil" onClick={tes}>Kirim tes</button><button type="button" className="btn kecil" onClick={matikan}>Matikan</button></span></>
        : status === 'denied' ? <span className="kecil redup">Notifikasi diblokir browser. Buka pengaturan situs, izinkan Notifikasi, lalu muat ulang.</span>
        : status === 'tidak' ? <span className="kecil redup">{iOS() ? 'Untuk notifikasi di iPhone: Bagikan › Tambah ke Layar Utama, lalu buka web dari ikon itu.' : 'Browser ini belum mendukung notifikasi.'}</span>
        : <><span className="kecil">Dapat kabar card langsung di HP atau laptop</span><button type="button" className="btn kecil utama" onClick={nyalakan}>🔔 Nyalakan notifikasi</button></>}
      {pesan && <span className="kecil notif-pesan">{pesan}</span>}
    </div>
  )
}
