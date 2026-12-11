-- 2026年12月大会の参加者へ切り替えます。
-- 前回大会の卓組、スコア、対局履歴、参加者は完全に削除します。

begin;

alter table public.tournament_settings
  add column if not exists event_started_at timestamptz;

create temporary table event_roster (
  name text primary key,
  sort_order integer not null,
  can_score boolean not null,
  is_guest boolean not null,
  fixed_table text,
  team_code text not null check (team_code in ('A', 'B'))
) on commit drop;

insert into event_roster (name, sort_order, can_score, is_guest, fixed_table, team_code)
values
  ('雛呑ちの', 1, true, true, 'E', 'A'),
  ('日菜むい', 2, false, true, 'J', 'B'),
  ('ひょ', 3, true, false, null, 'B'),
  ('湊羽冷', 4, false, false, null, 'A'),
  ('小湊/Kominato', 5, true, false, null, 'A'),
  ('あおいしもん', 6, true, false, null, 'A'),
  ('のりごはん', 7, true, false, null, 'A'),
  ('skydoll_fox', 8, false, false, null, 'B'),
  ('氷乃ハコ@VPL', 9, true, false, null, 'B'),
  ('りべすと', 10, false, false, null, 'A'),
  ('悠たろー', 11, true, false, null, 'B'),
  ('さやの', 12, true, false, null, 'B'),
  ('藤本GJ', 13, true, false, null, 'A'),
  ('想幻', 14, true, false, null, 'B'),
  ('一期一会@新人vtuber', 15, true, false, null, 'B'),
  ('ガル', 16, true, false, null, 'B'),
  ('咲夜@TAKAHIRO _VT', 17, true, false, null, 'A'),
  ('天然芝w', 18, true, false, null, 'A'),
  ('ちぃーちぃー', 19, true, false, null, 'A'),
  ('紫乃', 20, true, false, null, 'B'),
  ('もちこ', 21, true, false, null, 'B'),
  ('泡沫つなぐ', 22, false, false, null, 'B'),
  ('タカ', 23, true, false, null, 'B'),
  ('すどー', 24, true, false, null, 'B'),
  ('ぴぴ', 25, true, false, null, 'A'),
  ('なぽ', 26, true, false, null, 'A'),
  ('石津浜', 27, true, false, null, 'B'),
  ('さめ', 28, false, false, null, 'B'),
  ('黒猫', 29, false, false, null, 'B'),
  ('あはれ', 30, false, false, null, 'B'),
  ('茶慈 庵 @ぶれーめん', 31, false, false, null, 'B'),
  ('るー', 32, true, false, null, 'A'),
  ('爆運ひよこちゃん', 33, false, false, null, 'B'),
  ('Funya(Shalon)', 34, false, false, null, 'A'),
  ('もょもと', 35, true, false, null, 'A'),
  ('そうまっち', 36, false, false, null, 'B'),
  ('阪奈急行', 37, false, false, null, 'B'),
  ('たいしょ～', 38, true, false, null, 'A'),
  ('ミホノブルゾン', 39, true, false, null, 'A'),
  ('Dappichan', 40, false, false, null, 'A'),
  ('らたきち', 41, true, false, null, 'A'),
  ('シレン', 42, true, false, null, 'A'),
  ('takeru', 43, true, false, null, 'A'),
  ('にゆい', 44, false, false, null, 'A');

delete from public.schedule_assignments
where round_number between 1 and 20;

delete from public.scores
where match_id is not null;

delete from public.matches
where id is not null;

delete from public.participants
where id is not null;

insert into public.participants (
  name,
  can_score,
  active,
  is_guest,
  fixed_table,
  guest_table_preference,
  avoid_player_id,
  avoid_player_id_2,
  avoid_player_id_3,
  team_code,
  sort_order
)
select
  roster.name,
  roster.can_score,
  true,
  roster.is_guest,
  roster.fixed_table,
  null,
  null,
  null,
  null,
  roster.team_code,
  roster.sort_order
from event_roster roster;

update public.tournament_settings
set team_enabled = true,
    team_a_name = '雛呑ちのチーム',
    team_b_name = '日菜むいチーム',
    event_started_at = now(),
    updated_at = now()
where id = 1;

commit;

notify pgrst, 'reload schema';
