import sql from 'mssql';
import {
  buildCreateDatabaseSql,
  getSchemaDdlStatements,
  isValidSqlIdentifier,
} from './sqlSchemaBuilder.ts';

export interface SqlHealthStatus {
  configured: boolean;
  connected: boolean;
  server: string | null;
  instanceName: string | null;
  database: string | null;
  schemaReady: boolean;
  message: string;
}

let poolPromise: Promise<sql.ConnectionPool> | null = null;
let schemaInitialized = false;
let lastConnectionError: string | null = null;
let keepAliveTimer: NodeJS.Timeout | null = null;

function parseSqlServerConfig(): {
  configured: boolean;
  config: sql.config | null;
  displayServer: string | null;
  displayInstance: string | null;
  displayDatabase: string | null;
} {
  const rawServer = (process.env.MSSQL_SERVER || '').trim();
  const rawInstance = (process.env.MSSQL_INSTANCE || '').trim();
  const rawPort = (process.env.MSSQL_PORT || '').trim();
  const database = (process.env.MSSQL_DATABASE || '').trim();
  const user = (process.env.MSSQL_USER || '').trim();
  const password = process.env.MSSQL_PASSWORD || '';

  if (!rawServer || !database || !user) {
    return {
      configured: false,
      config: null,
      displayServer: rawServer || null,
      displayInstance: rawInstance || null,
      displayDatabase: database || null,
    };
  }

  // Support "localhost\SQLEXPRESS" or separate MSSQL_INSTANCE
  let host = rawServer;
  let instanceName = rawInstance || undefined;
  if (rawServer.includes('\\')) {
    const parts = rawServer.split('\\');
    host = parts[0] || 'localhost';
    if (!instanceName && parts[1]) {
      instanceName = parts[1];
    }
  }

  const parsedPort = rawPort ? Number(rawPort) : undefined;
  const encrypt = (process.env.MSSQL_ENCRYPT || 'false').toLowerCase() === 'true';
  const trustServerCertificate =
    (process.env.MSSQL_TRUST_SERVER_CERTIFICATE || 'true').toLowerCase() !== 'false';

  const options: sql.IOptions = {
    encrypt,
    trustServerCertificate,
    enableArithAbort: true,
  };

  // In tedious/mssql, specify either explicit TCP port OR named instanceName
  if (parsedPort && Number.isFinite(parsedPort) && parsedPort > 0) {
    // Use explicit port
  } else if (instanceName) {
    options.instanceName = instanceName;
  }

  const config: sql.config = {
    server: host,
    database,
    user,
    password,
    ...(parsedPort && Number.isFinite(parsedPort) && parsedPort > 0 ? { port: parsedPort } : {}),
    connectionTimeout: 10000,
    requestTimeout: 30000,
    pool: {
      max: 10,
      min: 1,
      idleTimeoutMillis: 60000,
    },
    options,
  };

  return {
    configured: true,
    config,
    displayServer: host,
    displayInstance: instanceName || null,
    displayDatabase: database,
  };
}

export async function resetSqlPool(): Promise<void> {
  const existing = poolPromise;
  poolPromise = null;
  schemaInitialized = false;
  if (existing) {
    try {
      const p = await existing;
      await p.close();
    } catch {
      // ignore close errors during reset
    }
  }
}

export function isTransientSqlError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as any).code || '');
  const msg = String((err as any).message || '').toLowerCase();
  return (
    code === 'ECONNCLOSED' ||
    code === 'ENOTOPEN' ||
    code === 'ESOCKET' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEOUT' ||
    msg.includes('connection is closed') ||
    msg.includes('connection lost') ||
    msg.includes('socket hang up') ||
    msg.includes('aborted')
  );
}

async function ensureDatabaseExists(config: sql.config): Promise<void> {
  const targetDb = String(config.database || '').trim();
  if (!targetDb || !isValidSqlIdentifier(targetDb)) return;

  const masterPool = new sql.ConnectionPool({
    ...config,
    database: 'master',
    pool: { max: 2, min: 0, idleTimeoutMillis: 5000 },
  });

  try {
    await masterPool.connect();
    await masterPool.request().query(buildCreateDatabaseSql(targetDb));
  } finally {
    try {
      await masterPool.close();
    } catch {
      // ignore
    }
  }
}

export async function ensureSqlServerSchema(
  pool: sql.ConnectionPool,
  force = false
): Promise<void> {
  if (schemaInitialized && !force) return;

  const ddlStatements = getSchemaDdlStatements();
  for (const stmt of ddlStatements) {
    await pool.request().query(stmt);
  }
  schemaInitialized = true;
}

