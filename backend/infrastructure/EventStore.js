const { pool } = require('../config/database');
const redis = require('../config/redis');

class EventStore {
  /**
   * Agregar eventos al Event Store
   * @param {string} aggregateId - ID del aggregate
   * @param {string} aggregateType - Tipo de aggregate (ej: 'CuentaBancaria')
   * @param {Array} events - Array de eventos a persistir
   * @param {number} expectedVersion - Versión esperada para optimistic locking
   * @returns {Promise<number>} Nueva versión del aggregate
   */
  async append(aggregateId, aggregateType, events, expectedVersion = null) {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      // Verificar versión actual (optimistic locking)
      const { rows } = await client.query(
        'SELECT MAX(event_version) as current_version FROM event_store WHERE aggregate_id = $1',
        [aggregateId]
      );

      const currentVersion = rows[0].current_version || 0;

      // Verificar conflicto de concurrencia
      if (expectedVersion !== null && currentVersion !== expectedVersion) {
        throw new Error(
          `Concurrency conflict. Expected version ${expectedVersion}, but current is ${currentVersion}`
        );
      }

      // Insertar eventos secuencialmente
      const insertedEvents = [];
      for (let i = 0; i < events.length; i++) {
        const event = events[i];
        const version = currentVersion + i + 1;

        const result = await client.query(
          `INSERT INTO event_store 
           (aggregate_id, aggregate_type, event_type, event_version, event_data, metadata)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING event_id, created_at`,
          [
            aggregateId,
            aggregateType,
            event.type,
            version,
            JSON.stringify(event.data),
            JSON.stringify(event.metadata || {
              userId: 'system',
              correlationId: event.correlationId || null,
              causationId: event.causationId || null
            })
          ]
        );

        insertedEvents.push({
          eventId: result.rows[0].event_id,
          aggregateId,
          type: event.type,
          version,
          data: event.data,
          timestamp: result.rows[0].created_at
        });
      }

      await client.query('COMMIT');

      // Publicar eventos al bus de forma asíncrona
      this.publishEvents(insertedEvents).catch(err => {
        console.error('Error publishing events to bus:', err);
      });

      return currentVersion + events.length;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Obtener todos los eventos de un aggregate
   * @param {string} aggregateId - ID del aggregate
   * @param {number} fromVersion - Versión desde la cual cargar eventos
   * @returns {Promise<Array>} Array de eventos
   */
  async getEvents(aggregateId, fromVersion = 1) {
    const { rows } = await pool.query(
      `SELECT 
        event_id,
        aggregate_id,
        aggregate_type,
        event_type,
        event_version,
        event_data,
        metadata,
        created_at
       FROM event_store 
       WHERE aggregate_id = $1 
       AND event_version >= $2 
       ORDER BY event_version ASC`,
      [aggregateId, fromVersion]
    );

    return rows.map(row => ({
      eventId: row.event_id,
      aggregateId: row.aggregate_id,
      aggregateType: row.aggregate_type,
      type: row.event_type,
      version: row.event_version,
      data: row.event_data,
      metadata: row.metadata,
      timestamp: row.created_at
    }));
  }

  /**
   * Obtener todos los eventos (con paginación)
   * @param {number} limit - Cantidad de eventos a retornar
   * @param {number} offset - Offset para paginación
   * @returns {Promise<Array>} Array de eventos
   */
  async getAllEvents(limit = 100, offset = 0) {
    const { rows } = await pool.query(
      `SELECT 
        event_id,
        aggregate_id,
        aggregate_type,
        event_type,
        event_version,
        event_data,
        metadata,
        created_at
       FROM event_store 
       ORDER BY created_at DESC 
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    return rows.map(row => ({
      eventId: row.event_id,
      aggregateId: row.aggregate_id,
      aggregateType: row.aggregate_type,
      type: row.event_type,
      version: row.event_version,
      data: row.event_data,
      metadata: row.metadata,
      timestamp: row.created_at
    }));
  }

  /**
   * Obtener eventos por rango de fechas
   * @param {Date} startDate - Fecha inicio
   * @param {Date} endDate - Fecha fin
   * @returns {Promise<Array>} Array de eventos
   */
  async getEventsByDateRange(startDate, endDate) {
    const { rows } = await pool.query(
      `SELECT 
        event_id,
        aggregate_id,
        aggregate_type,
        event_type,
        event_version,
        event_data,
        metadata,
        created_at
       FROM event_store 
       WHERE created_at BETWEEN $1 AND $2 
       ORDER BY created_at ASC`,
      [startDate, endDate]
    );

    return rows.map(row => ({
      eventId: row.event_id,
      aggregateId: row.aggregate_id,
      aggregateType: row.aggregate_type,
      type: row.event_type,
      version: row.event_version,
      data: row.event_data,
      metadata: row.metadata,
      timestamp: row.created_at
    }));
  }

  /**
   * Obtener eventos por tipo
   * @param {string} eventType - Tipo de evento
   * @param {number} limit - Límite de resultados
   * @returns {Promise<Array>} Array de eventos
   */
  async getEventsByType(eventType, limit = 100) {
    const { rows } = await pool.query(
      `SELECT 
        event_id,
        aggregate_id,
        aggregate_type,
        event_type,
        event_version,
        event_data,
        metadata,
        created_at
       FROM event_store 
       WHERE event_type = $1 
       ORDER BY created_at DESC
       LIMIT $2`,
      [eventType, limit]
    );

    return rows.map(row => ({
      eventId: row.event_id,
      aggregateId: row.aggregate_id,
      aggregateType: row.aggregate_type,
      type: row.event_type,
      version: row.event_version,
      data: row.event_data,
      metadata: row.metadata,
      timestamp: row.created_at
    }));
  }

  /**
   * Publicar eventos al Event Bus (Redis Pub/Sub)
   * @param {Array} events - Array de eventos a publicar
   */
  async publishEvents(events) {
    try {
      for (const event of events) {
        await redis.publish('events', JSON.stringify({
          eventId: event.eventId,
          aggregateId: event.aggregateId,
          eventType: event.type,
          data: event.data,
          timestamp: event.timestamp,
          version: event.version
        }));
      }
    } catch (error) {
      console.error('Error publishing events:', error);
      throw error;
    }
  }

  /**
   * Guardar snapshot de un aggregate
   * @param {string} aggregateId - ID del aggregate
   * @param {string} aggregateType - Tipo de aggregate
   * @param {number} version - Versión del snapshot
   * @param {Object} state - Estado del aggregate
   */
  async saveSnapshot(aggregateId, aggregateType, version, state) {
    try {
      await pool.query(
        `INSERT INTO snapshots (aggregate_id, aggregate_type, version, state)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (aggregate_id, version) DO UPDATE
         SET state = $4, created_at = NOW()`,
        [aggregateId, aggregateType, version, JSON.stringify(state)]
      );
    } catch (error) {
      console.error('Error saving snapshot:', error);
      throw error;
    }
  }

  /**
   * Obtener el último snapshot de un aggregate
   * @param {string} aggregateId - ID del aggregate
   * @returns {Promise<Object|null>} Snapshot o null si no existe
   */
  async getLatestSnapshot(aggregateId) {
    const { rows } = await pool.query(
      `SELECT aggregate_id, aggregate_type, version, state, created_at
       FROM snapshots 
       WHERE aggregate_id = $1 
       ORDER BY version DESC 
       LIMIT 1`,
      [aggregateId]
    );

    if (rows.length === 0) {
      return null;
    }

    return {
      aggregateId: rows[0].aggregate_id,
      aggregateType: rows[0].aggregate_type,
      version: rows[0].version,
      state: rows[0].state,
      timestamp: rows[0].created_at
    };
  }

  /**
   * Obtener conteo de eventos por aggregate
   * @param {string} aggregateId - ID del aggregate
   * @returns {Promise<number>} Cantidad de eventos
   */
  async getEventCount(aggregateId) {
    const { rows } = await pool.query(
      'SELECT COUNT(*) as count FROM event_store WHERE aggregate_id = $1',
      [aggregateId]
    );
    return parseInt(rows[0].count);
  }

  /**
   * Verificar si un aggregate existe
   * @param {string} aggregateId - ID del aggregate
   * @returns {Promise<boolean>} True si existe
   */
  async exists(aggregateId) {
    const count = await this.getEventCount(aggregateId);
    return count > 0;
  }
}

// Exportar instancia singleton
module.exports = new EventStore();