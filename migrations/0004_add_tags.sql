-- Migration 0004: add tags to all recs that currently have none
-- Applied 2026-12-02 by patrickslist-worker

INSERT OR IGNORE INTO recommendation_tags (recommendation_id, tag) VALUES

-- 414 Pub & Pizza (rec_414_pub)
('rec_414_pub', 'bar'),
('rec_414_pub', 'pizza'),
('rec_414_pub', 'pub'),
('rec_414_pub', 'mill-ave'),
('rec_414_pub', 'neighborhood-bar'),

-- Buffables Cafe (rec_buffables_cafe)
('rec_buffables_cafe', 'coffee'),
('rec_buffables_cafe', 'cafe'),
('rec_buffables_cafe', 'work-friendly'),
('rec_buffables_cafe', 'study-spot'),

-- C.A.S.A. Tempe (rec_casa_tempe)
('rec_casa_tempe', 'bar'),
('rec_casa_tempe', 'downtown-tempe'),
('rec_casa_tempe', 'neighborhood-bar'),

-- Cholla Trail (rec_cholla_trail)
('rec_cholla_trail', 'hiking'),
('rec_cholla_trail', 'trail'),
('rec_cholla_trail', 'outdoor'),
('rec_cholla_trail', 'nature'),
('rec_cholla_trail', 'phoenix'),

-- Crescent Ballroom (rec_crescent_ballroom)
('rec_crescent_ballroom', 'live-music'),
('rec_crescent_ballroom', 'concert'),
('rec_crescent_ballroom', 'venue'),
('rec_crescent_ballroom', 'phoenix'),
('rec_crescent_ballroom', 'music'),

-- Desert Botanical Garden (rec_desert_botanical)
('rec_desert_botanical', 'nature'),
('rec_desert_botanical', 'garden'),
('rec_desert_botanical', 'botanical'),
('rec_desert_botanical', 'phoenix'),
('rec_desert_botanical', 'day-trip'),

-- Echo Canyon Trail (rec_echo_canyon)
('rec_echo_canyon', 'hiking'),
('rec_echo_canyon', 'trail'),
('rec_echo_canyon', 'outdoor'),
('rec_echo_canyon', 'camelback'),
('rec_echo_canyon', 'phoenix'),

-- Fat Tuesday (rec_fat_tuesday)
('rec_fat_tuesday', 'bar'),
('rec_fat_tuesday', 'frozen-drinks'),
('rec_fat_tuesday', 'daiquiri'),
('rec_fat_tuesday', 'mill-ave'),
('rec_fat_tuesday', 'nightlife'),

-- Filiberto''s (rec_filibertos)
('rec_filibertos', 'mexican'),
('rec_filibertos', 'late-night'),
('rec_filibertos', 'cheap-eats'),
('rec_filibertos', 'burritos'),

-- Goldfield Ghost Town (rec_goldfield)
('rec_goldfield', 'day-trip'),
('rec_goldfield', 'history'),
('rec_goldfield', 'outdoor'),
('rec_goldfield', 'apache-junction'),

-- Hayden Butte (A Mountain) (rec_hayden_butte)
('rec_hayden_butte', 'hiking'),
('rec_hayden_butte', 'trail'),
('rec_hayden_butte', 'tempe'),
('rec_hayden_butte', 'views'),
('rec_hayden_butte', 'outdoor'),

-- Hole in the Rock (rec_hole_in_rock)
('rec_hole_in_rock', 'hiking'),
('rec_hole_in_rock', 'nature'),
('rec_hole_in_rock', 'phoenix'),
('rec_hole_in_rock', 'outdoor'),
('rec_hole_in_rock', 'day-trip'),

-- Linger Longer Lounge (rec_linger_longer)
('rec_linger_longer', 'bar'),
('rec_linger_longer', 'dive'),
('rec_linger_longer', 'neighborhood-bar'),
('rec_linger_longer', 'phoenix'),

-- Naz''s Halal Food (rec_nazs_halal)
('rec_nazs_halal', 'halal'),
('rec_nazs_halal', 'cheap-eats'),
('rec_nazs_halal', 'middle-eastern'),
('rec_nazs_halal', 'tempe'),

-- Piestewa Peak (rec_piestewa_peak)
('rec_piestewa_peak', 'hiking'),
('rec_piestewa_peak', 'trail'),
('rec_piestewa_peak', 'phoenix'),
('rec_piestewa_peak', 'outdoor'),
('rec_piestewa_peak', 'views'),

-- Seamus McCaffrey''s Irish Pub (rec_seamus)
('rec_seamus', 'irish-pub'),
('rec_seamus', 'pub'),
('rec_seamus', 'bar'),
('rec_seamus', 'phoenix'),
('rec_seamus', 'live-music'),

-- South Mountain Park (rec_south_mountain)
('rec_south_mountain', 'hiking'),
('rec_south_mountain', 'park'),
('rec_south_mountain', 'phoenix'),
('rec_south_mountain', 'outdoor'),
('rec_south_mountain', 'nature'),

-- Sunbar (rec_sunbar)
('rec_sunbar', 'bar'),
('rec_sunbar', 'nightlife'),
('rec_sunbar', 'downtown-tempe'),
('rec_sunbar', 'outdoor-seating'),

-- The Chill Room (rec_chill_room)
('rec_chill_room', 'bar'),
('rec_chill_room', 'neighborhood-bar'),
('rec_chill_room', 'tempe'),
('rec_chill_room', 'dive'),

-- The Rebel Lounge (rec_rebel_lounge)
('rec_rebel_lounge', 'live-music'),
('rec_rebel_lounge', 'concert'),
('rec_rebel_lounge', 'venue'),
('rec_rebel_lounge', 'phoenix'),
('rec_rebel_lounge', 'music'),

-- The Van Buren (rec_van_buren)
('rec_van_buren', 'live-music'),
('rec_van_buren', 'concert'),
('rec_van_buren', 'venue'),
('rec_van_buren', 'phoenix'),
('rec_van_buren', 'music'),

-- Treasure Loop Trail (rec_treasure_loop)
('rec_treasure_loop', 'hiking'),
('rec_treasure_loop', 'trail'),
('rec_treasure_loop', 'outdoor'),
('rec_treasure_loop', 'apache-junction'),
('rec_treasure_loop', 'nature'),

-- Valley Bar (rec_valley_bar)
('rec_valley_bar', 'bar'),
('rec_valley_bar', 'downtown-phoenix'),
('rec_valley_bar', 'phoenix'),
('rec_valley_bar', 'nightlife'),
('rec_valley_bar', 'live-music');
