
-- Extensión requerida para gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Event Store
CREATE TABLE event_store (
    event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_id VARCHAR(255) NOT NULL,
    aggregate_type VARCHAR(100) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    event_version INTEGER NOT NULL,
    event_data JSONB NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT unique_aggregate_version UNIQUE (aggregate_id, event_version)
);

CREATE INDEX idx_aggregate_events ON event_store(aggregate_id, event_version);
CREATE INDEX idx_event_type ON event_store(event_type);
CREATE INDEX idx_created_at ON event_store(created_at DESC);

-- Snapshots
CREATE TABLE snapshots (
    snapshot_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_id VARCHAR(255) NOT NULL,
    aggregate_type VARCHAR(100) NOT NULL,
    version INTEGER NOT NULL,
    state JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT unique_aggregate_snapshot UNIQUE (aggregate_id, version)
);

CREATE INDEX idx_latest_snapshot ON snapshots(aggregate_id, version DESC);

-- Proyección: Cuentas
CREATE TABLE cuentas (
    cuenta_id VARCHAR(255) PRIMARY KEY,
    titular VARCHAR(255) NOT NULL,
    saldo DECIMAL(15,2) NOT NULL DEFAULT 0,
    estado VARCHAR(50) NOT NULL DEFAULT 'ACTIVA',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    version INTEGER NOT NULL DEFAULT 0
);

-- Proyección: Transacciones
CREATE TABLE transacciones (
    transaccion_id UUID PRIMARY KEY,
    cuenta_id VARCHAR(255) REFERENCES cuentas(cuenta_id),
    tipo VARCHAR(50) NOT NULL,
    monto DECIMAL(15,2) NOT NULL,
    descripcion TEXT,
    saldo_anterior DECIMAL(15,2),
    saldo_nuevo DECIMAL(15,2),
    fecha TIMESTAMPTZ NOT NULL,
    event_version INTEGER NOT NULL
);

CREATE INDEX idx_cuenta_transacciones ON transacciones(cuenta_id, fecha DESC);

-- Vista para auditoría
CREATE VIEW auditoria_completa AS
SELECT 
    e.event_id,
    e.aggregate_id AS cuenta_id,
    e.event_type,
    e.event_data,
    e.event_version,
    e.created_at,
    c.titular,
    c.saldo AS saldo_actual
FROM event_store e
LEFT JOIN cuentas c ON e.aggregate_id = c.cuenta_id
WHERE e.aggregate_type = 'CuentaBancaria'
ORDER BY e.created_at DESC;

-- ==========================================
-- Función corregida para calcular saldo en fecha específica
-- ==========================================
CREATE OR REPLACE FUNCTION calcular_saldo_en_fecha(
    p_cuenta_id VARCHAR,
    p_fecha TIMESTAMPTZ
)
RETURNS DECIMAL(15,2) AS $$
DECLARE
    v_saldo DECIMAL(15,2) := 0;
    v_event RECORD;
BEGIN
    FOR v_event IN 
        SELECT event_type, event_data
        FROM event_store
        WHERE aggregate_id = p_cuenta_id
        AND created_at <= p_fecha
        ORDER BY event_version
    LOOP
        CASE v_event.event_type
            WHEN 'CuentaCreada' THEN
                v_saldo := 0;
            WHEN 'DepositoRealizado' THEN
                v_saldo := v_saldo + (v_event.event_data->>'monto')::DECIMAL;
            WHEN 'RetiroRealizado' THEN
                v_saldo := v_saldo - (v_event.event_data->>'monto')::DECIMAL;
        END CASE;
    END LOOP;
    
    RETURN v_saldo;
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- Datos de ejemplo
-- ==========================================
INSERT INTO cuentas (cuenta_id, titular, saldo, created_at, version) VALUES
('CTA-001', 'Juan Pérez', 5000.00, NOW() - INTERVAL '30 days', 1),
('CTA-002', 'María García', 3500.00, NOW() - INTERVAL '25 days', 1),
('CTA-003', 'Carlos López', 10000.00, NOW() - INTERVAL '20 days', 1);
