-- 2026年12月大会の参加者へ、強さが均等になるようチームを設定します。
-- 参加者、卓組、スコア、対局履歴は削除しません。

begin;

update public.participants
set team_code = case
  when name in (
    '雛呑ちの', '湊羽冷', '小湊/Kominato', 'あおいしもん', 'のりごはん',
    'りべすと', '藤本GJ', '咲夜@TAKAHIRO _VT', '天然芝w', 'ちぃーちぃー',
    'ぴぴ', 'なぽ', 'るー', 'Funya(Shalon)', 'もょもと', 'たいしょ～',
    'ミホノブルゾン', 'Dappichan', 'らたきち', 'シレン', 'takeru', 'にゆい'
  ) then 'A'
  when name in (
    '日菜むい', 'ひょ', 'skydoll_fox', '氷乃ハコ@VPL', '悠たろー', 'さやの',
    '想幻', '一期一会@新人vtuber', 'ガル', '紫乃', 'もちこ', '泡沫つなぐ',
    'タカ', 'すどー', '石津浜', 'さめ', '黒猫', 'あはれ',
    '茶慈 庵 @ぶれーめん', '爆運ひよこちゃん', 'そうまっち', '阪奈急行'
  ) then 'B'
  else team_code
end;

update public.tournament_settings
set team_enabled = true,
    team_a_name = '雛呑ちのチーム',
    team_b_name = '日菜むいチーム',
    updated_at = now()
where id = 1;

commit;

notify pgrst, 'reload schema';
