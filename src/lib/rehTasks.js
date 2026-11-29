// Nhan xet gan voi BAI, khong gan voi buoi tap (Kien chot 29/11).
// Trang buoi tap hien nhan xet cua cac bai DANG co trong buoi:
//  - nhan xet ghi o buoi nay (moi trang thai), va
//  - nhan xet con mo ghi o buoi truoc (Chua gan / Dang sua / Cho kiem tra) cua cung bai.
// Nhan xet chung ("Chung ca buoi", khong co bai) van thuoc buoi da ghi.
// Bo bai khoi buoi -> nhan xet cua bai do an khoi trang buoi tap, van con o man Viec; them bai lai -> hien lai.
// rehearsal_id giu nghia "ghi o buoi nao" de tinh K2, khong doi.

export const REH_TASK_SELECT = '*, song_versions(song_id, label, song_key, songs(title)), rehearsals!tasks_rehearsal_id_fkey(starts_at)'

// song_version_ids cua buoi tap -> Set song_id
export function songIdSet(versionIds, versionToSong) {
  return new Set((versionIds || []).map((v) => versionToSong[v]).filter(Boolean))
}

export function tasksForRehearsal(tasks, rehearsalId, songIds) {
  return (tasks || []).filter((k) => {
    if (k.status === 'cancelled') return false
    if (!k.song_version_id) return k.rehearsal_id === rehearsalId
    const sid = k.song_versions?.song_id
    if (!sid || !songIds.has(sid)) return false
    return k.rehearsal_id === rehearsalId || k.status !== 'closed'
  })
}
