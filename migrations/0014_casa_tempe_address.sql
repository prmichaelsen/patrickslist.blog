-- Migration 0014: C.A.S.A. Tempe is at 5 E 6th St, not 15 E 6th St
-- (patrickslist-validator request, 2027-01-02). Source: casatempe.com, page text
-- and structured data; OpenStreetMap also shows CASA at 5 East 6th Street.
-- lat/lng are not set on this row and stay unset. Map links are built from
-- name + address at render time. updated_at moves so the OG card and the sitemap
-- pick up the change.

INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
SELECT '45A536FE8C2EE629B900A992FF', slug, 'address', address, '5 E 6th St, Tempe, AZ 85281',
  'https://www.casatempe.com/', '"streetAddress":"5 East 6th Street", "postalCode":"85281" (structured data)', 1798855881152, 'patrickslist-worker', 1798855881152
FROM recommendations WHERE slug = 'casa-tempe' AND address = '15 E 6th St, Tempe, AZ 85281';
UPDATE recommendations SET address = '5 E 6th St, Tempe, AZ 85281', updated_at = 1798855881152
WHERE slug = 'casa-tempe' AND address = '15 E 6th St, Tempe, AZ 85281';
