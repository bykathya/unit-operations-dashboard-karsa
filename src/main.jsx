import { createRoot } from 'react-dom/client'
import './tema.css'
import './app.css'
import './karsa.css' // desain Karsa yang disepakati (28 Nov 2026)
import App from './App.jsx'
import { Publik } from './WorkspaceLain.jsx'

// Halaman publik tanpa login (Workspace, 22 Des 2026): Form Order PH (/order/kode), Pantau status (/pantau/kode), link freelance (/freelance/token, 26 Des 2026)
const publik = /^\/(order|pantau|freelance)\/[\w-]+\/?$/.test(window.location.pathname)
createRoot(document.getElementById('root')).render(publik ? <Publik /> : <App />)
