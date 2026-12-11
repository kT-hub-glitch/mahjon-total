-- 2026年12月大会の参加者へ切り替えます。
-- 過去の対局データは削除せず、event_started_at より前を現大会の集計対象外にします。

begin;

alter table public.tournament_settings
  add column if not exists event_started_at timestamptz;

create temporary table event_roster (
  name text primary key,
  sort_order integer not null,
  can_score boolean not null,
  is_guest boolean not null,
  fixed_table text
) on commit drop;

insert into event_roster (name, sort_order, can_score, is_guest, fixed_table)
values
  ('雛呑ちの', 1, true, true, 'E'),
  ('日菜むい', 2, false, true, 'J'),
  ('ひょ', 3, true, false, null),
  ('湊羽冷', 4, false, false, null),
  ('小湊/Kominato', 5, true, false, null),
  ('あおいしもん', 6, true, false, null),
  ('のりごはん', 7, true, false, null),
  ('skydoll_fox', 8, false, false, null),
  ('氷乃ハコ@VPL', 9, true, false, null),
  ('りべすと', 10, false, false, null),
  ('悠たろー', 11, true, false, null),
  ('さやの', 12, true, false, null),
  ('藤本GJ', 13, true, false, null),
  ('想幻', 14, true, false, null),
  ('一期一会@新人vtuber', 15, true, false, null),
  ('ガル', 16, true, false, null),
  ('咲夜@TAKAHIRO _VT', 17, true, false, null),
  ('天然芝w', 18, true, false, null),
  ('ちぃーちぃー', 19, true, false, null),
  ('紫乃', 20, true, false, null),
  ('もちこ', 21, true, false, null),
  ('泡沫つなぐ', 22, false, false, null),
  ('タカ', 23, true, false, null),
  ('すどー', 24, true, false, null),
  ('ぴぴ', 25, true, false, null),
  ('なぽ', 26, true, false, null),
  ('石津浜', 27, true, false, null),
  ('さめ', 28, false, false, null),
  ('黒猫', 29, false, false, null),
  ('あはれ', 30, false, false, null),
  ('茶慈 庵 @ぶれーめん', 31, false, false, null),
  ('るー', 32, true, false, null),
  ('爆運ひよこちゃん', 33, false, false, null),
  ('Funya(Shalon)', 34, false, false, null),
  ('もょもと', 35, true, false, null),
  ('そうまっち', 36, false, false, null),
  ('阪奈急行', 37, false, false, null),
  ('たいしょ～', 38, true, false, null),
  ('ミホノブルゾン', 39, true, false, null),
  ('Dappichan', 40, false, false, null),
  ('らたきち', 41, true, false, null),
  ('シレン', 42, true, false, null),
  ('takeru', 43, true, false, null),
  ('にゆい', 44, false, false, null);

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
  null,
  roster.sort_order
from event_roster roster
where not exists (
  select 1 from public.participants participant where participant.name = roster.name
);

update public.participants participant
set active = true,
    can_score = roster.can_score,
    is_guest = roster.is_guest,
    fixed_table = roster.fixed_table,
    guest_table_preference = null,
    avoid_player_id = null,
    avoid_player_id_2 = null,
    avoid_player_id_3 = null,
    team_code = null,
    sort_order = roster.sort_order
from event_roster roster
where participant.name = roster.name;

update public.participants participant
set active = false,
    is_guest = false,
    fixed_table = null,
    guest_table_preference = null,
    avoid_player_id = null,
    avoid_player_id_2 = null,
    avoid_player_id_3 = null,
    team_code = null
where not exists (
  select 1 from event_roster roster where roster.name = participant.name
);

update public.tournament_settings
set team_enabled = false,
    event_started_at = now(),
    updated_at = now()
where id = 1;

delete from public.schedule_assignments
where round_number between 1 and 20;

commit;

notify pgrst, 'reload schema';
