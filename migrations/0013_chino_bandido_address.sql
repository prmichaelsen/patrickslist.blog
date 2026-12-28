-- Migration 0013: Chino Bandido moved; the 19th Ave location closed in May 2021.
-- Originator decision (question 921, 2026-12-28T00:15:39Z), relayed by
-- patrickslist-validator. No first-party source: chinobandido.com refused the
-- request. tripledlife.com reports the move, and OpenStreetMap node 10981827105
-- ("Chino Bandido", 310 West Bell Road) gives the point. Map links are built from
-- name + address at render time. updated_at moves so the OG card and the sitemap
-- pick up the change.

INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT '66AF24AA09BF35FCE1E5B9F64D', slug, 'address', address, '310 W Bell Rd, Phoenix, AZ 85023',
  'https://tripledlife.com/restaurant/chino-bandido/', '19th Ave location closed permanently May 2021; originator chose 310 W Bell Rd (question 921)', 1798452719136, 'patrickslist-worker', 1798452719136
FROM recommendations WHERE slug = 'chino-bandido' AND address = '15414 N 19th Ave, Phoenix, AZ 85023';
INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT '4AEC76C22A07844F25C08FB2FA', slug, 'lat_lng', lat || ',' || lng, '33.6406,-112.0789',
  'https://www.openstreetmap.org/node/10981827105', 'Chino Bandido, 310 West Bell Road, Phoenix, Arizona, 85023 (OpenStreetMap)', 1798452719136, 'patrickslist-worker', 1798452719136
FROM recommendations WHERE slug = 'chino-bandido' AND address = '15414 N 19th Ave, Phoenix, AZ 85023';
UPDATE recommendations SET address = '310 W Bell Rd, Phoenix, AZ 85023', lat = 33.6406, lng = -112.0789, updated_at = 1798452719136
WHERE slug = 'chino-bandido' AND address = '15414 N 19th Ave, Phoenix, AZ 85023';
