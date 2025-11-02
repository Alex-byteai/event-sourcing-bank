const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');
const EventStore = require('../infrastructure/EventStore');

// Obtener todas las cuentas
router.get('/cuentas', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM cuentas ORDER BY created_at DESC'
    );
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Obtener cuenta específica
router.get('/cuentas/:id', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM cuentas WHERE cuenta_id = $1',
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Cuenta no encontrada' });
    }

    res.json(rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Obtener transacciones de una cuenta
router.get('/cuentas/:id/transacciones', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM transacciones 
       WHERE cuenta_id = $1 
       ORDER BY fecha DESC`,
      [req.params.id]
    );

    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Obtener historial completo de eventos
router.get('/cuentas/:id/eventos', async (req, res) => {
  try {
    const eventos = await EventStore.getEvents(req.params.id);
    res.json(eventos);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Auditoría: Saldo en fecha específica (Time Travel)
router.get('/cuentas/:id/saldo-en-fecha', async (req, res) => {
  try {
    const { fecha } = req.query;

    if (!fecha) {
      return res.status(400).json({ error: 'Parámetro fecha requerido' });
    }

    const { rows } = await pool.query(
      'SELECT calcular_saldo_en_fecha($1, $2) as saldo',
      [req.params.id, fecha]
    );

    res.json({ 
      cuentaId: req.params.id,
      fecha,
      saldo: parseFloat(rows[0].saldo)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Estadísticas
router.get('/estadisticas', async (req, res) => {
  try {
    const stats = await pool.query(`
      SELECT 
        COUNT(*) as total_cuentas,
        SUM(saldo) as saldo_total,
        AVG(saldo) as saldo_promedio,
        (SELECT COUNT(*) FROM transacciones WHERE tipo = 'DEPOSITO') as total_depositos,
        (SELECT COUNT(*) FROM transacciones WHERE tipo = 'RETIRO') as total_retiros,
        (SELECT COUNT(*) FROM event_store) as total_eventos
      FROM cuentas
      WHERE estado = 'ACTIVA'
    `);

    res.json(stats.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;