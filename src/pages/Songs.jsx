import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAuth } from '../auth'
import { KINDS, byKind, loadTags, matchTags } from '../lib/tags'
import TagSheet from '../components/TagSheet'

// SCR-06 Kho bai: danh sach bai + version (tone), tim theo ten bai / ca si, loc tien do.
// SL-05 buoc 2 (US-11): loc theo nhan (cung loai = HOAC, khac loai = VA); Admin chon nhieu bai -> Gan / Go nhan.
// Bam vao bai -> SCR-07 Chi tiet bai.

const fold = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase()
const mmss = (sec) => (sec == null ? null : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`)
const PROGRESS = { 100: 'p100', 80: 'p80', 50: 'p50', 0: 'p0' }
const emptySel = () => ({ language: new Set(), genre: new Set(), program: new Set() })

export default function Songs() {
  const { t } = useTranslation()
  const { isAdmin, member } = useAuth()
  const [songs, setSongs] = useState(null)
  const [tags, setTags] = useState([])
  const [songTags, setSongTags] = useState(new Map()) // song_id -> Set(tag_id)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [tagSel, setTagSel] = useState(emptySel)
  const [showTagFilter, setShowTagFilter] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [chosen, setChosen] = useState(new Set())
  const [sheet, setSheet] = useState(null) // 'add' | 'remove'
  const [toast, setToast] = useState('')

  useEffect(() => {
    supabase
      .from('songs')
      .select('id, title, artist, song_versions(id, label, song_key, tempo, duration_sec, duration_estimated, progress, source_no, is_active)')
      .order('title')
      .then(({ data, error }) => {
        if (error) { setErr(error.message); return }
        setSongs(data.map((s) => {
          const vs = (s.song_versions || []).filter((v) => v.is_active).sort((a, b) => (a.source_no ?? 0) - (b.source_no ?? 0))
          const best = vs.reduce((m, v) => Math.max(m, v.progress ?? -1), -1)
          return { ...s, versions: vs, progress: best < 0 ? null : best, key: fold(`${s.title} ${s.artist || ''}`) }
        }))
      })
  }, [])

  const reloadTags = useCallback(async () => {
    try { setTags(await loadTags()) } catch (e) { setErr(e.message) }
  }, [])

  const reloadSongTags = useCallback(async () => {
    const { data, error } = await supabase.from('song_tags').select('song_id, tag_id').limit(10000)
    if (error) { setErr(error.message); return }
    const m = new Map()
    data.forEach(({ song_id, tag_id }) => { if (!m.has(song_id)) m.set(song_id, new Set()); m.get(song_id).add(tag_id) })
    setSongTags(m)
  }, [])

  useEffect(() => { reloadTags(); reloadSongTags() }, [reloadTags, reloadSongTags])

  const tagById = useMemo(() => new Map(tags.map((tg) => [tg.id, tg])), [tags])
  const groups = useMemo(() => byKind(tags), [tags])
  const NONE = useMemo(() => new Set(), [])

  const stats = useMemo(() => {
    if (!songs) return null
    return { total: songs.length, full: songs.filter((s) => s.progress === 100).length }
  }, [songs])

  const nTagSel = KINDS.reduce((n, k) => n + tagSel[k].size, 0)

  const shown = useMemo(() => {
    if (!songs) return []
    const f = fold(q.trim())
    return songs.filter((s) => (!f || s.key.includes(f))
      && (filter === 'all' || (filter === 'none' ? s.progress == null : String(s.progress) === filter))
      && (nTagSel === 0 || matchTags(songTags.get(s.id) || NONE, tagSel)))
  }, [songs, q, filter, tagSel, nTagSel, songTags, NONE])

  const chips = [['all', t('songs.all')], ['100', t('songs.p100')], ['80', t('songs.p80')], ['50', t('songs.p50')], ['0', t('songs.p0')], ['none', t('songs.pnone')]]

  const toggleTagSel = (kind, id) => setTagSel((s) => {
    const n = { ...s, [kind]: new Set(s[kind]) }
    n[kind].has(id) ? n[kind].delete(id) : n[kind].add(id)
    return n
  })
  const clearAll = () => { setTagSel(emptySel()); setFilter('all'); setQ('') }
  const anyFilter = nTagSel > 0 || filter !== 'all' || q.trim()

  const toggleChosen = (id) => setChosen((c) => { const n = new Set(c); n.has(id) ? n.delete(id) : n.add(id); return n })
  const allShownChosen = shown.length > 0 && shown.every((s) => chosen.has(s.id))
  const chooseAllShown = () => setChosen((c) => {
    const n = new Set(c)
    if (allShownChosen) shown.forEach((s) => n.delete(s.id)); else shown.forEach((s) => n.add(s.id))
    return n
  })
  const stopSelecting = () => { setSelecting(false); setChosen(new Set()) }

  // Go nhan: chi hien nhan dang co tren cac bai da chon
  const removableTags = useMemo(() => {
    const ids = new Set()
    chosen.forEach((s) => (songTags.get(s) || NONE).forEach((id) => ids.add(id)))
    return tags.filter((tg) => ids.has(tg.id))
  }, [chosen, songTags, tags, NONE])

  async function onSheetDone(msg) {
    setSheet(null)
    await reloadSongTags()
    setToast(msg)
    setTimeout(() => setToast(''), 3500)
  }

  const rowBody = (s) => {
    const st = [...(songTags.get(s.id) || NONE)].map((id) => tagById.get(id)).filter(Boolean)
      .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.sort_order - b.sort_order)
    return (
      <>
        {selecting && <input type="checkbox" className="row-check" checked={chosen.has(s.id)} readOnly tabIndex={-1} aria-hidden="true" />}
        <div className="song-main">
          <span className="song-title">{s.title}</span>
          {s.artist && <span className="song-meta">{s.artist}</span>}
          <div className="song-versions">
            {s.versions.map((v) => (
              <span key={v.id} className="ver" title={v.label || ''}>
                {v.song_key || '—'}
                {v.label && v.label !== v.song_key && <em> · {v.label}</em>}
                {v.tempo && <> · {v.tempo} bpm</>}
                {v.duration_sec != null && <> · {mmss(v.duration_sec)}{v.duration_estimated && '*'}</>}
              </span>
            ))}
          </div>
          {st.length > 0 && (
            <div className="song-tags">
              {st.map((tg) => <span key={tg.id} className={`tag tag-${tg.kind}`}>{tg.name}</span>)}
            </div>
          )}
        </div>
        <span className={`prog ${s.progress == null ? 'pnone' : PROGRESS[s.progress]}`}>
          {s.progress == null ? t('songs.pnone_short') : `${s.progress}%`}
        </span>
      </>
    )
  }

  return (
    <section className={selecting ? 'has-selbar' : ''}>
      <header className="page-head">
        <div className="topbar-id">
          <img className="page-logo" src="/logo-64.png" alt="" />
          <h1>{t('nav.songs')}</h1>
        </div>
        {stats && <span className="muted small">{t('songs.stats', stats)}</span>}
      </header>

      <div className="search">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('songs.search')} aria-label={t('songs.search')} />
      </div>

      <div className="chips" role="group" aria-label={t('songs.filter')}>
        {chips.map(([k, label]) => (
          <button key={k} type="button" className={`chip ${filter === k ? 'on' : ''}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
        ))}
      </div>

      <div className="row wrap songs-tools">
        <button type="button" className={`btn btn-sm ${showTagFilter || nTagSel ? 'tool-on' : ''}`} aria-expanded={showTagFilter}
          onClick={() => setShowTagFilter((v) => !v)}>
          {t('tags.filter')}{nTagSel > 0 && ` (${nTagSel})`} {showTagFilter ? '▴' : '▾'}
        </button>
        {anyFilter && songs && (
          <button type="button" className="linkbtn" onClick={clearAll}>{t('tags.clear', { x: shown.length, y: songs.length })}</button>
        )}
        {isAdmin && !selecting && (
          <button type="button" className="btn btn-sm push-right" onClick={() => setSelecting(true)}>{t('tags.select')}</button>
        )}
      </div>

      {showTagFilter && (
        <div className="card tag-filter">
          {KINDS.map((k) => (
            <div key={k} className="tag-group">
              <div className="card-title">{t(`tags.kind_${k}`)}</div>
              <div className="chips wrap">
                {groups[k].map((tg) => (
                  <button key={tg.id} type="button" className={`chip ${tagSel[k].has(tg.id) ? 'on' : ''}`}
                    aria-pressed={tagSel[k].has(tg.id)} onClick={() => toggleTagSel(k, tg.id)}>{tg.name}</button>
                ))}
                {groups[k].length === 0 && <span className="muted small">{t('tags.none_yet')}</span>}
              </div>
            </div>
          ))}
          <p className="muted small tag-hint">{t('tags.logic')}</p>
        </div>
      )}

      {err && <p className="alert">{t('app.error', { msg: err })}</p>}
      {toast && <p className="note" role="status">{toast}</p>}
      {!songs && !err && <p className="muted small">{t('app.loading')}</p>}

      <ul className="song-list">
        {shown.map((s) => (
          <li key={s.id}>
            {selecting ? (
              <button type="button" className={`song-row as-btn ${chosen.has(s.id) ? 'chosen' : ''}`}
                aria-pressed={chosen.has(s.id)} onClick={() => toggleChosen(s.id)}>{rowBody(s)}</button>
            ) : (
              <Link to={`/songs/${s.id}`} className="song-row">{rowBody(s)}</Link>
            )}
          </li>
        ))}
      </ul>

      {songs && shown.length === 0 && <p className="muted small center-text">{t('songs.empty')}</p>}
      {songs && shown.length > 0 && (
        <p className="muted small center-text">
          {t('songs.count', { n: shown.length })}
          {shown.some((s) => s.versions.some((v) => v.duration_estimated)) && <> · {t('songs.estimated')}</>}
        </p>
      )}

      {selecting && (
        <div className="selbar" role="toolbar" aria-label={t('tags.select')}>
          <div className="selbar-top">
            <strong>{t('tags.chosen', { n: chosen.size })}</strong>
            <button type="button" className="linkbtn" onClick={chooseAllShown}>
              {allShownChosen ? t('tags.unchoose_all') : t('tags.choose_all', { n: shown.length })}
            </button>
          </div>
          <div className="selbar-actions">
            <button type="button" className="btn btn-primary btn-sm" disabled={!chosen.size} onClick={() => setSheet('add')}>{t('tags.add')}</button>
            <button type="button" className="btn btn-sm" disabled={!chosen.size || !removableTags.length} onClick={() => setSheet('remove')}>{t('tags.remove')}</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={stopSelecting}>{t('tags.done')}</button>
          </div>
        </div>
      )}

      {sheet && (
        <TagSheet mode={sheet} songIds={[...chosen]} tags={sheet === 'add' ? tags : removableTags} bandId={member?.band_id}
          onClose={() => setSheet(null)} onDone={onSheetDone} onTagsChanged={reloadTags} />
      )}
    </section>
  )
}
