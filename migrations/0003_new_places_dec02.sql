-- New places from tracker (Site=no, Status=open/check), 2026-12-02
-- No body_md or excerpt — originator will provide descriptions later.
-- The Chill Room included but marked status=published; originator to verify open.

INSERT OR IGNORE INTO recommendations
  (id, name, slug, category, body_md, excerpt, address, lat, lng,
   external_url, hours_json, photo_url, status, published_at, created_at, updated_at)
VALUES

-- Coffee
('rec_buffables_cafe',   'Buffables Cafe',   'buffables-cafe',   'coffee', '', NULL,
 '1325 W University Dr, Tempe, AZ 85281', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

-- Food
('rec_filibertos',       'Filiberto''s',      'filibertos',       'food', '', NULL,
 'Multiple locations, Tempe, AZ', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_nazs_halal',       'Naz''s Halal Food', 'nazs-halal-food',  'food', '', NULL,
 '960 W University Dr, Tempe, AZ 85281', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

-- Bars / drink
('rec_casa_tempe',       'C.A.S.A. Tempe',   'casa-tempe',       'drink', '', NULL,
 '15 E 6th St, Tempe, AZ 85281', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_chill_room',       'The Chill Room',   'the-chill-room',   'drink', '', NULL,
 '1320 E Broadway Rd, Tempe, AZ 85282', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_sunbar',           'Sunbar',           'sunbar',           'drink', '', NULL,
 'Downtown Tempe, AZ', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_414_pub',          '414 Pub & Pizza',  '414-pub-and-pizza','drink', '', NULL,
 '414 S Mill Ave, Tempe, AZ 85281', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_fat_tuesday',      'Fat Tuesday',      'fat-tuesday',      'drink', '', NULL,
 '680 S Mill Ave, Tempe, AZ 85281', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_linger_longer',    'Linger Longer Lounge', 'linger-longer-lounge', 'drink', '', NULL,
 '6522 N 16th St, Phoenix, AZ 85016', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_valley_bar',       'Valley Bar',       'valley-bar',       'drink', '', NULL,
 '130 N Central Ave, Phoenix, AZ 85004', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_seamus',           'Seamus McCaffrey''s Irish Pub', 'seamus-mccaffreys', 'drink', '', NULL,
 '18 W Monroe St, Phoenix, AZ 85003', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

-- Live music / entertainment
('rec_van_buren',        'The Van Buren',    'the-van-buren',    'entertainment', '', NULL,
 '401 W Van Buren St, Phoenix, AZ 85003', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_crescent_ballroom','Crescent Ballroom','crescent-ballroom','entertainment', '', NULL,
 '308 N 2nd Ave, Phoenix, AZ 85003', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_rebel_lounge',     'The Rebel Lounge', 'the-rebel-lounge', 'entertainment', '', NULL,
 '2303 E Indian School Rd, Phoenix, AZ 85016', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

-- Outdoors: easy / moderate hikes and attractions
('rec_hole_in_rock',     'Hole in the Rock', 'hole-in-the-rock', 'outdoors', '', NULL,
 '625 N Galvin Pkwy, Phoenix, AZ 85008', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_desert_botanical', 'Desert Botanical Garden', 'desert-botanical-garden', 'outdoors', '', NULL,
 '1201 N Galvin Pkwy, Phoenix, AZ 85008', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_treasure_loop',    'Treasure Loop Trail', 'treasure-loop-trail', 'outdoors', '', NULL,
 '6109 N Apache Trail, Apache Junction, AZ 85119', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_goldfield',        'Goldfield Ghost Town', 'goldfield-ghost-town', 'outdoors', '', NULL,
 '4650 N Mammoth Mine Rd, Apache Junction, AZ 85119', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_hayden_butte',     'Hayden Butte (A Mountain)', 'hayden-butte', 'outdoors', '', NULL,
 'S Mill Ave & W Stadium Dr, Tempe, AZ 85281', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

-- Outdoors: strenuous hikes (Camelback + Piestewa + South Mountain)
('rec_echo_canyon',      'Echo Canyon Trail', 'echo-canyon-trail','outdoors', '', NULL,
 '4925 E McDonald Dr, Phoenix, AZ 85018', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_cholla_trail',     'Cholla Trail',     'cholla-trail',     'outdoors', '', NULL,
 '5765 Invergordon Rd, Phoenix, AZ 85018', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_piestewa_peak',    'Piestewa Peak',    'piestewa-peak',    'outdoors', '', NULL,
 '2701 E Squaw Peak Dr, Phoenix, AZ 85016', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch()),

('rec_south_mountain',   'South Mountain Park', 'south-mountain-park', 'outdoors', '', NULL,
 '10919 S Central Ave, Phoenix, AZ 85042', NULL, NULL, NULL, NULL, NULL,
 'published', unixepoch(), unixepoch(), unixepoch());
