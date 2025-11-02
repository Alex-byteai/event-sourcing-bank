const EventStore = require('../infrastructure/EventStore');
const CuentaBancaria = require('../domain/aggregates/CuentaBancaria');

class CommandHandler {
  async crearCuenta(command) {
    const { cuentaId, titular, depositoInicial } = command;

    // Verificar que no exista
    const eventos = await EventStore.getEvents(cuentaId);
    if (eventos.length > 0) {
      throw new Error('La cuenta ya existe');
    }

    // Crear aggregate
    const cuenta = CuentaBancaria.crear(cuentaId, titular, depositoInicial);

    // Persistir eventos
    await EventStore.append(
      cuentaId,
      'CuentaBancaria',
      cuenta.obtenerCambiosPendientes(),
      0 // expectedVersion
    );

    return { success: true, cuentaId };
  }

  async realizarDeposito(command) {
    const { cuentaId, monto, descripcion } = command;

    // Cargar aggregate
    const cuenta = await this.cargarCuenta(cuentaId);

    // Ejecutar comando
    cuenta.depositar(monto, descripcion);

    // Persistir eventos
    await EventStore.append(
      cuentaId,
      'CuentaBancaria',
      cuenta.obtenerCambiosPendientes(),
      cuenta.version - cuenta.obtenerCambiosPendientes().length
    );

    return { success: true, nuevoSaldo: cuenta.saldo };
  }

  async realizarRetiro(command) {
    const { cuentaId, monto, descripcion } = command;

    // Cargar aggregate
    const cuenta = await this.cargarCuenta(cuentaId);

    // Ejecutar comando
    cuenta.retirar(monto, descripcion);

    // Persistir eventos
    await EventStore.append(
      cuentaId,
      'CuentaBancaria',
      cuenta.obtenerCambiosPendientes(),
      cuenta.version - cuenta.obtenerCambiosPendientes().length
    );

    return { success: true, nuevoSaldo: cuenta.saldo };
  }

  async cargarCuenta(cuentaId) {
    const eventos = await EventStore.getEvents(cuentaId);

    if (eventos.length === 0) {
      throw new Error('Cuenta no encontrada');
    }

    const cuenta = new CuentaBancaria(cuentaId);
    cuenta.cargarDesdeHistorial(eventos);

    return cuenta;
  }
}

module.exports = new CommandHandler();