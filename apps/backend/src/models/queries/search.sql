/*
 * Epic 10: Search Functionality
 * Full-text search queries and search history management
 */

/* @name FullTextSearchFriends */
WITH matching_friends AS (
    SELECT DISTINCT ON (c.id)
        c.id,
        c.external_id,
        c.display_name,
        c.photo_thumbnail_url,
        c.is_deceased,
        -- Get primary professional info
        (SELECT ph.organization FROM friends.friend_professional_history ph WHERE ph.friend_id = c.id AND ph.is_primary = true LIMIT 1) as organization,
        (SELECT ph.job_title FROM friends.friend_professional_history ph WHERE ph.friend_id = c.id AND ph.is_primary = true LIMIT 1) as job_title,
        (SELECT ph.notes FROM friends.friend_professional_history ph WHERE ph.friend_id = c.id AND ph.is_primary = true LIMIT 1) as work_notes,
        -- Calculate relevance score from full-text search
        COALESCE(ts_rank(c.search_vector, websearch_to_tsquery('german', :query)), 0) as fts_rank,
        -- Determine match source (using joined tables for efficiency)
        CASE
            WHEN c.search_vector @@ websearch_to_tsquery('german', :query) THEN 'friend'
            WHEN e.id IS NOT NULL THEN 'email'
            WHEN p.id IS NOT NULL THEN 'phone'
            WHEN r.id IS NOT NULL OR m.id IS NOT NULL OR fn.id IS NOT NULL THEN 'notes'
            ELSE NULL
        END as match_source
    FROM friends.friends c
    INNER JOIN auth.users u ON c.user_id = u.id
    -- LEFT JOINs for efficient matching (avoids correlated subqueries)
    LEFT JOIN friends.friend_emails e
        ON e.friend_id = c.id AND e.email_address ILIKE :wildcardQuery
    LEFT JOIN friends.friend_phones p
        ON p.friend_id = c.id
        AND regexp_replace(:query, '[^0-9]', '', 'g') != ''  -- Only match if query has digits
        AND p.phone_digits LIKE '%' || regexp_replace(:query, '[^0-9]', '', 'g') || '%'
    LEFT JOIN friends.friend_relationships r
        ON r.friend_id = c.id AND r.notes ILIKE :wildcardQuery
    LEFT JOIN friends.friend_met_info m
        ON m.friend_id = c.id AND m.met_context ILIKE :wildcardQuery
    LEFT JOIN friends.friend_notes fn
        ON fn.friend_id = c.id
        AND (fn.search_vector @@ websearch_to_tsquery('german', :query) OR fn.content ILIKE :wildcardQuery)
    WHERE u.external_id = :userExternalId
      AND c.deleted_at IS NULL
      AND (
          -- Full-text search on friend fields
          c.search_vector @@ websearch_to_tsquery('german', :query)
          -- Partial/prefix matching on display_name (for queries like "Kür" matching "Kürzer")
          OR c.display_name ILIKE :wildcardQuery
          -- OR matches from joined tables
          OR e.id IS NOT NULL
          OR p.id IS NOT NULL
          OR r.id IS NOT NULL
          OR m.id IS NOT NULL
          OR fn.id IS NOT NULL
      )
    -- Deterministic winner per friend: without this ORDER BY the DISTINCT ON
    -- row (and therefore match_source) is arbitrary between identical requests.
    ORDER BY c.id, match_source
),
page AS (
    -- Apply the row limit before the per-row headline work in the final SELECT
    SELECT mc.id,
           mc.external_id,
           mc.display_name,
           mc.photo_thumbnail_url,
           mc.is_deceased,
           mc.organization,
           mc.job_title,
           mc.work_notes,
           mc.fts_rank,
           mc.match_source
    FROM matching_friends mc
    ORDER BY mc.fts_rank DESC, mc.display_name ASC
    LIMIT :limit
)
SELECT
    sr.external_id,
    sr.display_name,
    sr.photo_thumbnail_url,
    sr.is_deceased,
    sr.organization,
    sr.job_title,
    sr.fts_rank as rank,
    sr.match_source,
    -- Generate headline/snippet for matched content (page rows only)
    ts_headline(
        'german',
        COALESCE(sr.display_name, '') || ' ' ||
        COALESCE(sr.organization, '') || ' ' ||
        COALESCE(sr.work_notes, ''),
        websearch_to_tsquery('german', :query),
        'StartSel=<mark>, StopSel=</mark>, MaxWords=15, MinWords=5, HighlightAll=false'
    ) as headline,
    -- Get primary email
    (SELECT e.email_address FROM friends.friend_emails e
     WHERE e.friend_id = sr.id AND e.is_primary = true LIMIT 1) as primary_email,
    -- Get primary phone
    (SELECT p.phone_number FROM friends.friend_phones p
     WHERE p.friend_id = sr.id AND p.is_primary = true LIMIT 1) as primary_phone
