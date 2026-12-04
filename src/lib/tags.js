import { supabase } from '../supabase'

// SL-05 buoc 2 (US-11): nhan bai. 3 loai, thu tu hien thi co dinh.
export const KINDS = ['language', 'genre', 'program']

export async function loadTags() {
  const { data, error } = await supabase.from('tags')
    .select('id, kind, name, sort_order').eq('is_active', true)
    .order('sort_order').order('name')
  if (error) throw error
  return data
}

export const byKind = (tags) => Object.fromEntries(KINDS.map((k) => [k, tags.filter((t) => t.kind === k)]))

// Nhieu nhan cung loai = HOAC; khac loai = VA. sel: { language: Set, genre: Set, program: Set }
export function matchTags(songTagIds, sel) {
  return KINDS.every((k) => sel[k].size === 0 || [...sel[k]].some((id) => songTagIds.has(id)))
}
