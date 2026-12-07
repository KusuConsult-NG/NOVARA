/**
 * PostgreSQL 16 + PostGIS Production Runtime Adapter (Section 58 & 64).
 * When DATABASE_URL is configured and the `pg` package is installed, provides native PostGIS
 * spatial queries (`ST_DWithin`, `ST_Covers`) alongside the zero-config SQLite local engine.
 */

export interface PostGISDriverRow {
  driver_user_id: string;
  distance_meters: number;
}

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres'));
}

export async function queryNearbyDriversPostGIS(params: {
  city: string;
  pickupLat: number;
  pickupLng: number;
  radiusMeters: number;
}): Promise<PostGISDriverRow[]> {
  if (!isPostgresConfigured()) {
    throw new Error('DATABASE_URL is not configured for PostgreSQL/PostGIS');
  }
  // Dynamic import keeps local zero-config runs free of native pg requirement
  const pgModuleName = 'pg';
  const pg = (await import(pgModuleName)) as {
    Pool: new (opts: { connectionString: string }) => {
      query: (sql: string, values: unknown[]) => Promise<{ rows: PostGISDriverRow[] }>;
      end: () => Promise<void>;
    };
  };
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL! });
  try {
    const res = await pool.query(
      `SELECT DISTINCT ON (dl.driver_user_id)
              dl.driver_user_id,
              ST_Distance(dl.location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) AS distance_meters
       FROM driver_locations dl
       JOIN driver_availability da ON da.driver_user_id = dl.driver_user_id
       JOIN driver_profiles dp ON dp.user_id = dl.driver_user_id
       WHERE da.city = $3
         AND da.is_online = TRUE
         AND da.is_available = TRUE
         AND da.location_stale = FALSE
         AND dp.onboarding_status = 'approved'
         AND ST_DWithin(dl.location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, $4)
       ORDER BY dl.driver_user_id, dl.recorded_at DESC`,
      [params.pickupLat, params.pickupLng, params.city, params.radiusMeters]
    );
    return res.rows;
  } finally {
    await pool.end();
  }
}
