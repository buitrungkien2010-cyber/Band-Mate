import { useEffect, useState, useCallback } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase'
import { useAuth } from '../auth'
import { fmtDate, fmtTime, daysUntil, versionLabel } from '../lib/format'
import RehearsalForm from './RehearsalForm'
import { shareText, ZALO_WEB } from '../lib/share'
import { buildTaskMessage } from '../lib/taskMessage'
import TaskTable from '../components/TaskTable'
import CommentForm from '../components/CommentForm'
import { REH_TASK_SELECT, tasksForRehearsal } from '../lib/rehTasks'

// Chi tiet buoi tap: thong tin, bai se tap, link gui Zalo (US-05). Nhan xet: buoc 3.
export default function RehearsalDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { t, i18n } = useTranslation()
  const { isAdmin } = useAuth()
  const [r, setR] = useState(null)
  const [songs, setSongs] = useState([])
  const [editing, setEditing] = useState(false)
  const [msg, setMsg] = useState('')
  const [tasks, setTasks] = useState([])
  const [members, setMembers] = useState([])
  const [allReh, setAllReh] = useState([])

  // Nhan xet gan voi bai (29/11): lay theo bai dang co trong buoi, xem lib/rehTasks.js
  const loadTasks = useCallback(async () => {
    const ids = new Set(songs.map((v) => v.song_id))
    const { data, error } = await supabase.from('tasks')
      .select(REH_TASK_SELECT).neq('status', 'cancelled').order('created_at')
    if (error) { setMsg(t('app.error', { msg: error.message })); return }
    setTasks(tasksForRehearsal(data, id, ids))
  }, [id, songs, t])

  useEffect(() => { if (r) loadTasks() }, [r, loadTasks])

  useEffect(() => {
    supabase.from('members').select('id, nickname, is_active').order('nickname').then(({ data }) => setMembers(data || []))
    supabase.from('rehearsals').select('id, starts_at').eq('status', 'scheduled').order('starts_at').then(({ data }) => setAllReh(data || []))
  }, [])

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('rehearsals').select('*').eq('id', id).maybeSingle()
    if (error || !data) { setMsg(t('reh.not_found')); return }
    let list = []
    if (data.song_version_ids.length) {
      const { data: vs } = await supabase.from('song_versions').select('id, song_id, label, song_key, tempo, songs(title, artist)').in('id', data.song_version_ids)
      const m = Object.fromEntries((vs || []).map((v) => [v.id, v]))
      list = data.song_version_ids.map((x) => m[x]).filter(Boolean)
    }
    setSongs(list)
    setR(data)
  }, [id, t])

  useEffect(() => { load() }, [load])

  const link = `${window.location.origin}/rehearsals/${id}`
  const share = async () => {
    const text = `${t('reh.share_title')}: ${fmtDate(r.starts_at, i18n.language)} ${fmtTime(r.starts_at)}${r.location ? ` — ${r.location}` : ''}\n`
      + songs.map((v, i) => `${i + 1}. ${versionLabel(v)}`).join('\n') + `\n${link}`
    const res = await shareText(text)
    if (res === 'copied') setMsg(t('reh.copied'))
  }

  const [zaloText, setZaloText] = useState('')
  const sendTasks = async () => {
    const text = buildTaskMessage({ rehearsal: r, tasks, members, rehearsals: allReh, t, origin: window.location.origin })
    setZaloText(text)
    const res = await shareText(text)
    if (res === 'copied') setMsg(t('zalo.copied'))
    else if (res === 'failed') setMsg(t('zalo.copy_failed'))
  }

  const cancelRehearsal = async () => {
    if (!window.confirm(t('reh.cancel_confirm'))) return
    const { error } = await supabase.from('rehearsals').update({ status: 'cancelled' }).eq('id', id)
    if (error) setMsg(t('app.error', { msg: error.message }))
    else nav('/rehearsals')
  }

  if (!r) return <section><Link to="/rehearsals" className="backlink">← {t('nav.rehearsals')}</Link>{msg && <p className="note">{msg}</p>}</section>
  const d = daysUntil(r.starts_at)

  return (
    <section>
      <Link to="/rehearsals" className="backlink">← {t('nav.rehearsals')}</Link>
      {editing ? (
        <RehearsalForm rehearsal={r} onDone={() => { setEditing(false); load() }} onCancel={() => setEditing(false)} />
      ) : (
        <div className="card stack">
          <div className="row-between">
            <h2 className="card-title" style={{ margin: 0 }}>{t('reh.title')}</h2>
            {d >= 0 && <span className="pill-accent">{d === 0 ? t('reh.today') : t('reh.in_days', { n: d })}</span>}
          </div>
          <div>
            <div style={{ fontSize: 'var(--fs-lg)', fontWeight: 700 }}>{fmtDate(r.starts_at, i18n.language)}</div>
            <div className="muted small">{fmtTime(r.starts_at)}{r.location && ` · ${r.location}`}</div>
            {r.notes && <p className="small" style={{ marginBottom: 0 }}>{r.notes}</p>}
          </div>
          <div>
            <span className="small muted">{t('reh.songs')} ({songs.length})</span>
            {songs.length ? (
              <ol className="picked">
                {songs.map((v, i) => <li key={v.id}><span>{i + 1}. {versionLabel(v)}{v.tempo ? ` · ${v.tempo} bpm` : ''}</span></li>)}
              </ol>
            ) : <p className="muted small">{t('reh.no_songs')}</p>}
          </div>
          <button className="btn" onClick={share}>{t('reh.share_schedule')}</button>
          {isAdmin && (
            <div className="row" style={{ marginTop: 0 }}>
              <button className="btn btn-sm" onClick={() => setEditing(true)}>{t('reh.edit')}</button>
              <button className="btn btn-sm btn-ghost" onClick={cancelRehearsal}>{t('reh.cancel')}</button>
            </div>
          )}
        </div>
      )}
      {msg && <p className="note" role="status">{msg}</p>}
      <CommentForm rehearsal={r} songs={songs} members={members} rehearsals={allReh} onChange={loadTasks} />

      <div className="row-between list-head">
        <h2 className="card-title" style={{ margin: 0 }}>{t('task.list_title', { n: tasks.length })}</h2>
        {isAdmin && tasks.length > 0 && <button className="btn btn-sm btn-primary" onClick={sendTasks}>{t('zalo.send_tasks')}</button>}
      </div>
      {zaloText && (
        <div className="card zalo-preview">
          <div className="row-between">
            <span className="small muted">{t('zalo.preview')}</span>
            <div className="row" style={{ marginTop: 0 }}>
              <a className="btn btn-sm" href={ZALO_WEB} target="_blank" rel="noreferrer">{t('zalo.open')}</a>
              <button className="btn btn-sm btn-ghost" onClick={() => setZaloText('')}>×</button>
            </div>
          </div>
          <pre>{zaloText}</pre>
        </div>
      )}
      {tasks.length === 0 ? <p className="muted small">{t('task.none')}</p>
        : <TaskTable tasks={tasks} members={members} rehearsals={allReh} onChange={loadTasks} showRehearsal currentRehearsalId={id} />}
    </section>
  )
}