FROM page sr
ORDER BY sr.fts_rank DESC, sr.display_name ASC;


/* @name PaginatedFullTextSearch */
WITH matching_friends AS (
    SELECT DISTINCT ON (c.id)
        c.id,
        c.external_id,
        c.display_name,
        c.photo_thumbnail_url,
        c.is_deceased,
        -- Get primary professional info
        (SELECT ph.organization FROM friends.friend_professional_history ph WHERE ph.friend_id = c.id AND ph.is_primary = true LIMIT 1) as organization,
        (SELECT ph.job_title FROM friends.friend_professional_history ph WHERE ph.friend_id = c.id AND ph.is_primary = true LIMIT 1) as job_title,
        (SELECT ph.notes FROM friends.friend_professional_history ph WHERE ph.friend_id = c.id AND ph.is_primary = true LIMIT 1) as work_notes,
        c.created_at,
        c.updated_at,
        -- Calculate relevance score from full-text search
        COALESCE(ts_rank(c.search_vector, websearch_to_tsquery('german', :query)), 0) as fts_rank,
        -- Determine match source (using joined tables for efficiency)
        CASE
            WHEN c.search_vector @@ websearch_to_tsquery('german', :query) THEN 'friend'
            WHEN e.id IS NOT NULL THEN 'email'
            WHEN p.id IS NOT NULL THEN 'phone'
            WHEN r.id IS NOT NULL OR m.id IS NOT NULL OR fn.id IS NOT NULL THEN 'notes'
            ELSE NULL
        END as match_source
    FROM friends.friends c
    INNER JOIN auth.users u ON c.user_id = u.id
    -- LEFT JOINs for efficient matching (avoids correlated subqueries)
    LEFT JOIN friends.friend_emails e
        ON e.friend_id = c.id AND e.email_address ILIKE :wildcardQuery
    LEFT JOIN friends.friend_phones p
        ON p.friend_id = c.id
        AND regexp_replace(:query, '[^0-9]', '', 'g') != ''  -- Only match if query has digits
        AND p.phone_digits LIKE '%' || regexp_replace(:query, '[^0-9]', '', 'g') || '%'
    LEFT JOIN friends.friend_relationships r
        ON r.friend_id = c.id AND r.notes ILIKE :wildcardQuery
    LEFT JOIN friends.friend_met_info m
        ON m.friend_id = c.id AND m.met_context ILIKE :wildcardQuery
    LEFT JOIN friends.friend_notes fn
        ON fn.friend_id = c.id
        AND (fn.search_vector @@ websearch_to_tsquery('german', :query) OR fn.content ILIKE :wildcardQuery)
    WHERE u.external_id = :userExternalId
      AND c.deleted_at IS NULL
      AND (
          -- Full-text search on friend fields
          c.search_vector @@ websearch_to_tsquery('german', :query)
          -- Partial/prefix matching on display_name (for queries like "Kür" matching "Kürzer")
          OR c.display_name ILIKE :wildcardQuery
          -- OR matches from joined tables
          OR e.id IS NOT NULL
          OR p.id IS NOT NULL
          OR r.id IS NOT NULL
          OR m.id IS NOT NULL
          OR fn.id IS NOT NULL
      )
    -- Deterministic winner per friend (see FullTextSearchFriends)
    ORDER BY c.id, match_source
),
total_count AS (
    SELECT COUNT(*)::int as count FROM matching_friends
),
sorted_results AS (
    -- Only ids, rank and sort keys here; the headline runs after LIMIT/OFFSET
    SELECT
        mc.id,
        mc.external_id,
        mc.display_name,
        mc.photo_thumbnail_url,
        mc.is_deceased,
        mc.organization,
        mc.job_title,
        mc.work_notes,
        mc.created_at,
        mc.updated_at,
        mc.fts_rank,
        mc.match_source,
        row_number() OVER (
            ORDER BY
                CASE WHEN :sortBy = 'relevance' AND :sortOrder = 'desc' THEN mc.fts_rank END DESC,
                CASE WHEN :sortBy = 'relevance' AND :sortOrder = 'asc' THEN mc.fts_rank END ASC,
                CASE WHEN :sortBy = 'display_name' AND :sortOrder = 'asc' THEN mc.display_name END ASC,
                CASE WHEN :sortBy = 'display_name' AND :sortOrder = 'desc' THEN mc.display_name END DESC,
                CASE WHEN :sortBy = 'created_at' AND :sortOrder = 'desc' THEN mc.created_at END DESC,
                CASE WHEN :sortBy = 'created_at' AND :sortOrder = 'asc' THEN mc.created_at END ASC,
                CASE WHEN :sortBy = 'updated_at' AND :sortOrder = 'desc' THEN mc.updated_at END DESC,
                CASE WHEN :sortBy = 'updated_at' AND :sortOrder = 'asc' THEN mc.updated_at END ASC,
                mc.display_name ASC
        ) as sort_position
    FROM matching_friends mc
    ORDER BY sort_position
    LIMIT :pageSize
    OFFSET :offset
)
SELECT
    sr.external_id,
    sr.display_name,
    sr.photo_thumbnail_url,
    sr.is_deceased,
    sr.organization,
    sr.job_title,
    sr.fts_rank as rank,
    sr.match_source,
    -- Generate headline/snippet for matched content (page rows only)
    ts_headline(
        'german',
        COALESCE(sr.display_name, '') || ' ' ||
        COALESCE(sr.organization, '') || ' ' ||
        COALESCE(sr.work_notes, ''),
        websearch_to_tsquery('german', :query),
        'StartSel=<mark>, StopSel=</mark>, MaxWords=15, MinWords=5, HighlightAll=false'
    ) as headline,
    -- Get primary email
    (SELECT e.email_address FROM friends.friend_emails e
     WHERE e.friend_id = sr.id AND e.is_primary = true LIMIT 1) as primary_email,
    -- Get primary phone
    (SELECT p.phone_number FROM friends.friend_phones p
     WHERE p.friend_id = sr.id AND p.is_primary = true LIMIT 1) as primary_phone,
    tc.count as total_count
