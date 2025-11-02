const redis = require('redis');

const client = redis.createClient({
  socket: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT) || 6379
  }
});

client.on('error', (err) => {
  console.error('Redis error:', err);
});

client.on('connect', () => {
  console.log('✓ Conectado a Redis');
});

// Conectar inmediatamente
(async () => {
  try {
    await client.connect();
  } catch (error) {
    console.error('Error conectando a Redis:', error);
  }
})();

module.exports = client;