async function connectAndInitializePool(config: sql.config): Promise<sql.ConnectionPool> {
  const createPool = async () => {
    const pool = new sql.ConnectionPool(config);
    pool.on('error', (err) => {
      lastConnectionError = err instanceof Error ? err.message : 'SQL Server pool error';
      poolPromise = null;
      schemaInitialized = false;
    });
    await pool.connect();
    return pool;
  };

  let connectedPool: sql.ConnectionPool;
  try {
    connectedPool = await createPool();
  } catch (err: any) {
    const msg = String(err?.message || '').toLowerCase();
    // Auto-create database if user hasn't created it manually in SSMS
    if (msg.includes('cannot open database') || err?.number === 4060) {
      await ensureDatabaseExists(config);
      connectedPool = await createPool();
    } else {
      throw err;
    }
  }

  lastConnectionError = null;
  await ensureSqlServerSchema(connectedPool);
  return connectedPool;
}

export async function getSqlPool(forceReconnect = false): Promise<sql.ConnectionPool | null> {
  const parsed = parseSqlServerConfig();
  if (!parsed.configured || !parsed.config) {
    lastConnectionError = 'SQL Server environment variables are not configured in .env';
    return null;
  }

  if (forceReconnect) {
    await resetSqlPool();
  }

  if (!poolPromise) {
    poolPromise = connectAndInitializePool(parsed.config).catch((err) => {
      poolPromise = null;
      schemaInitialized = false;
      lastConnectionError =
        err instanceof Error ? err.message : 'Unable to connect to SQL Server Express';
      throw err;
    });
  }

  try {
    const pool = await poolPromise;
    if (!pool.connected) {
      await resetSqlPool();
      return getSqlPool(false);
    }
    return pool;
  } catch {
    return null;
  }
}

export async function getDbHealth(forceReconnect = false): Promise<SqlHealthStatus> {
  const parsed = parseSqlServerConfig();
  if (!parsed.configured) {
    return {
      configured: false,
      connected: false,
      server: parsed.displayServer,
      instanceName: parsed.displayInstance,
      database: parsed.displayDatabase,
      schemaReady: false,
      message: 'Local SQL Server Express is not configured yet (using browser storage fallback).',
    };
  }

  const pool = await getSqlPool(forceReconnect);
  if (!pool) {
    return {
      configured: true,
      connected: false,
      server: parsed.displayServer,
      instanceName: parsed.displayInstance,
      database: parsed.displayDatabase,
      schemaReady: false,
      message: lastConnectionError || 'Could not reach SQL Server Express.',
    };
  }

  try {
    await pool.request().query('SELECT 1 AS ok');
    return {
      configured: true,
      connected: true,
      server: parsed.displayServer,
      instanceName: parsed.displayInstance,
      database: parsed.displayDatabase,
      schemaReady: schemaInitialized,
      message: 'Connected to SQL Server Express (Auto-Schema & Keep-Alive Active)',
    };
  } catch (err) {
    // Attempt immediate transparent reconnect if socket dropped
    if (isTransientSqlError(err)) {
      const recovered = await getSqlPool(true);
      if (recovered) {
        try {
          await recovered.request().query('SELECT 1 AS ok');
          return {
            configured: true,
            connected: true,
            server: parsed.displayServer,
            instanceName: parsed.displayInstance,
            database: parsed.displayDatabase,
            schemaReady: schemaInitialized,
            message: 'Connected to SQL Server Express (Auto-Reconnected)',
          };
        } catch {
          // fall through to error status
        }
      }
    }

    return {
      configured: true,
      connected: false,
      server: parsed.displayServer,
      instanceName: parsed.displayInstance,
      database: parsed.displayDatabase,
      schemaReady: false,
      message: err instanceof Error ? err.message : 'SQL Server health check failed',
    };
  }
}

/**
 * Keeps the SQL Server pool alive and automatically reconnects + re-verifies schema
 * if SQL Server restarts, idles out, or wakes from system sleep.
 */
export function startSqlKeepAliveMonitor(intervalMs = 30000): void {
  if (keepAliveTimer) return;

  keepAliveTimer = setInterval(async () => {
    const parsed = parseSqlServerConfig();
    if (!parsed.configured) return;

    try {
      const pool = await getSqlPool(false);
      if (!pool) {
        await getSqlPool(true);
        return;
      }
      await pool.request().query('SELECT 1 AS ok');
    } catch {
      try {
        await getSqlPool(true);
      } catch {
        // Silent retry on next interval
      }
    }
  }, intervalMs);

  // Do not block process shutdown
  keepAliveTimer.unref?.();
}
