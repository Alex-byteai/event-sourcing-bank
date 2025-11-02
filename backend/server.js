const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const path = require('path');
require('dotenv').config();

const { checkConnection } = require('./config/database');
const commandsRouter = require('./routes/commands');
const queriesRouter = require('./routes/queries');
const CuentasProjector = require('./projections/CuentasProjector');

const app = express();
const PORT = process.env.PORT || 3000;

// ============================================
// MIDDLEWARES
// ============================================

// Seguridad
app.use(helmet({
  contentSecurityPolicy: false, // Deshabilitado para permitir CDNs
}));

// Compresión
app.use(compression());

// CORS
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Parseo de JSON
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Servir archivos estáticos (frontend)
app.use(express.static(path.join(__dirname, '../frontend')));

// Logging middleware
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.path}`);
  next();
});

// ============================================
// ROUTES
// ============================================

// API Routes - Commands (Escritura)
app.use('/api/commands', commandsRouter);

// API Routes - Queries (Lectura)
app.use('/api/queries', queriesRouter);

// ============================================
// HEALTH CHECK
// ============================================

app.get('/api/health', async (req, res) => {
  try {
    const dbHealthy = await checkConnection();
    const redis = require('./config/redis');
    let redisHealthy = false;

    try {
      await redis.ping();
      redisHealthy = true;
    } catch (error) {
      console.error('Redis health check failed:', error);
    }

    const status = dbHealthy && redisHealthy ? 'healthy' : 'degraded';
    const statusCode = status === 'healthy' ? 200 : 503;

    res.status(statusCode).json({
      status,
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      services: {
        database: dbHealthy ? 'up' : 'down',
        redis: redisHealthy ? 'up' : 'down',
        eventStore: dbHealthy ? 'up' : 'down',
        projector: 'running'
      },
      version: '1.0.0'
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// ============================================
// ADMIN ENDPOINTS
// ============================================

/**
 * Endpoint para reconstruir proyecciones
 * Útil cuando las proyecciones se corrompen o para crear nuevas
 */
app.post('/api/admin/rebuild-projections', async (req, res) => {
  try {
    console.log('🔄 Iniciando reconstrucción de proyecciones...');
    
    await CuentasProjector.rebuild();
    
    console.log('✓ Proyecciones reconstruidas exitosamente');
    
    res.json({ 
      success: true, 
      message: 'Proyecciones reconstruidas exitosamente',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error reconstruyendo proyecciones:', error);
    res.status(500).json({ 
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * Endpoint para obtener métricas del Event Store
 */
app.get('/api/admin/metrics', async (req, res) => {
  try {
    const { pool } = require('./config/database');
    
    const [
      totalEvents,
      eventsByType,
      recentEvents,
      aggregateCount
    ] = await Promise.all([
      // Total de eventos
      pool.query('SELECT COUNT(*) as count FROM event_store'),
      
      // Eventos por tipo
      pool.query(`
        SELECT event_type, COUNT(*) as count 
        FROM event_store 
        GROUP BY event_type 
        ORDER BY count DESC
      `),
      
      // Eventos recientes (última hora)
      pool.query(`
        SELECT COUNT(*) as count 
        FROM event_store 
        WHERE created_at > NOW() - INTERVAL '1 hour'
      `),
      
      // Cantidad de aggregates únicos
      pool.query(`
        SELECT COUNT(DISTINCT aggregate_id) as count 
        FROM event_store
      `)
    ]);

    res.json({
      totalEvents: parseInt(totalEvents.rows[0].count),
      eventsByType: eventsByType.rows,
      recentEvents: parseInt(recentEvents.rows[0].count),
      aggregateCount: parseInt(aggregateCount.rows[0].count),
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ 
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// ============================================
// FRONTEND ROUTES
// ============================================

// Ruta principal - Servir frontend
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// ============================================
// ERROR HANDLING
// ============================================

// Manejo de rutas no encontradas
app.use((req, res) => {
  res.status(404).json({ 
    error: 'Ruta no encontrada',
    path: req.path,
    method: req.method,
    timestamp: new Date().toISOString()
  });
});

// Manejo de errores global
app.use((err, req, res, next) => {
  console.error('Error no manejado:', err);
  
  res.status(err.status || 500).json({ 
    error: 'Error interno del servidor',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined,
    timestamp: new Date().toISOString()
  });
});

// ============================================
// SERVER STARTUP
// ============================================

async function startServer() {
  try {
    console.log('═══════════════════════════════════════════════════');
    console.log('🏦 Event Sourcing Bank - Iniciando servidor...');
    console.log('═══════════════════════════════════════════════════');
    console.log('');

    // 1. Verificar conexión a PostgreSQL
    console.log('📊 Verificando conexión a PostgreSQL...');
    const dbConnected = await checkConnection();
    if (!dbConnected) {
      console.error('✗ No se pudo conectar a PostgreSQL');
      console.error('  Verifica que Docker esté corriendo: docker ps');
      process.exit(1);
    }
    console.log('✓ PostgreSQL conectado');

    // 2. Verificar conexión a Redis
    console.log('📡 Verificando conexión a Redis...');
    const redis = require('./config/redis');
    try {
      await redis.ping();
      console.log('✓ Redis conectado');
    } catch (error) {
      console.error('✗ No se pudo conectar a Redis');
      console.error('  Error:', error.message);
      process.exit(1);
    }

    // 3. Iniciar Projector (escucha eventos)
    console.log('🔄 Iniciando Projector de eventos...');
    await CuentasProjector.start();
    console.log('✓ Projector iniciado y escuchando eventos');

    // 4. Iniciar servidor HTTP
    app.listen(PORT, () => {
      console.log('');
      console.log('═══════════════════════════════════════════════════');
      console.log('✓ Event Sourcing Bank Server iniciado exitosamente');
      console.log('═══════════════════════════════════════════════════');
      console.log('');
      console.log(`🌐 Servidor:        http://localhost:${PORT}`);
      console.log(`🔌 API:             http://localhost:${PORT}/api`);
      console.log(`❤️  Health Check:   http://localhost:${PORT}/api/health`);
      console.log(`📊 Métricas:        http://localhost:${PORT}/api/admin/metrics`);
      console.log('');
      console.log('═══════════════════════════════════════════════════');
      console.log('');
      console.log('Comandos disponibles:');
      console.log('  - POST /api/commands/crear-cuenta');
      console.log('  - POST /api/commands/depositar');
      console.log('  - POST /api/commands/retirar');
      console.log('');
      console.log('Queries disponibles:');
      console.log('  - GET  /api/queries/cuentas');
      console.log('  - GET  /api/queries/cuentas/:id/eventos');
      console.log('  - GET  /api/queries/estadisticas');
      console.log('');
      console.log('🎯 Presiona Ctrl+C para detener el servidor');
      console.log('');
    });

  } catch (error) {
    console.error('');
    console.error('═══════════════════════════════════════════════════');
    console.error('✗ Error crítico al iniciar servidor');
    console.error('═══════════════════════════════════════════════════');
    console.error('');
    console.error('Error:', error.message);
    console.error('');
    console.error('Verifica:');
    console.error('  1. Docker está corriendo: docker ps');
    console.error('  2. PostgreSQL está listo: docker logs eventsourcing-db');
    console.error('  3. Redis está listo: docker logs eventsourcing-redis');
    console.error('  4. Variables de entorno en .env');
    console.error('');
    process.exit(1);
  }
}

// ============================================
// GRACEFUL SHUTDOWN
// ============================================

async function gracefulShutdown(signal) {
  console.log('');
  console.log(`📴 ${signal} recibido, cerrando servidor gracefully...`);
  
  try {
    // Cerrar conexiones de base de datos
    const { pool } = require('./config/database');
    await pool.end();
    console.log('✓ Conexiones de PostgreSQL cerradas');

    // Cerrar conexión de Redis
    const redis = require('./config/redis');
    await redis.quit();
    console.log('✓ Conexión de Redis cerrada');

    console.log('✓ Servidor cerrado exitosamente');
    process.exit(0);
  } catch (error) {
    console.error('Error durante el cierre:', error);
    process.exit(1);
  }
}

// Manejar señales de terminación
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Manejar errores no capturados
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// ============================================
// INICIAR SERVIDOR
// ============================================

startServer();