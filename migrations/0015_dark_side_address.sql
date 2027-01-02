-- Migration 0015: Dark Side is at 805 S Farmer Ave, not 717 S Ash Ave.
-- Originator decision (question 1761, 2027-01-02T06:01:06Z): change only the
-- address, keep the hours. lat/lng were approximate seed values for the old
-- address; the new ones are the OpenStreetMap point for 805 S Farmer Ave. Map
-- links are built from name + address at render time. updated_at moves so the OG
-- card and the sitemap pick up the change.

INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT '32773EE2856141FD091A266641', slug, 'address', address, '805 S Farmer Ave, Tempe, AZ 85281',
  'https://www.instagram.com/thedarksidetfm/', 'The Dark Side at the Tempe Farmers Market (read by patrickslist-validator); originator chose 805 S Farmer Ave (question 1761)', 1798876394607, 'patrickslist-worker', 1798876394607
FROM recommendations WHERE slug = 'dark-side' AND address = '717 S Ash Ave, Tempe, AZ 85281';
INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT 'E99293D1A94B88C86489202F9B', slug, 'lat_lng', lat || ',' || lng, '33.4216,-111.9439',
  'https://www.openstreetmap.org/way/483744070', '805, South Farmer Avenue, Tempe, Arizona, 85281 (OpenStreetMap)', 1798876394607, 'patrickslist-worker', 1798876394607
FROM recommendations WHERE slug = 'dark-side' AND address = '717 S Ash Ave, Tempe, AZ 85281';
UPDATE recommendations SET address = '805 S Farmer Ave, Tempe, AZ 85281', lat = 33.4216, lng = -111.9439, updated_at = 1798876394607
WHERE slug = 'dark-side' AND address = '717 S Ash Ave, Tempe, AZ 85281';
