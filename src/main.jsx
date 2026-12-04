import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './i18n'
import './styles.css'
import { AuthProvider } from './auth'
import App from './App'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {import.meta.env.VITE_APP_ENV === 'staging' && (
      <div className="env-banner" role="note">BẢN THỬ · TEST — dữ liệu ở đây không phải dữ liệu thật của band</div>
    )}
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
)
