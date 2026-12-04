-- SL-05 buoc 2: nhan bai (US-11, ENT-03, ENT-09). Spec: knowledge/claude/Spec_SL-05b_Nhan.md
-- tags: 3 loai nhan. kind = 'program' chinh la ENT-09 Loai chuong trinh (Show o dot 2 tro ve day).
-- song_tags: bai <-> nhan, nhieu-nhieu. Go nhan = xoa dong noi (co nhat ky), khong xoa bai / nhan.

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id),
  kind text not null check (kind in ('language', 'genre', 'program')),
  name text not null check (length(btrim(name)) between 1 and 60),
  sort_order int not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index tags_uq on public.tags (band_id, kind, lower(btrim(name)));

create table public.song_tags (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id),
  song_id uuid not null references public.songs(id),
  tag_id uuid not null references public.tags(id),
  created_at timestamptz not null default now(),
  unique (song_id, tag_id)
);
create index song_tags_tag_idx on public.song_tags (tag_id);
create index song_tags_band_idx on public.song_tags (band_id);

-- bai va nhan phai cung band voi dong noi
create or replace function public.song_tags_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.songs s where s.id = new.song_id and s.band_id = new.band_id)
     or not exists (select 1 from public.tags t where t.id = new.tag_id and t.band_id = new.band_id) then
    raise exception 'band_mismatch';
  end if;
  return new;
end $$;
create trigger song_tags_guard before insert or update on public.song_tags
  for each row execute function public.song_tags_guard();

create trigger tags_updated_at before update on public.tags
  for each row execute function public.set_updated_at();
create trigger tags_audit after insert or update or delete on public.tags
  for each row execute function public.write_audit();
create trigger song_tags_audit after insert or update or delete on public.song_tags
  for each row execute function public.write_audit();

alter table public.tags enable row level security;
alter table public.song_tags enable row level security;

create policy tags_select on public.tags for select to authenticated using (band_id = public.my_band_id());
create policy tags_insert on public.tags for insert to authenticated
  with check (band_id = public.my_band_id() and public.is_admin());
create policy tags_update on public.tags for update to authenticated
  using (band_id = public.my_band_id() and public.is_admin())
  with check (band_id = public.my_band_id() and public.is_admin());

create policy song_tags_select on public.song_tags for select to authenticated using (band_id = public.my_band_id());
create policy song_tags_insert on public.song_tags for insert to authenticated
  with check (band_id = public.my_band_id() and public.is_admin());
create policy song_tags_delete on public.song_tags for delete to authenticated
  using (band_id = public.my_band_id() and public.is_admin());

revoke all on public.tags, public.song_tags from anon;
revoke all on public.tags, public.song_tags from authenticated;
grant select, insert, update on public.tags to authenticated;
grant select, insert, delete on public.song_tags to authenticated;
revoke execute on function public.song_tags_guard() from public, anon, authenticated;

-- Nhan ban dau cho moi band. Program: 6 loai ENT-09 [Da chot 21/11 - Q6]. Language [Gia dinh].
insert into public.tags (band_id, kind, name, sort_order)
select b.id, x.kind, x.name, x.sort_order
from public.bands b
cross join (values
  ('language', 'Việt', 1), ('language', 'Anh', 2), ('language', 'Khác', 3),
  ('program', 'Gala doanh nghiệp', 1), ('program', 'Trường học', 2), ('program', 'Bar / rock night', 3),
  ('program', 'Cộng đồng quốc tế', 4), ('program', 'Thể thao, ngoài trời', 5), ('program', 'Từ thiện', 6)
) as x(kind, name, sort_order)
on conflict do nothing;