FROM sorted_results sr
CROSS JOIN total_count tc
ORDER BY sr.sort_position;


/* @name GetRecentSearches */
SELECT sh.query, sh.searched_at
FROM friends.search_history sh
INNER JOIN auth.users u ON sh.user_id = u.id
WHERE u.external_id = :userExternalId
ORDER BY sh.searched_at DESC
LIMIT :limit;


/* @name AddRecentSearch */
INSERT INTO friends.search_history (user_id, query, searched_at)
SELECT u.id, :query, CURRENT_TIMESTAMP
FROM auth.users u
WHERE u.external_id = :userExternalId
ON CONFLICT (user_id, query)
DO UPDATE SET searched_at = CURRENT_TIMESTAMP
RETURNING id, query, searched_at;


/* @name DeleteRecentSearch */
DELETE FROM friends.search_history sh
USING auth.users u
WHERE sh.user_id = u.id
  AND u.external_id = :userExternalId
  AND sh.query = :query
RETURNING sh.id;


/* @name ClearRecentSearches */
DELETE FROM friends.search_history sh
USING auth.users u
WHERE sh.user_id = u.id
  AND u.external_id = :userExternalId
RETURNING sh.id;


/* @name FacetedSearch */
WITH base_matches AS (
    -- Base query matching friends via FTS and other search methods
    -- Uses LEFT JOINs for efficient matching (avoids correlated subqueries)
    SELECT DISTINCT c.id
    FROM friends.friends c
    INNER JOIN auth.users u ON c.user_id = u.id
    LEFT JOIN friends.friend_emails e
        ON e.friend_id = c.id AND e.email_address ILIKE :wildcardQuery
    LEFT JOIN friends.friend_phones p
        ON p.friend_id = c.id
        AND regexp_replace(:query, '[^0-9]', '', 'g') != ''  -- Only match if query has digits
        AND p.phone_digits LIKE '%' || regexp_replace(:query, '[^0-9]', '', 'g') || '%'
    LEFT JOIN friends.friend_relationships r
        ON r.friend_id = c.id AND r.notes ILIKE :wildcardQuery
    LEFT JOIN friends.friend_met_info m
        ON m.friend_id = c.id AND m.met_context ILIKE :wildcardQuery
    LEFT JOIN friends.friend_notes fn
        ON fn.friend_id = c.id
        AND (fn.search_vector @@ websearch_to_tsquery('german', :query) OR fn.content ILIKE :wildcardQuery)
    WHERE u.external_id = :userExternalId
      AND c.deleted_at IS NULL
      AND (
          c.search_vector @@ websearch_to_tsquery('german', :query)
          -- Partial/prefix matching on display_name (for queries like "Kür" matching "Kürzer")
          OR c.display_name ILIKE :wildcardQuery
          OR e.id IS NOT NULL
          OR p.id IS NOT NULL
          OR r.id IS NOT NULL
          OR m.id IS NOT NULL
          OR fn.id IS NOT NULL
      )
),
filtered_matches AS (
    -- Apply facet filters to base matches
    SELECT bm.id
    FROM base_matches bm
    INNER JOIN friends.friends c ON c.id = bm.id
    WHERE
        -- Country filter (NULL array means no filter)
        (:filterCountry::text[] IS NULL OR EXISTS (
            SELECT 1 FROM friends.friend_addresses a
            WHERE a.friend_id = c.id AND a.country = ANY(:filterCountry)
        ))
        -- City filter
        AND (:filterCity::text[] IS NULL OR EXISTS (
            SELECT 1 FROM friends.friend_addresses a
            WHERE a.friend_id = c.id AND a.city = ANY(:filterCity)
        ))
        -- Organization filter (from professional history)
        AND (:filterOrganization::text[] IS NULL OR EXISTS (
            SELECT 1 FROM friends.friend_professional_history ph
            WHERE ph.friend_id = c.id AND ph.organization = ANY(:filterOrganization)
        ))
        -- Job title filter (from professional history)
        AND (:filterJobTitle::text[] IS NULL OR EXISTS (
            SELECT 1 FROM friends.friend_professional_history ph
            WHERE ph.friend_id = c.id AND ph.job_title = ANY(:filterJobTitle)
        ))
        -- Department filter (from professional history)
        AND (:filterDepartment::text[] IS NULL OR EXISTS (
            SELECT 1 FROM friends.friend_professional_history ph
            WHERE ph.friend_id = c.id AND ph.department = ANY(:filterDepartment)
        ))
        -- Relationship category filter
        AND (:filterRelationshipCategory::text[] IS NULL OR EXISTS (
            SELECT 1 FROM friends.friend_relationships rel
            INNER JOIN friends.relationship_types rt ON rel.relationship_type_id = rt.id
            WHERE rel.friend_id = c.id AND rt.category = ANY(:filterRelationshipCategory)
        ))
        -- Circles filter: supports circle IDs and 'no-circle' for friends without circles
        AND (:filterCircles::text[] IS NULL OR (
            -- Check for 'no-circle' filter
            ('no-circle' = ANY(:filterCircles::text[]) AND NOT EXISTS (
                SELECT 1 FROM friends.friend_circles fc WHERE fc.friend_id = c.id
            ))
            OR
            -- Check for specific circle IDs (filter out 'no-circle' from array)
            EXISTS (
                SELECT 1 FROM friends.friend_circles fc
                INNER JOIN friends.circles cir ON fc.circle_id = cir.id
                WHERE fc.friend_id = c.id
                  AND cir.external_id = ANY(array_remove(:filterCircles::text[], 'no-circle')::uuid[])
            )
        ))
),
matching_friends AS (
    SELECT DISTINCT ON (c.id)
        c.id,
        c.external_id,
        c.display_name,
        c.photo_thumbnail_url,
        c.is_deceased,
        -- Get primary professional info
        (SELECT ph.organization FROM friends.friend_professional_history ph WHERE ph.friend_id = c.id AND ph.is_primary = true LIMIT 1) as organization,
        (SELECT ph.job_title FROM friends.friend_professional_history ph WHERE ph.friend_id = c.id AND ph.is_primary = true LIMIT 1) as job_title,
        (SELECT ph.notes FROM friends.friend_professional_history ph WHERE ph.friend_id = c.id AND ph.is_primary = true LIMIT 1) as work_notes,
        c.created_at,
        c.updated_at,
        COALESCE(ts_rank(c.search_vector, websearch_to_tsquery('german', :query)), 0) as fts_rank,
        CASE
            WHEN c.search_vector @@ websearch_to_tsquery('german', :query) THEN 'friend'
            WHEN e.id IS NOT NULL THEN 'email'
            WHEN p.id IS NOT NULL THEN 'phone'
            ELSE 'notes'
        END as match_source
    FROM filtered_matches fm
    INNER JOIN friends.friends c ON c.id = fm.id
    -- Re-join for match_source determination
    LEFT JOIN friends.friend_emails e
        ON e.friend_id = c.id AND e.email_address ILIKE :wildcardQuery
    LEFT JOIN friends.friend_phones p
        ON p.friend_id = c.id
        AND regexp_replace(:query, '[^0-9]', '', 'g') != ''  -- Only match if query has digits
        AND p.phone_digits LIKE '%' || regexp_replace(:query, '[^0-9]', '', 'g') || '%'
    -- Deterministic winner per friend (see FullTextSearchFriends)
    ORDER BY c.id, match_source
),
total_count AS (
    SELECT COUNT(*)::int as count FROM matching_friends
),
sorted_results AS (
    -- Only ids, rank and sort keys here; headline/circles run after LIMIT/OFFSET
    SELECT
        mc.id,
        mc.external_id,
        mc.display_name,
        mc.photo_thumbnail_url,
        mc.is_deceased,
        mc.organization,
        mc.job_title,
        mc.work_notes,
        mc.created_at,
        mc.updated_at,
        mc.fts_rank,
        mc.match_source,
        row_number() OVER (
            ORDER BY
                CASE WHEN :sortBy = 'relevance' AND :sortOrder = 'desc' THEN mc.fts_rank END DESC,
                CASE WHEN :sortBy = 'relevance' AND :sortOrder = 'asc' THEN mc.fts_rank END ASC,
                CASE WHEN :sortBy = 'display_name' AND :sortOrder = 'asc' THEN mc.display_name END ASC,
                CASE WHEN :sortBy = 'display_name' AND :sortOrder = 'desc' THEN mc.display_name END DESC,
                CASE WHEN :sortBy = 'created_at' AND :sortOrder = 'desc' THEN mc.created_at END DESC,
                CASE WHEN :sortBy = 'created_at' AND :sortOrder = 'asc' THEN mc.created_at END ASC,
                CASE WHEN :sortBy = 'updated_at' AND :sortOrder = 'desc' THEN mc.updated_at END DESC,
                CASE WHEN :sortBy = 'updated_at' AND :sortOrder = 'asc' THEN mc.updated_at END ASC,
                mc.display_name ASC
        ) as sort_position
    FROM matching_friends mc
    ORDER BY sort_position
    LIMIT :pageSize
    OFFSET :offset
)
SELECT
    sr.external_id,
    sr.display_name,
    sr.photo_thumbnail_url,
    sr.is_deceased,
    sr.organization,
    sr.job_title,
    sr.fts_rank as rank,
    sr.match_source,
    ts_headline(
        'german',
        COALESCE(sr.display_name, '') || ' ' ||
        COALESCE(sr.organization, '') || ' ' ||
        COALESCE(sr.work_notes, ''),
        websearch_to_tsquery('german', :query),
        'StartSel=<mark>, StopSel=</mark>, MaxWords=15, MinWords=5, HighlightAll=false'
    ) as headline,
    (SELECT e.email_address FROM friends.friend_emails e
     WHERE e.friend_id = sr.id AND e.is_primary = true LIMIT 1) as primary_email,
    (SELECT p.phone_number FROM friends.friend_phones p
     WHERE p.friend_id = sr.id AND p.is_primary = true LIMIT 1) as primary_phone,
    -- Get circles for this friend
    (SELECT COALESCE(json_agg(json_build_object(
        'external_id', ci.external_id,
        'name', ci.name,
        'color', ci.color
    ) ORDER BY ci.sort_order ASC, ci.name ASC), '[]'::json)
     FROM friends.circles ci
     INNER JOIN friends.friend_circles fci ON fci.circle_id = ci.id
     WHERE fci.friend_id = sr.id
    ) as circles,
    tc.count as total_count
