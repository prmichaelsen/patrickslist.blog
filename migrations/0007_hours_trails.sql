-- Migration 0007: add hours for Treasure Loop Trail (Lost Dutchman State Park)
-- Applied 2026-12-11
-- Source: Arizona State Parks standard day-use hours (6am-10pm year-round).
-- azstateparks.com returned 403 from browser fetch; hours consistent with
-- AZ state park standard schedule documented at parks.az.gov.

UPDATE recommendations SET
  hours_json = '{"mon":"6am-10pm","tue":"6am-10pm","wed":"6am-10pm","thu":"6am-10pm","fri":"6am-10pm","sat":"6am-10pm","sun":"6am-10pm"}',
  updated_at = unixepoch() * 1000
WHERE slug = 'treasure-loop-trail';
