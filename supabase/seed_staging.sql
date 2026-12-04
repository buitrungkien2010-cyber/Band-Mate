-- Chi chay o ban thu (Supabase "Band mate - thu"), SAU cac migration sl01 -> sl04 va TRUOC sl05_tags
-- (sl05_tags tao nhan ban dau cho moi band da co). Tai khoan: Kien tu tao trong Supabase Auth
-- (email test.admin@tamband.local + mat khau), test.member dat mat khau trong app (Quan tri -> Thanh vien).
with b as (insert into public.bands (name) values ('Tam band (bản thử)') returning id)
insert into public.members (band_id, nickname, username, role, main_skill)
select b.id, x.nick, x.uname, x.role, x.skill from b
cross join (values ('Test Admin', 'test.admin', 'admin', 'guitar_rhythm'), ('Test Member', 'test.member', 'member', 'drum')) as x(nick, uname, role, skill);
