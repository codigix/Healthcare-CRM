import dotenv from 'dotenv';

// Values already set (by the shell or `-r dotenv/config dotenv_config_path=.env.local`) win over .env.
dotenv.config();

const { env } = process;

/** Required settings. They have no default here: the server does not start without them. */
export const missingSettings = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'PORT', 'JWT_SECRET'].filter((name) => !env[name]);

export const config = {
  port: Number(env.PORT),
  /** The website's address when it differs from the API's. Without it only the same address is allowed. */
  origin: env.ORIGIN || false,
  jwtSecret: env.JWT_SECRET!,
  /** Shown to the login page for the quick department logins; only on a developer's PC. */
  demoPassword: env.NODE_ENV === 'production' ? undefined : env.DEMO_PASSWORD,
  /** Shown to EVERY visitor of the login page, also on the live website. Leave it out to hide the password. */
  publicDemoPassword: env.DEMO_PASSWORD_PUBLIC,
  /** Name of the MySQL server this setup is meant for, e.g. the live one. Another server is refused. */
  expectedServer: env.DB_EXPECT_HOST,
  db: {
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    connectionLimit: Number(env.DB_POOL_SIZE) || 10,
    connectTimeout: Number(env.DB_CONNECT_TIMEOUT) || 30_000,
  },
};