FROM sorted_results sr
CROSS JOIN total_count tc
ORDER BY sr.sort_position;


/* @name GetFacetCounts */
WITH base_matches AS (
    -- Base query matching friends via FTS (same as FacetedSearch)
    -- Uses LEFT JOINs for efficient matching (avoids correlated subqueries)
    SELECT DISTINCT c.id
    FROM friends.friends c
    INNER JOIN auth.users u ON c.user_id = u.id
    LEFT JOIN friends.friend_emails e
        ON e.friend_id = c.id AND e.email_address ILIKE :wildcardQuery
    LEFT JOIN friends.friend_phones p
        ON p.friend_id = c.id
        AND regexp_replace(:query, '[^0-9]', '', 'g') != ''  -- Only match if query has digits
        AND p.phone_digits LIKE '%' || regexp_replace(:query, '[^0-9]', '', 'g') || '%'
    LEFT JOIN friends.friend_relationships r
        ON r.friend_id = c.id AND r.notes ILIKE :wildcardQuery
    LEFT JOIN friends.friend_met_info m
        ON m.friend_id = c.id AND m.met_context ILIKE :wildcardQuery
    LEFT JOIN friends.friend_notes fn
        ON fn.friend_id = c.id
        AND (fn.search_vector @@ websearch_to_tsquery('german', :query) OR fn.content ILIKE :wildcardQuery)
    WHERE u.external_id = :userExternalId
      AND c.deleted_at IS NULL
      AND (
          c.search_vector @@ websearch_to_tsquery('german', :query)
          -- Partial/prefix matching on display_name (for queries like "Kür" matching "Kürzer")
          OR c.display_name ILIKE :wildcardQuery
          OR e.id IS NOT NULL
          OR p.id IS NOT NULL
          OR r.id IS NOT NULL
          OR m.id IS NOT NULL
          OR fn.id IS NOT NULL
      )
)
-- Country facet
SELECT
    'country' as facet_field,
    a.country as facet_value,
    COUNT(DISTINCT bm.id)::int as count
