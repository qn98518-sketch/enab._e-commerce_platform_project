WITH tables AS (
  SELECT c.oid, c.relname AS name
  FROM pg_catalog.pg_class AS c
  JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
  WHERE n.nspname = 'enab' AND c.relkind IN ('r', 'p')
), fields AS (
  SELECT t.name AS table_name, a.attname AS column_name, NOT a.attnotnull AS nullable,
         pg_catalog.format_type(a.atttypid, a.atttypmod) AS data_type
  FROM tables AS t
  JOIN pg_catalog.pg_attribute AS a ON a.attrelid = t.oid
  WHERE a.attnum > 0 AND NOT a.attisdropped
), constraints AS (
  SELECT t.name AS table_name, con.contype AS kind, pg_catalog.pg_get_constraintdef(con.oid) AS definition
  FROM tables AS t
  JOIN pg_catalog.pg_constraint AS con ON con.conrelid = t.oid
), primary_keys AS (
  SELECT t.name AS table_name, coalesce(jsonb_agg(a.attname ORDER BY k.position)
           FILTER (WHERE a.attname IS NOT NULL), '[]'::jsonb) AS names
  FROM tables AS t
  LEFT JOIN pg_catalog.pg_constraint AS con ON con.conrelid = t.oid AND con.contype = 'p'
  LEFT JOIN LATERAL unnest(con.conkey) WITH ORDINALITY AS k(num, position) ON true
  LEFT JOIN pg_catalog.pg_attribute AS a ON a.attrelid = t.oid AND a.attnum = k.num
  GROUP BY t.name
), procedures AS (
  SELECT p.oid::regprocedure::text AS signature, p.proname AS name, p.pronargs AS arity
  FROM pg_catalog.pg_proc AS p
  JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
  WHERE n.nspname = 'enab' AND p.prokind = 'f'
)
SELECT jsonb_build_object(
  'tables', (SELECT jsonb_object_agg(t.name, jsonb_build_object('primaryKey', p.names, 'columns', j.cols))
             FROM tables AS t JOIN primary_keys AS p ON p.table_name = t.name
             CROSS JOIN LATERAL (
               SELECT jsonb_object_agg(f.column_name, jsonb_build_object('type', f.data_type, 'nullable', f.nullable)) AS cols
               FROM fields AS f WHERE f.table_name = t.name
             ) AS j),
  'constraints', (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.table_name, c.kind, c.definition) FROM constraints AS c),
  'views', (SELECT jsonb_agg(viewname ORDER BY viewname) FROM pg_catalog.pg_views WHERE schemaname = 'enab'),
  'functions', (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.signature) FROM procedures AS p),
  'roles', (SELECT jsonb_agg(to_jsonb(r) ORDER BY r.code) FROM enab.roles AS r),
  'permissions', (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.code) FROM enab.permissions AS p),
  'role_permissions', (SELECT jsonb_agg(to_jsonb(r) ORDER BY r.role_code, r.permission_code) FROM enab.role_permissions AS r)
);
