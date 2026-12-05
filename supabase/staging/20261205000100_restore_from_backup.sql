-- CHI CHAY O BAN THU ("Band mate - thu"). KHONG dua vao supabase/migrations (ban that khong co ham nay).
-- SL-05 buoc 4: khoi phuc file sao luu .json (weekly-backup, version 1) vao ban thu.
-- Thay toan bo du lieu cua band trong file; giu test.admin / test.member va chuyen sang band do.
-- Thanh vien khoi phuc khong co tai khoan dang nhap (google_user_id / login_user_id = null).
create or replace function public.restore_from_backup(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  tb jsonb := p -> 'tables';
  v_band uuid;
  n jsonb := '{}'::jsonb;
  c int;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if coalesce(p ->> 'version', '') <> '1' or jsonb_typeof(tb) <> 'object' then
    raise exception 'bad_file: khong phai file sao luu Band Mate (.json, version 1)';
  end if;
  if jsonb_typeof(tb -> 'bands') <> 'array' or jsonb_array_length(tb -> 'bands') <> 1 then
    raise exception 'bad_file: file phai co dung 1 band';
  end if;
  if jsonb_typeof(tb -> 'songs') <> 'array' or jsonb_typeof(tb -> 'members') <> 'array' then
    raise exception 'bad_file: thieu bang songs / members';
  end if;
  v_band := (tb -> 'bands' -> 0 ->> 'id')::uuid;

  -- Xoa du lieu cu cua band nay (ban thu), giu tai khoan test
  delete from public.song_tags where band_id = v_band;
  delete from public.tasks where band_id = v_band;
  delete from public.rehearsals where band_id = v_band;
  delete from public.tags where band_id = v_band;
  delete from public.song_versions where band_id = v_band;
  delete from public.songs where band_id = v_band;
  update public.members set band_id = (select id from public.bands where id <> v_band order by created_at limit 1)
    where band_id = v_band and username like 'test.%';
  delete from public.audit_log where band_id = v_band
    or actor_id in (select id from public.members where band_id = v_band);
  delete from public.members where band_id = v_band;

  insert into public.bands (id, name, created_at, updated_at)
  select id, name, created_at, updated_at from jsonb_populate_recordset(null::public.bands, tb -> 'bands')
  on conflict (id) do update set name = excluded.name;

  -- Bo lien ket tai khoan dang nhap ngay tu file (tai khoan that khong co o ban thu)
  insert into public.members select * from jsonb_populate_recordset(null::public.members,
      (select coalesce(jsonb_agg(e - 'google_user_id' - 'login_user_id'), '[]') from jsonb_array_elements(tb -> 'members') e))
    where coalesce(username, '') not like 'test.%';
  get diagnostics c = row_count; n := n || jsonb_build_object('members', c);
  update public.members set band_id = v_band where username like 'test.%';

  insert into public.songs select * from jsonb_populate_recordset(null::public.songs, tb -> 'songs');
  get diagnostics c = row_count; n := n || jsonb_build_object('songs', c);
  insert into public.song_versions select * from jsonb_populate_recordset(null::public.song_versions, coalesce(tb -> 'song_versions', '[]'));
  get diagnostics c = row_count; n := n || jsonb_build_object('song_versions', c);
  insert into public.rehearsals select * from jsonb_populate_recordset(null::public.rehearsals, coalesce(tb -> 'rehearsals', '[]'));
  get diagnostics c = row_count; n := n || jsonb_build_object('rehearsals', c);
  insert into public.tasks select * from jsonb_populate_recordset(null::public.tasks, coalesce(tb -> 'tasks', '[]'));
  get diagnostics c = row_count; n := n || jsonb_build_object('tasks', c);
  insert into public.tags select * from jsonb_populate_recordset(null::public.tags, coalesce(tb -> 'tags', '[]'));
  get diagnostics c = row_count; n := n || jsonb_build_object('tags', c);
  insert into public.song_tags select * from jsonb_populate_recordset(null::public.song_tags, coalesce(tb -> 'song_tags', '[]'));
  get diagnostics c = row_count; n := n || jsonb_build_object('song_tags', c);

  -- Ban sao luu truoc 04/12 chua co nhan: tao nhan ban dau nhu migration sl05_tags
  if not exists (select 1 from public.tags where band_id = v_band) then
    insert into public.tags (band_id, kind, name, sort_order)
    select v_band, x.kind, x.name, x.sort_order from (values
      ('language', 'Việt', 1), ('language', 'Anh', 2), ('language', 'Khác', 3),
      ('program', 'Gala doanh nghiệp', 1), ('program', 'Trường học', 2), ('program', 'Bar / rock night', 3),
      ('program', 'Cộng đồng quốc tế', 4), ('program', 'Thể thao, ngoài trời', 5), ('program', 'Từ thiện', 6)
    ) as x(kind, name, sort_order);
  end if;

  return n || jsonb_build_object('band_id', v_band);
end $$;

revoke execute on function public.restore_from_backup(jsonb) from public, anon;
grant execute on function public.restore_from_backup(jsonb) to authenticated;
