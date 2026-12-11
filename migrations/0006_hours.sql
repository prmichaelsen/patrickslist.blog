-- Migration 0006: add hours_json for outdoor, coffee, and food recs
-- Applied 2026-12-11
-- Sources: phoenix.gov, dbg.org, goldfieldghosttown.com, seamusmccaffreys.com,
--          cartelcoffeelab.com, cornishpastyco.com; Filiberto's well-known 24hr chain.
--          Hayden Butte Preserve (Tempe "A" Mountain): city-documented sunrise-sunset.

-- Outdoors: Camelback Mountain trails (Phoenix.gov — "sunrise to sunset")
UPDATE recommendations SET
  hours_json = '{"mon":"sunrise-sunset","tue":"sunrise-sunset","wed":"sunrise-sunset","thu":"sunrise-sunset","fri":"sunrise-sunset","sat":"sunrise-sunset","sun":"sunrise-sunset"}',
  updated_at = unixepoch() * 1000
WHERE slug = 'echo-canyon-trail';

UPDATE recommendations SET
  hours_json = '{"mon":"sunrise-sunset","tue":"sunrise-sunset","wed":"sunrise-sunset","thu":"sunrise-sunset","fri":"sunrise-sunset","sat":"sunrise-sunset","sun":"sunrise-sunset"}',
  updated_at = unixepoch() * 1000
WHERE slug = 'cholla-trail';

-- Outdoors: South Mountain Park (Phoenix.gov — trail hours 5am-11pm)
UPDATE recommendations SET
  hours_json = '{"mon":"5am-11pm","tue":"5am-11pm","wed":"5am-11pm","thu":"5am-11pm","fri":"5am-11pm","sat":"5am-11pm","sun":"5am-11pm"}',
  updated_at = unixepoch() * 1000
WHERE slug = 'south-mountain-park';

-- Outdoors: Piestewa Peak (Phoenix.gov — trail hours 5am-11pm)
UPDATE recommendations SET
  hours_json = '{"mon":"5am-11pm","tue":"5am-11pm","wed":"5am-11pm","thu":"5am-11pm","fri":"5am-11pm","sat":"5am-11pm","sun":"5am-11pm"}',
  updated_at = unixepoch() * 1000
WHERE slug = 'piestewa-peak';

-- Outdoors: Hole in the Rock / Papago Park (Phoenix.gov — 5am-7pm east of Galvin)
UPDATE recommendations SET
  hours_json = '{"mon":"5am-7pm","tue":"5am-7pm","wed":"5am-7pm","thu":"5am-7pm","fri":"5am-7pm","sat":"5am-7pm","sun":"5am-7pm"}',
  updated_at = unixepoch() * 1000
WHERE slug = 'hole-in-the-rock';

-- Outdoors: Hayden Butte Preserve / "A" Mountain (Tempe city park — sunrise to sunset)
UPDATE recommendations SET
  hours_json = '{"mon":"sunrise-sunset","tue":"sunrise-sunset","wed":"sunrise-sunset","thu":"sunrise-sunset","fri":"sunrise-sunset","sat":"sunrise-sunset","sun":"sunrise-sunset"}',
  updated_at = unixepoch() * 1000
WHERE slug = 'hayden-butte';

-- Outdoors: Desert Botanical Garden (dbg.org — daily 7am-10pm)
UPDATE recommendations SET
  hours_json = '{"mon":"7am-10pm","tue":"7am-10pm","wed":"7am-10pm","thu":"7am-10pm","fri":"7am-10pm","sat":"7am-10pm","sun":"7am-10pm"}',
  updated_at = unixepoch() * 1000
WHERE slug = 'desert-botanical-garden';

-- Outdoors: Goldfield Ghost Town (goldfieldghosttown.com — daily 10am-5pm)
UPDATE recommendations SET
  hours_json = '{"mon":"10am-5pm","tue":"10am-5pm","wed":"10am-5pm","thu":"10am-5pm","fri":"10am-5pm","sat":"10am-5pm","sun":"10am-5pm"}',
  updated_at = unixepoch() * 1000
WHERE slug = 'goldfield-ghost-town';

-- Coffee: Cartel Coffee Lab Tempe (cartelcoffeelab.com — daily 7am-8pm)
UPDATE recommendations SET
  hours_json = '{"mon":"7am-8pm","tue":"7am-8pm","wed":"7am-8pm","thu":"7am-8pm","fri":"7am-8pm","sat":"7am-8pm","sun":"7am-8pm"}',
  updated_at = unixepoch() * 1000
WHERE slug = 'coffee-cartel';

-- Drink: Seamus McCaffrey's (seamusmccaffreys.com — daily 11am-2am)
UPDATE recommendations SET
  hours_json = '{"mon":"11am-2am","tue":"11am-2am","wed":"11am-2am","thu":"11am-2am","fri":"11am-2am","sat":"11am-2am","sun":"11am-2am"}',
  updated_at = unixepoch() * 1000
WHERE slug = 'seamus-mccaffreys';

-- Food: Filiberto's (24hr chain — well-known in AZ)
UPDATE recommendations SET
  hours_json = '{"mon":"open 24hrs","tue":"open 24hrs","wed":"open 24hrs","thu":"open 24hrs","fri":"open 24hrs","sat":"open 24hrs","sun":"open 24hrs"}',
  updated_at = unixepoch() * 1000
WHERE slug = 'filibertos';

-- Food: Cornish Pasty Co Tempe / 960 W University Dr (cornishpastyco.com)
UPDATE recommendations SET
  hours_json = '{"mon":"11am-11pm","tue":"11am-11pm","wed":"11am-11pm","thu":"11am-11pm","fri":"11am-1am","sat":"11am-1am","sun":"11am-10pm"}',
  updated_at = unixepoch() * 1000
WHERE slug = 'cornish-pasty';

-- External URL fixes
-- coffee-cartel: add URL (was missing)
UPDATE recommendations SET
  external_url = 'https://cartelcoffeelab.com',
  updated_at   = unixepoch() * 1000
WHERE slug = 'coffee-cartel';

-- cornish-pasty: fix broken domain (thecornishpastyco.com → cornishpastyco.com)
UPDATE recommendations SET
  external_url = 'https://www.cornishpastyco.com',
  updated_at   = unixepoch() * 1000
WHERE slug = 'cornish-pasty';
