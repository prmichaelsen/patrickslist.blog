-- Migration 0005: add verified external_url values to recommendations
-- Applied 2026-12-10

-- Food
UPDATE recommendations SET external_url = 'https://chinobandido.com',       updated_at = unixepoch() * 1000 WHERE slug = 'chino-bandido';
UPDATE recommendations SET external_url = 'https://filibertos.com',          updated_at = unixepoch() * 1000 WHERE slug = 'filibertos';

-- Drink / bars
UPDATE recommendations SET external_url = 'https://www.valleybarphx.com',    updated_at = unixepoch() * 1000 WHERE slug = 'valley-bar';
UPDATE recommendations SET external_url = 'https://seamusmccaffreys.com',     updated_at = unixepoch() * 1000 WHERE slug = 'seamus-mccaffreys';

-- Entertainment
UPDATE recommendations SET external_url = 'https://www.crescentphx.com',     updated_at = unixepoch() * 1000 WHERE slug = 'crescent-ballroom';
UPDATE recommendations SET external_url = 'https://therebellounge.com',       updated_at = unixepoch() * 1000 WHERE slug = 'the-rebel-lounge';
UPDATE recommendations SET external_url = 'https://www.thevanburenphx.com',   updated_at = unixepoch() * 1000 WHERE slug = 'the-van-buren';

-- Outdoors
UPDATE recommendations SET external_url = 'https://dbg.org',                  updated_at = unixepoch() * 1000 WHERE slug = 'desert-botanical-garden';
UPDATE recommendations SET external_url = 'https://goldfieldghosttown.com',   updated_at = unixepoch() * 1000 WHERE slug = 'goldfield-ghost-town';
UPDATE recommendations SET external_url = 'https://www.phoenix.gov/administration/departments/parks/activities-facilities/trails/camelback-mountain',
                                                                               updated_at = unixepoch() * 1000 WHERE slug = 'echo-canyon-trail';
UPDATE recommendations SET external_url = 'https://www.phoenix.gov/administration/departments/parks/activities-facilities/trails/camelback-mountain',
                                                                               updated_at = unixepoch() * 1000 WHERE slug = 'cholla-trail';