FROM base_matches bm
INNER JOIN friends.friend_addresses a ON a.friend_id = bm.id
WHERE a.country IS NOT NULL
GROUP BY a.country

UNION ALL

-- City facet
SELECT
    'city' as facet_field,
    a.city as facet_value,
    COUNT(DISTINCT bm.id)::int as count
FROM base_matches bm
INNER JOIN friends.friend_addresses a ON a.friend_id = bm.id
WHERE a.city IS NOT NULL
GROUP BY a.city

UNION ALL

-- Organization facet (from professional history)
SELECT
    'organization' as facet_field,
    ph.organization as facet_value,
    COUNT(DISTINCT bm.id)::int as count
FROM base_matches bm
INNER JOIN friends.friend_professional_history ph ON ph.friend_id = bm.id
WHERE ph.organization IS NOT NULL
GROUP BY ph.organization

UNION ALL

-- Job title facet (from professional history)
SELECT
    'job_title' as facet_field,
    ph.job_title as facet_value,
    COUNT(DISTINCT bm.id)::int as count
FROM base_matches bm
INNER JOIN friends.friend_professional_history ph ON ph.friend_id = bm.id
WHERE ph.job_title IS NOT NULL
GROUP BY ph.job_title

UNION ALL

-- Department facet (from professional history)
SELECT
    'department' as facet_field,
    ph.department as facet_value,
    COUNT(DISTINCT bm.id)::int as count
