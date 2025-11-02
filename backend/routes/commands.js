const express = require('express');
const router = express.Router();
const CommandHandler = require('../application/CommandHandler');

// Crear cuenta
router.post('/crear-cuenta', async (req, res) => {
  try {
    const { cuentaId, titular, depositoInicial } = req.body;

    if (!cuentaId || !titular) {
      return res.status(400).json({ 
        error: 'cuentaId y titular son requeridos' 
      });
    }

    const result = await CommandHandler.crearCuenta({
      cuentaId,
      titular,
      depositoInicial: parseFloat(depositoInicial) || 0
    });

    res.status(201).json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Realizar depósito
router.post('/depositar', async (req, res) => {
  try {
    const { cuentaId, monto, descripcion } = req.body;

    if (!cuentaId || !monto) {
      return res.status(400).json({ 
        error: 'cuentaId y monto son requeridos' 
      });
    }

    const result = await CommandHandler.realizarDeposito({
      cuentaId,
      monto: parseFloat(monto),
      descripcion
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Realizar retiro
router.post('/retirar', async (req, res) => {
  try {
    const { cuentaId, monto, descripcion } = req.body;

    if (!cuentaId || !monto) {
      return res.status(400).json({ 
        error: 'cuentaId y monto son requeridos' 
      });
    }

    const result = await CommandHandler.realizarRetiro({
      cuentaId,
      monto: parseFloat(monto),
      descripcion
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;