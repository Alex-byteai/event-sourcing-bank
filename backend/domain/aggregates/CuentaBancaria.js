class CuentaBancaria {
  constructor(cuentaId) {
    this.cuentaId = cuentaId;
    this.titular = null;
    this.saldo = 0;
    this.estado = 'NUEVA';
    this.version = 0;
    this.cambiosPendientes = [];
  }

  // Command handlers
  static crear(cuentaId, titular, depositoInicial = 0) {
    if (!cuentaId || !titular) {
      throw new Error('ID y titular son requeridos');
    }

    const cuenta = new CuentaBancaria(cuentaId);
    cuenta.aplicarCambio({
      type: 'CuentaCreada',
      data: { cuentaId, titular, depositoInicial }
    });

    if (depositoInicial > 0) {
      cuenta.aplicarCambio({
        type: 'DepositoRealizado',
        data: { monto: depositoInicial, descripcion: 'Depósito inicial' }
      });
    }

    return cuenta;
  }

  depositar(monto, descripcion = '') {
    if (this.estado !== 'ACTIVA') {
      throw new Error('La cuenta no está activa');
    }

    if (monto <= 0) {
      throw new Error('El monto debe ser positivo');
    }

    this.aplicarCambio({
      type: 'DepositoRealizado',
      data: { monto, descripcion, saldoAnterior: this.saldo }
    });
  }

  retirar(monto, descripcion = '') {
    if (this.estado !== 'ACTIVA') {
      throw new Error('La cuenta no está activa');
    }

    if (monto <= 0) {
      throw new Error('El monto debe ser positivo');
    }

    if (this.saldo < monto) {
      throw new Error(`Saldo insuficiente. Saldo actual: ${this.saldo}, Retiro solicitado: ${monto}`);
    }

    this.aplicarCambio({
      type: 'RetiroRealizado',
      data: { monto, descripcion, saldoAnterior: this.saldo }
    });
  }

  cerrar(razon) {
    if (this.estado !== 'ACTIVA') {
      throw new Error('La cuenta ya no está activa');
    }

    if (this.saldo > 0) {
      throw new Error('No se puede cerrar una cuenta con saldo positivo');
    }

    this.aplicarCambio({
      type: 'CuentaCerrada',
      data: { razon }
    });
  }

  // Event handlers
  aplicarCambio(evento) {
    this.aplicarEvento(evento);
    this.cambiosPendientes.push(evento);
  }

  aplicarEvento(evento) {
    switch (evento.type) {
      case 'CuentaCreada':
        this.titular = evento.data.titular;
        this.estado = 'ACTIVA';
        break;

      case 'DepositoRealizado':
        this.saldo += evento.data.monto;
        break;

      case 'RetiroRealizado':
        this.saldo -= evento.data.monto;
        break;

      case 'CuentaCerrada':
        this.estado = 'CERRADA';
        break;
    }

    this.version++;
  }

  cargarDesdeHistorial(eventos) {
    eventos.forEach(evento => {
      this.aplicarEvento(evento);
    });
    this.cambiosPendientes = [];
  }

  obtenerCambiosPendientes() {
    return this.cambiosPendientes;
  }

  limpiarCambios() {
    this.cambiosPendientes = [];
  }
}

module.exports = CuentaBancaria;