FROM base_matches bm
INNER JOIN friends.friend_professional_history ph ON ph.friend_id = bm.id
WHERE ph.department IS NOT NULL
GROUP BY ph.department

UNION ALL

-- Relationship category facet
SELECT
    'relationship_category' as facet_field,
    rt.category as facet_value,
    COUNT(DISTINCT bm.id)::int as count
FROM base_matches bm
INNER JOIN friends.friend_relationships r ON r.friend_id = bm.id
INNER JOIN friends.relationship_types rt ON r.relationship_type_id = rt.id
GROUP BY rt.category

ORDER BY facet_field, count DESC, facet_value;


/* @name FilterOnlyList */
-- Lists friends with filter support but no search query
WITH filtered_friends AS (
    SELECT c.id
    FROM friends.friends c
    INNER JOIN auth.users u ON c.user_id = u.id
    WHERE u.external_id = :userExternalId
      AND c.deleted_at IS NULL
      -- Country filter (NULL array means no filter)
      AND (:filterCountry::text[] IS NULL OR EXISTS (
          SELECT 1 FROM friends.friend_addresses a
          WHERE a.friend_id = c.id AND a.country = ANY(:filterCountry)
      ))
      -- City filter
      AND (:filterCity::text[] IS NULL OR EXISTS (
          SELECT 1 FROM friends.friend_addresses a
          WHERE a.friend_id = c.id AND a.city = ANY(:filterCity)
      ))
      -- Organization filter (from professional history)
      AND (:filterOrganization::text[] IS NULL OR EXISTS (
          SELECT 1 FROM friends.friend_professional_history ph
          WHERE ph.friend_id = c.id AND ph.organization = ANY(:filterOrganization)
      ))
      -- Job title filter (from professional history)
      AND (:filterJobTitle::text[] IS NULL OR EXISTS (
          SELECT 1 FROM friends.friend_professional_history ph
          WHERE ph.friend_id = c.id AND ph.job_title = ANY(:filterJobTitle)
      ))
      -- Department filter (from professional history)
      AND (:filterDepartment::text[] IS NULL OR EXISTS (
          SELECT 1 FROM friends.friend_professional_history ph
          WHERE ph.friend_id = c.id AND ph.department = ANY(:filterDepartment)
      ))
      -- Relationship category filter
      AND (:filterRelationshipCategory::text[] IS NULL OR EXISTS (
          SELECT 1 FROM friends.friend_relationships rel
          INNER JOIN friends.relationship_types rt ON rel.relationship_type_id = rt.id
          WHERE rel.friend_id = c.id AND rt.category = ANY(:filterRelationshipCategory)
      ))
      -- Circles filter: supports circle IDs and 'no-circle' for friends without circles
      AND (:filterCircles::text[] IS NULL OR (
          -- Check for 'no-circle' filter
          ('no-circle' = ANY(:filterCircles::text[]) AND NOT EXISTS (
              SELECT 1 FROM friends.friend_circles fc WHERE fc.friend_id = c.id
          ))
          OR
          -- Check for specific circle IDs (filter out 'no-circle' from array)
          EXISTS (
              SELECT 1 FROM friends.friend_circles fc
              INNER JOIN friends.circles cir ON fc.circle_id = cir.id
              WHERE fc.friend_id = c.id
                AND cir.external_id = ANY(array_remove(:filterCircles::text[], 'no-circle')::uuid[])
          )
      ))
),
total_count AS (
    SELECT COUNT(*)::int as count FROM filtered_friends
),
sorted_results AS (
    SELECT
        c.id,
        c.external_id,
        c.display_name,
        c.photo_thumbnail_url,
        c.is_deceased,
        -- Get primary professional info
        (SELECT ph.organization FROM friends.friend_professional_history ph WHERE ph.friend_id = c.id AND ph.is_primary = true LIMIT 1) as organization,
        (SELECT ph.job_title FROM friends.friend_professional_history ph WHERE ph.friend_id = c.id AND ph.is_primary = true LIMIT 1) as job_title,
        (SELECT e.email_address FROM friends.friend_emails e
         WHERE e.friend_id = c.id AND e.is_primary = true LIMIT 1) as primary_email,
        (SELECT p.phone_number FROM friends.friend_phones p
         WHERE p.friend_id = c.id AND p.is_primary = true LIMIT 1) as primary_phone,
        -- Get circles for this friend
        (SELECT COALESCE(json_agg(json_build_object(
            'external_id', ci.external_id,
            'name', ci.name,
            'color', ci.color
        ) ORDER BY ci.sort_order ASC, ci.name ASC), '[]'::json)
         FROM friends.circles ci
         INNER JOIN friends.friend_circles fci ON fci.circle_id = ci.id
         WHERE fci.friend_id = c.id
        ) as circles,
        -- Materialise the page order (as PaginatedFullTextSearch/FacetedSearch
        -- do): the CROSS JOIN below is free to reorder the CTE's rows.
        row_number() OVER (
            ORDER BY
                CASE WHEN :sortBy = 'display_name' AND :sortOrder = 'asc' THEN c.display_name END ASC,
                CASE WHEN :sortBy = 'display_name' AND :sortOrder = 'desc' THEN c.display_name END DESC,
                CASE WHEN :sortBy = 'created_at' AND :sortOrder = 'desc' THEN c.created_at END DESC,
                CASE WHEN :sortBy = 'created_at' AND :sortOrder = 'asc' THEN c.created_at END ASC,
                CASE WHEN :sortBy = 'updated_at' AND :sortOrder = 'desc' THEN c.updated_at END DESC,
                CASE WHEN :sortBy = 'updated_at' AND :sortOrder = 'asc' THEN c.updated_at END ASC,
                c.display_name ASC
        ) as sort_position
    FROM filtered_friends fc
    INNER JOIN friends.friends c ON c.id = fc.id
    ORDER BY sort_position
    LIMIT :pageSize
    OFFSET :offset
)
SELECT
    sr.external_id,
    sr.display_name,
    sr.photo_thumbnail_url,
    sr.is_deceased,
    sr.organization,
    sr.job_title,
    sr.primary_email,
    sr.primary_phone,
    sr.circles,
    tc.count as total_count
