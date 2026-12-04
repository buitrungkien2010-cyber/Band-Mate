import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase'
import { KINDS, byKind } from '../lib/tags'

// Hop Gan nhan / Go nhan cho nhieu bai (US-11). Chi Admin mo duoc.
// mode 'add': them nhan, khong dong cham nhan cu. mode 'remove': go nhan da chon khoi cac bai.
// Admin them nhan moi / doi ten nhan ngay trong hop (ENT-09, Q6).
export default function TagSheet({ mode, songIds, tags, bandId, onClose, onDone, onTagsChanged }) {
  const { t } = useTranslation()
  const [picked, setPicked] = useState(new Set())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [newName, setNewName] = useState({})
  const [editing, setEditing] = useState(false)
  const groups = byKind(tags)

  const toggle = (id) => setPicked((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n })

  async function addTag(kind) {
    const name = (newName[kind] || '').trim()
    if (!name) return
    setErr('')
    const { data, error } = await supabase.from('tags').insert({ band_id: bandId, kind, name }).select('id').single()
    if (error) { setErr(error.code === '23505' ? t('tags.dup') : error.message); return }
    setNewName((s) => ({ ...s, [kind]: '' }))
    await onTagsChanged()
    setPicked((p) => new Set(p).add(data.id))
  }

  async function rename(tag, name) {
    name = name.trim()
    if (!name || name === tag.name) return
    const { error } = await supabase.from('tags').update({ name }).eq('id', tag.id)
    if (error) { setErr(error.code === '23505' ? t('tags.dup') : error.message); return }
    await onTagsChanged()
  }

  async function apply() {
    if (!picked.size) return
    setBusy(true); setErr('')
    const ids = [...picked]
    let error
    if (mode === 'add') {
      const rows = songIds.flatMap((s) => ids.map((tg) => ({ band_id: bandId, song_id: s, tag_id: tg })))
      ;({ error } = await supabase.from('song_tags').upsert(rows, { onConflict: 'song_id,tag_id', ignoreDuplicates: true }))
    } else {
      ;({ error } = await supabase.from('song_tags').delete().in('song_id', songIds).in('tag_id', ids))
    }
    setBusy(false)
    if (error) { setErr(error.message); return }
    onDone(t(mode === 'add' ? 'tags.added' : 'tags.removed', { tags: ids.length, songs: songIds.length }))
  }

  return (
    <div className="sheet-bg" role="presentation" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={t(mode === 'add' ? 'tags.add_title' : 'tags.remove_title')}
        onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2>{t(mode === 'add' ? 'tags.add_title' : 'tags.remove_title')}</h2>
          <button type="button" className="btn-x" aria-label={t('tags.close')} onClick={onClose}>×</button>
        </div>
        <p className="muted small">{t('tags.for_songs', { n: songIds.length })}</p>

        {KINDS.map((k) => (
          <div key={k} className="tag-group">
            <div className="card-title">{t(`tags.kind_${k}`)}</div>
            <div className="chips wrap">
              {groups[k].map((tg) => editing ? (
                <input key={tg.id} className="chip-edit" defaultValue={tg.name} aria-label={t('tags.rename')}
                  onBlur={(e) => rename(tg, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} />
              ) : (
                <button key={tg.id} type="button" className={`chip ${picked.has(tg.id) ? 'on' : ''}`}
                  aria-pressed={picked.has(tg.id)} onClick={() => toggle(tg.id)}>{tg.name}</button>
              ))}
              {groups[k].length === 0 && <span className="muted small">{t('tags.none_yet')}</span>}
            </div>
            {mode === 'add' && !editing && (
              <div className="cell-row tag-new">
                <input value={newName[k] || ''} placeholder={t('tags.new_ph')} aria-label={t('tags.new_ph')}
                  onChange={(e) => setNewName((s) => ({ ...s, [k]: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(k) } }} />
                <button type="button" className="btn btn-sm" onClick={() => addTag(k)} disabled={!(newName[k] || '').trim()}>+ {t('tags.new')}</button>
              </div>
            )}
          </div>
        ))}

        {err && <p className="alert">{t('app.error', { msg: err })}</p>}

        <div className="sheet-actions">
          {mode === 'add' && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing((e) => !e)}>
              {editing ? t('tags.edit_done') : t('tags.edit_names')}
            </button>
          )}
          {!editing && (
            <button type="button" className="btn btn-primary" disabled={busy || !picked.size} onClick={apply}>
              {busy ? t('app.loading') : t(mode === 'add' ? 'tags.apply_add' : 'tags.apply_remove', { n: picked.size })}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
