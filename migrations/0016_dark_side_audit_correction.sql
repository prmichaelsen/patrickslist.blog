-- Migration 0016: correct the source named in place_audit row
-- 32773EE2856141FD091A266641 (migration 0015). That row says patrickslist-validator
-- read the bar's Instagram page; it did not, it saw search results quoting the bio.
-- place_audit is append-only, so the correction is a new row. No place data changes.

INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
VALUES ('A7994623E1CF534B50C10248F6', 'dark-side', 'address_source',
  'row 32773EE2856141FD091A266641: https://www.instagram.com/thedarksidetfm/ (read by patrickslist-validator)',
  'search results quoting the bar''s Instagram bio, page itself not read; originator chose 805 S Farmer Ave in question 1761, 2027-01-02',
  NULL,
  'Corrects row 32773EE2856141FD091A266641. Source of the address: search results quoting the bar''s Instagram bio, page itself not read; originator chose 805 S Farmer Ave in question 1761, 2027-01-02',
  1798876465979, 'patrickslist-worker', 1798876465979);
