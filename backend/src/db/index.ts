import pg, { Pool } from 'pg';

pg.types.setTypeParser(1700, (val: string) => parseFloat(val));
pg.types.setTypeParser(20, (val: string) => parseInt(val, 10));

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function initDB() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS instances (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(100) UNIQUE NOT NULL,
        description TEXT,
        status VARCHAR(50) NOT NULL DEFAULT 'offline',
        deploy_step VARCHAR(255),
        domain VARCHAR(255),
        n8n_user VARCHAR(255) NOT NULL DEFAULT 'admin',
        n8n_password VARCHAR(255),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        cpu_usage NUMERIC(5,2) DEFAULT 0,
        memory_usage NUMERIC(5,2) DEFAULT 0,
        uptime_seconds BIGINT DEFAULT 0
      );
    `);

    await client.query(`ALTER TABLE instances ADD COLUMN IF NOT EXISTS deploy_step VARCHAR(255)`);
    await client.query(`ALTER TABLE instances ADD COLUMN IF NOT EXISTS n8n_user VARCHAR(255) NOT NULL DEFAULT 'admin'`);
    await client.query(`ALTER TABLE instances ADD COLUMN IF NOT EXISTS n8n_password VARCHAR(255)`);

    await client.query(`
      CREATE TABLE IF NOT EXISTS instance_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        instance_id UUID REFERENCES instances(id) ON DELETE CASCADE,
        message TEXT NOT NULL,
        level VARCHAR(20) DEFAULT 'info',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS virtual_machines (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        environment_id UUID NOT NULL REFERENCES environments(id) ON DELETE CASCADE,
        azure_vm_id TEXT,
        name VARCHAR(255) NOT NULL,
        resource_group VARCHAR(255) NOT NULL,
        location VARCHAR(100) NOT NULL,
        vm_size VARCHAR(100) NOT NULL,
        os_type VARCHAR(50) NOT NULL,
        os_image VARCHAR(255),
        public_ip VARCHAR(50),
        private_ip VARCHAR(50),
        admin_username VARCHAR(100),
        status VARCHAR(50) DEFAULT 'creating',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS vm_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        vm_id UUID REFERENCES virtual_machines(id) ON DELETE CASCADE,
        message TEXT NOT NULL,
        level VARCHAR(20) DEFAULT 'info',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS environments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        display_name VARCHAR(255) NOT NULL,
        subscription_id VARCHAR(100) NOT NULL,
        tenant_id VARCHAR(100),
        client_id VARCHAR(100),
        client_secret VARCHAR(500),
        location VARCHAR(100) DEFAULT 'brazilsouth',
        status VARCHAR(50) DEFAULT 'unknown',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    await client.query(`ALTER TABLE environments ADD COLUMN IF NOT EXISTS location VARCHAR(100) DEFAULT 'brazilsouth'`);
    await client.query(`ALTER TABLE virtual_machines ADD COLUMN IF NOT EXISTS ama_installed BOOLEAN DEFAULT FALSE`);

    console.log('Database initialized successfully');
  } finally {
    client.release();
  }
}
