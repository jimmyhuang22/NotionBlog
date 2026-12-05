/** Keep eligibility checks in the existing reader functions, but send only the
 * allowed references actually present in the selected records over the wire.
 * The inner query and JSON paths are fixed server code, never user input. */
export function compactWebsiteProjection(query: string): string {
  return `WITH projection AS MATERIALIZED (${query}),
    hrefs AS MATERIALIZED (SELECT DISTINCT ref FROM projection,
      LATERAL jsonb_path_query(value->'records', '$.**.href') AS refs(ref)),
    ids AS MATERIALIZED (SELECT DISTINCT ref FROM projection,
      LATERAL jsonb_path_query(value->'records', '$.**.id') AS refs(ref))
    SELECT value - 'links' - 'mediaIds' || jsonb_build_object(
      'links', (SELECT COALESCE(jsonb_agg(ref), '[]'::jsonb)
        FROM jsonb_array_elements(value->'links') AS allowed(ref) WHERE ref IN (SELECT ref FROM hrefs)),
      'mediaIds', (SELECT COALESCE(jsonb_agg(ref), '[]'::jsonb)
        FROM jsonb_array_elements(value->'mediaIds') AS allowed(ref) WHERE ref IN (SELECT ref FROM ids))
    ) AS result FROM projection`;
}

export const WEBSITE_SNAPSHOT_SQL = compactWebsiteProjection(
  "SELECT nb_v2_api.read_snapshot($1::text[],$2) AS value");

// read_content honors both current qualification and optional run/revision pins.
// Unlike read_snapshot(false), it does not include every Status document.
export const WEBSITE_CONTENT_SQL = compactWebsiteProjection(
  "SELECT nb_v2_api.read_content($1,$3,NULL,'{}'::jsonb,$6,$7,$4::uuid,$5::bigint,$2) AS value");

// Keep current row qualification inside the installed reader. The year endpoint
// needs the displayed date, status and game platforms, with no media or links on the wire.
export const WEBSITE_LIBRARY_YEARS_SQL = `WITH projection AS MATERIALIZED (
  SELECT nb_v2_api.read_content($1,$3,NULL,'{}'::jsonb,$6,$7,$4::uuid,$5::bigint,$2) AS value
) SELECT value - 'records' - 'links' - 'mediaIds' || jsonb_build_object(
  'records', (SELECT COALESCE(jsonb_agg(jsonb_build_object('document', NULL::jsonb,
    'item', jsonb_build_object('kind', item->'kind', 'status', item->'status') ||
      CASE $1::text
        WHEN 'game' THEN jsonb_build_object(
          'playedDate', item->'playedDate', 'lastPlayedDate', item->'lastPlayedDate', 'platforms', item->'platforms')
        WHEN 'book' THEN jsonb_build_object('readingDate', item->'readingDate')
        WHEN 'movie' THEN jsonb_build_object('watchedDate', item->'watchedDate')
      END)), '[]'::jsonb)
    FROM jsonb_array_elements(value->'records') AS record
    CROSS JOIN LATERAL (SELECT record->'item' AS item) AS selected),
  'links', '[]'::jsonb, 'mediaIds', '[]'::jsonb
) AS result FROM projection`;

// The caller supplies at most the current result page. Each exact slug uses
// the existing qualified, pinned metadata read and its current media scope.
export const WEBSITE_SEARCH_DETAILS_SQL = `SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'runId', scoped.value->'runId', 'revision', scoped.value->'revision',
    'schemaDigest', scoped.value->'schemaDigest', 'mediaIds', scoped.value->'mediaIds',
    'item', (SELECT jsonb_object_agg(field.key, field.value)
      FROM jsonb_each(scoped.value #> '{records,0,item}') AS field
      WHERE field.key IN ('id', 'slug', 'kind', 'cover', 'images', 'status', 'platforms', 'playedTime',
        'rating', 'authors', 'mediaType', 'date', 'photoCount', 'recordedAt'))
  ) ORDER BY hit.ordinal), '[]'::jsonb) AS result
  FROM unnest($1::text[], $2::text[]) WITH ORDINALITY AS hit(kind, slug, ordinal)
  CROSS JOIN LATERAL nb_v2_api.read_content(hit.kind,hit.slug,NULL,'{}'::jsonb,0,1,$3::uuid,$4::bigint,false) AS scoped(value)`;

// This private index is used only to sort/filter/count Status. The selected page
// is replaced by complete, freshly qualified DTOs before anything is returned.
export const WEBSITE_STATUS_INDEX_SQL = compactWebsiteProjection(`WITH content AS MATERIALIZED (
  SELECT nb_v2_api.read_content($1,$3,NULL,'{}'::jsonb,$6,$7,$4::uuid,$5::bigint,$2) AS value)
  SELECT jsonb_set(value, '{records}', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'item', jsonb_build_object('id',record->'item'->'id','kind',record->'item'->'kind',
      'slug',record->'item'->'slug','href',record->'item'->'href','title',record->'item'->'title',
      'tags',record->'item'->'tags','recordedAt',record->'item'->'recordedAt'),
    'document',NULL)), '[]'::jsonb) FROM jsonb_array_elements(value->'records') AS selected(record))) AS value
  FROM content`);

export const WEBSITE_STATUS_PAGE_SQL = compactWebsiteProjection(`SELECT
  jsonb_set(value, '{records}', (SELECT COALESCE(jsonb_agg(record), '[]'::jsonb)
    FROM jsonb_array_elements(value->'records') AS selected(record)
    WHERE record->'item'->>'slug' = ANY($3::text[]))) AS value
  FROM (SELECT nb_v2_api.read_snapshot($1::text[],$2) AS value) AS snapshot`);
