-- Migration 0011: correct five wrong street addresses (patrickslist-validator
-- request, 2026-12-25). Sources are each business's own site. lat/lng were
-- approximate seed values for the old addresses; the new ones are OpenStreetMap
-- points for the new addresses. Map links are built from name + address at
-- render time, so nothing else is stored. place_audit keeps old and new values.
-- updated_at moves so OG cards and the sitemap pick up the change.

INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT '3D3FE4B512118FCBD3BD7CF3BC', slug, 'address', address, '850 S Ash Ave, Tempe, AZ 85281',
  'https://caseymoores.com', 'Casey Moores Oyster House 850 South Ash Avenue, Tempe, Arizona 85281', 1798213815000, 'patrickslist-worker', 1798213912738
FROM recommendations WHERE slug = 'casey-moores' AND address = '914 S Mill Ave, Tempe, AZ 85281';
INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT 'CDB91496A21422CB620219F9AA', slug, 'lat_lng', lat || ',' || lng, '33.4207,-111.9427',
  'https://nominatim.openstreetmap.org/', 'OpenStreetMap Nominatim point for 850 S Ash Ave, Tempe, AZ 85281', 1798213815000, 'patrickslist-worker', 1798213912738
FROM recommendations WHERE slug = 'casey-moores' AND address = '914 S Mill Ave, Tempe, AZ 85281';
UPDATE recommendations SET address = '850 S Ash Ave, Tempe, AZ 85281', lat = 33.4207, lng = -111.9427, updated_at = 1798213912738
WHERE slug = 'casey-moores' AND address = '914 S Mill Ave, Tempe, AZ 85281';

INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT '46D5BA71895A9F20B76FD65229', slug, 'address', address, '20 W 6th St, Tempe, AZ 85281',
  'https://www.snakesandlattes.com/tempe', 'FIND US: 20 W 6th St (read by patrickslist-validator)', 1798213815000, 'patrickslist-worker', 1798213912738
FROM recommendations WHERE slug = 'snakes-and-lattes' AND address = '316 S Mill Ave, Tempe, AZ 85281';
INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT 'E75883B6DDA2436456E6F400B9', slug, 'lat_lng', lat || ',' || lng, '33.4245,-111.941',
  'https://nominatim.openstreetmap.org/', 'OpenStreetMap Nominatim point for 20 W 6th St, Tempe, AZ 85281', 1798213815000, 'patrickslist-worker', 1798213912738
FROM recommendations WHERE slug = 'snakes-and-lattes' AND address = '316 S Mill Ave, Tempe, AZ 85281';
UPDATE recommendations SET address = '20 W 6th St, Tempe, AZ 85281', lat = 33.4245, lng = -111.941, updated_at = 1798213912738
WHERE slug = 'snakes-and-lattes' AND address = '316 S Mill Ave, Tempe, AZ 85281';

INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT '12462AA63B43B6AF54E0784F0C', slug, 'address', address, '227 W University Dr, Tempe, AZ 85281',
  'https://buffaloexchange.com/location/tempe-phoenix/', 'Phoenix - Tempe 227 W University Dr, Tempe, Arizona 85281', 1798213815000, 'patrickslist-worker', 1798213912738
FROM recommendations WHERE slug = 'buffalo-exchange' AND address = '730 S Mill Ave, Tempe, AZ 85281';
INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT 'A9824645CB4678C0056B82E982', slug, 'lat_lng', lat || ',' || lng, '33.4217,-111.9432',
  'https://nominatim.openstreetmap.org/', 'OpenStreetMap Nominatim point for 227 W University Dr, Tempe, AZ 85281', 1798213815000, 'patrickslist-worker', 1798213912738
FROM recommendations WHERE slug = 'buffalo-exchange' AND address = '730 S Mill Ave, Tempe, AZ 85281';
UPDATE recommendations SET address = '227 W University Dr, Tempe, AZ 85281', lat = 33.4217, lng = -111.9432, updated_at = 1798213912738
WHERE slug = 'buffalo-exchange' AND address = '730 S Mill Ave, Tempe, AZ 85281';

INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT 'EAC60262065B7C6A940F1378EB', slug, 'address', address, '810 S Ash Ave, Tempe, AZ 85281',
  'https://www.cartelroasting.co/pages/location/tempe-maple-ash', 'Tempe Maple Ash location: 810 S Ash Ave (read by patrickslist-validator; also https://cartel-9.myshopify.com/pages/locations)', 1798213815000, 'patrickslist-worker', 1798213912738
FROM recommendations WHERE slug = 'coffee-cartel' AND address = '711 S Ash Ave, Tempe, AZ 85281';
INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT '7DEDE2BC28B936D7645A48F513', slug, 'lat_lng', lat || ',' || lng, '33.4217,-111.9425',
  'https://nominatim.openstreetmap.org/', 'OpenStreetMap Nominatim point for 810 S Ash Ave, Tempe, AZ 85281', 1798213815000, 'patrickslist-worker', 1798213912738
FROM recommendations WHERE slug = 'coffee-cartel' AND address = '711 S Ash Ave, Tempe, AZ 85281';
UPDATE recommendations SET address = '810 S Ash Ave, Tempe, AZ 85281', lat = 33.4217, lng = -111.9425, updated_at = 1798213912738
WHERE slug = 'coffee-cartel' AND address = '711 S Ash Ave, Tempe, AZ 85281';

INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT 'B9AF56D5A7908E2F05550C57FA', slug, 'address', address, '960 W University Dr #103, Tempe, AZ 85281',
  'https://www.cornishpastyco.com/locations/', 'TEMPE (480) 894-6261 960 W. University Dr. #103 Tempe, AZ 85281', 1798213815000, 'patrickslist-worker', 1798213912738
FROM recommendations WHERE slug = 'cornish-pasty' AND address = '1941 E Apache Blvd, Tempe, AZ 85281';
INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT 'D27EECFD385E6C4D9D3FD6ED56', slug, 'lat_lng', lat || ',' || lng, '33.4227,-111.9511',
  'https://nominatim.openstreetmap.org/', 'OpenStreetMap Nominatim point for 960 W University Dr #103, Tempe, AZ 85281', 1798213815000, 'patrickslist-worker', 1798213912738
FROM recommendations WHERE slug = 'cornish-pasty' AND address = '1941 E Apache Blvd, Tempe, AZ 85281';
UPDATE recommendations SET address = '960 W University Dr #103, Tempe, AZ 85281', lat = 33.4227, lng = -111.9511, updated_at = 1798213912738
WHERE slug = 'cornish-pasty' AND address = '1941 E Apache Blvd, Tempe, AZ 85281';