FROM sorted_results sr
CROSS JOIN total_count tc
ORDER BY sr.sort_position;


/* @name GetAllFacetCounts */
-- Gets facet counts for all friends (no search filter)
WITH all_friends AS (
    SELECT c.id
    FROM friends.friends c
    INNER JOIN auth.users u ON c.user_id = u.id
    WHERE u.external_id = :userExternalId
      AND c.deleted_at IS NULL
)
-- Country facet
SELECT
    'country' as facet_field,
    a.country as facet_value,
    COUNT(DISTINCT ac.id)::int as count
FROM all_friends ac
INNER JOIN friends.friend_addresses a ON a.friend_id = ac.id
WHERE a.country IS NOT NULL
GROUP BY a.country

UNION ALL

-- City facet
SELECT
    'city' as facet_field,
    a.city as facet_value,
    COUNT(DISTINCT ac.id)::int as count
FROM all_friends ac
INNER JOIN friends.friend_addresses a ON a.friend_id = ac.id
WHERE a.city IS NOT NULL
GROUP BY a.city

UNION ALL

-- Organization facet (from professional history)
SELECT
    'organization' as facet_field,
    ph.organization as facet_value,
    COUNT(DISTINCT ac.id)::int as count
FROM all_friends ac
INNER JOIN friends.friend_professional_history ph ON ph.friend_id = ac.id
WHERE ph.organization IS NOT NULL
GROUP BY ph.organization

UNION ALL

-- Job title facet (from professional history)
SELECT
    'job_title' as facet_field,
    ph.job_title as facet_value,
    COUNT(DISTINCT ac.id)::int as count
FROM all_friends ac
INNER JOIN friends.friend_professional_history ph ON ph.friend_id = ac.id
WHERE ph.job_title IS NOT NULL
GROUP BY ph.job_title

UNION ALL

-- Department facet (from professional history)
SELECT
    'department' as facet_field,
    ph.department as facet_value,
    COUNT(DISTINCT ac.id)::int as count
FROM all_friends ac
INNER JOIN friends.friend_professional_history ph ON ph.friend_id = ac.id
WHERE ph.department IS NOT NULL
GROUP BY ph.department

UNION ALL

-- Relationship category facet
SELECT
    'relationship_category' as facet_field,
    rt.category as facet_value,
    COUNT(DISTINCT ac.id)::int as count
FROM all_friends ac
INNER JOIN friends.friend_relationships r ON r.friend_id = ac.id
INNER JOIN friends.relationship_types rt ON r.relationship_type_id = rt.id
GROUP BY rt.category

ORDER BY facet_field, count DESC, facet_value;
