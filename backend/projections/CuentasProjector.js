const { pool } = require('../config/database');
const redis = require('../config/redis');

class CuentasProjector {
  async start() {
    console.log('📊 Iniciando Projector de Cuentas...');

    // Suscribirse a eventos
    const subscriber = redis.duplicate();
    await subscriber.connect();

    subscriber.subscribe('events', (message) => {
      const event = JSON.parse(message);
      this.handleEvent(event).catch(err => {
        console.error('Error procesando evento:', err);
      });
    });

    console.log('✓ Projector suscrito a eventos');
  }

  async handleEvent(event) {
    console.log(`Proyectando evento: ${event.eventType}`);

    try {
      switch (event.eventType) {
        case 'CuentaCreada':
          await this.onCuentaCreada(event);
          break;

        case 'DepositoRealizado':
          await this.onDepositoRealizado(event);
          break;

        case 'RetiroRealizado':
          await this.onRetiroRealizado(event);
          break;

        case 'CuentaCerrada':
          await this.onCuentaCerrada(event);
          break;
      }
    } catch (error) {
      console.error(`Error proyectando ${event.eventType}:`, error);
      throw error;
    }
  }

  async onCuentaCreada(event) {
    const { cuentaId, titular, depositoInicial } = event.data;

    await pool.query(
      `INSERT INTO cuentas (cuenta_id, titular, saldo, estado, created_at, version)
       VALUES ($1, $2, $3, 'ACTIVA', $4, 1)
       ON CONFLICT (cuenta_id) DO NOTHING`,
      [cuentaId, titular, depositoInicial || 0, event.timestamp]
    );
  }

  async onDepositoRealizado(event) {
    const { monto, descripcion, saldoAnterior } = event.data;
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Actualizar saldo
      const result = await client.query(
        `UPDATE cuentas 
         SET saldo = saldo + $1,
             updated_at = NOW(),
             version = version + 1
         WHERE cuenta_id = $2
         RETURNING saldo`,
        [monto, event.aggregateId]
      );

      const nuevoSaldo = result.rows[0].saldo;

      // Insertar transacción
      await client.query(
        `INSERT INTO transacciones 
         (transaccion_id, cuenta_id, tipo, monto, descripcion, saldo_anterior, saldo_nuevo, fecha, event_version)
         VALUES (gen_random_uuid(), $1, 'DEPOSITO', $2, $3, $4, $5, $6, 
                 (SELECT version FROM cuentas WHERE cuenta_id = $1))`,
        [event.aggregateId, monto, descripcion || 'Depósito', 
         saldoAnterior || nuevoSaldo - monto, nuevoSaldo, event.timestamp]
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async onRetiroRealizado(event) {
    const { monto, descripcion, saldoAnterior } = event.data;
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Actualizar saldo
      const result = await client.query(
        `UPDATE cuentas 
         SET saldo = saldo - $1,
             updated_at = NOW(),
             version = version + 1
         WHERE cuenta_id = $2
         RETURNING saldo`,
        [monto, event.aggregateId]
      );

      const nuevoSaldo = result.rows[0].saldo;

      // Insertar transacción
      await client.query(
        `INSERT INTO transacciones 
         (transaccion_id, cuenta_id, tipo, monto, descripcion, saldo_anterior, saldo_nuevo, fecha, event_version)
         VALUES (gen_random_uuid(), $1, 'RETIRO', $2, $3, $4, $5, $6,
                 (SELECT version FROM cuentas WHERE cuenta_id = $1))`,
        [event.aggregateId, monto, descripcion || 'Retiro',
         saldoAnterior || nuevoSaldo + monto, nuevoSaldo, event.timestamp]
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async onCuentaCerrada(event) {
    await pool.query(
      `UPDATE cuentas 
       SET estado = 'CERRADA',
           updated_at = NOW()
       WHERE cuenta_id = $1`,
      [event.aggregateId]
    );
  }

  // Reconstruir proyección desde cero
  async rebuild() {
    console.log('🔄 Reconstruyendo proyección de cuentas...');

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Limpiar proyecciones
      await client.query('TRUNCATE cuentas, transacciones CASCADE');

      // Obtener todos los eventos
      const { rows: eventos } = await client.query(
        `SELECT * FROM event_store 
         WHERE aggregate_type = 'CuentaBancaria'
         ORDER BY created_at, event_version`
      );

      // Reproducir eventos
      for (const evento of eventos) {
        await this.handleEvent({
          aggregateId: evento.aggregate_id,
          eventType: evento.event_type,
          data: evento.event_data,
          timestamp: evento.created_at
        });
      }

      await client.query('COMMIT');
      console.log(`✓ Proyección reconstruida: ${eventos.length} eventos procesados`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

module.exports = new CuentasProjector();