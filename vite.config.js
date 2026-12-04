import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// N11 (SL-05 buoc 3): nhanh `staging` tren Cloudflare Pages -> ban thu, noi Supabase "Band mate - thu".
// Nhanh `main` -> ban that, lay bien moi truong cua Cloudflare nhu cu.
// Publishable key la khoa cong khai (RLS bao ve du lieu), de trong repo duoc.
const STAGING = {
  VITE_SUPABASE_URL: 'https://qacsxupyxhjorpbqqbbv.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_NAXtlsd5EUGBroWSeXh__w_jDflyZck',
  VITE_APP_ENV: 'staging',
}

export default defineConfig(({ mode }) => {
  const staging = process.env.CF_PAGES_BRANCH === 'staging' || mode === 'staging'
  return {
    plugins: [react()],
    define: staging
      ? Object.fromEntries(Object.entries(STAGING).map(([k, v]) => [`import.meta.env.${k}`, JSON.stringify(v)]))
      : {},
  }
})
