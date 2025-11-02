const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'eventstore',
  user: process.env.DB_USER || 'eventuser',
  password: process.env.DB_PASSWORD || 'eventpass',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('connect', () => {
  console.log('✓ Conectado a PostgreSQL (Event Store)');
});

pool.on('error', (err, client) => {
  console.error('Error inesperado en cliente PostgreSQL:', err);
});

async function checkConnection() {
  try {
    const result = await pool.query('SELECT NOW()');
    console.log('✓ Base de datos funcionando correctamente');
    return true;
  } catch (error) {
    console.error('✗ Error al conectar con la base de datos:', error.message);
    return false;
  }
}

module.exports = {
  pool,
  checkConnection
};