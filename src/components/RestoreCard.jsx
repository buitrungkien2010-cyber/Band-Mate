import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase'

// SL-05 buoc 4: chi hien o ban thu. Khoi phuc file sao luu .json (tai o ban that, man Du lieu).
// Kiem tra ca file truoc khi ghi; ham restore_from_backup chi co o database ban thu.
const TABLES = ['songs', 'song_versions', 'members', 'rehearsals', 'tasks', 'tags', 'song_tags']

export default function RestoreCard({ onDone }) {
  const { t } = useTranslation()
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)

  async function pick(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    setErr(''); setPreview(null); setDone(null); setFile(null)
    if (!f) return
    try {
      const json = JSON.parse(await f.text())
      const tb = json?.tables
      if (json?.version !== 1 || !tb || !Array.isArray(tb.bands) || tb.bands.length !== 1 || !Array.isArray(tb.songs)) {
        throw new Error(t('restore.bad_file'))
      }
      setFile({ name: f.name, json })
      setPreview({ band: tb.bands[0].name, created: json.created_at,
        counts: Object.fromEntries(TABLES.map((k) => [k, Array.isArray(tb[k]) ? tb[k].length : 0])) })
    } catch (ex) {
      setErr(ex instanceof SyntaxError ? t('restore.bad_file') : ex.message)
    }
  }

  async function run() {
    setBusy(true); setErr('')
    const { data, error } = await supabase.rpc('restore_from_backup', { p: file.json })
    setBusy(false)
    if (error) { setErr(error.message); return }
    setDone(data); setPreview(null); setFile(null)
    onDone?.()
  }

  return (
    <div className="card stack restore-card">
      <h2 className="card-title">{t('restore.title')}</h2>
      <p className="muted small" style={{ margin: 0 }}>{t('restore.hint')}</p>
      <label className="btn" style={{ flexDirection: 'row' }}>
        {t('restore.choose')}
        <input type="file" accept=".json,application/json" onChange={pick} hidden disabled={busy} />
      </label>
      {err && <p className="alert" role="alert">{t('app.error', { msg: err })}</p>}
      {preview && (
        <>
          <div className="note">
            <strong>{file.name}</strong> · {preview.band}<br />
            {TABLES.map((k) => `${t(`restore.t_${k}`)}: ${preview.counts[k]}`).join(' · ')}
            <br />{t('restore.warn')}
          </div>
          <div className="row">
            <button className="btn btn-primary" onClick={run} disabled={busy}>{busy ? t('app.loading') : t('restore.confirm')}</button>
            <button className="btn btn-ghost" onClick={() => { setPreview(null); setFile(null) }}>{t('app.cancel')}</button>
          </div>
        </>
      )}
      {done && (
        <p className="note" role="status">
          {t('restore.done')} {TABLES.map((k) => `${t(`restore.t_${k}`)}: ${done[k] ?? 0}`).join(' · ')}
        </p>
      )}
    </div>
  )
}
