-- Migration 0010: street addresses for the four places that had none.
-- Sources, read 2026-12-24: theshop.beer/contact, ottopizza.com,
-- topsliquors.com/contact (official sites); El Pollo Supremo from Apple Maps
-- and menu listings (no official site). updated_at moves so OG cards and the
-- sitemap pick up the change. The Shop is at 1st St and Hardy, not 3rd.

UPDATE recommendations SET address = '922 W 1st St, Tempe, AZ 85281',
  excerpt  = replace(excerpt, 'Hardy and 3rd', 'Hardy and 1st'),
  body_md  = replace(body_md, 'Hardy and 3rd', 'Hardy and 1st'),
  updated_at = 1798149438000 WHERE slug = 'the-shop';
UPDATE recommendations SET address = '804 S Ash Ave, Tempe, AZ 85281',   updated_at = 1798149438000 WHERE slug = 'ottos-pizza';
UPDATE recommendations SET address = '403 W University Dr, Tempe, AZ 85281', updated_at = 1798149438000 WHERE slug = 'taste-of-tops';
UPDATE recommendations SET address = '221 W University Dr, Tempe, AZ 85281', updated_at = 1798149438000 WHERE slug = 'el-pollo-supremo';
