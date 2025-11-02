# 🏦 Event Sourcing Bank - Demo

Sistema bancario demostrativo implementando el patrón **Event Sourcing** con CQRS para el curso de Arquitectura de Software.

---

## 📋 Tabla de Contenidos

- [Características](#características)
- [Arquitectura](#arquitectura)
- [Requisitos](#requisitos)
- [Instalación](#instalación)
- [Uso](#uso)
- [Conceptos Clave](#conceptos-clave)
- [API Endpoints](#api-endpoints)
- [Troubleshooting](#troubleshooting)

---

## ✨ Características

### Event Sourcing
- ✅ **Eventos inmutables** como fuente de verdad
- ✅ **Historial completo** de todas las transacciones
- ✅ **Auditabilidad total** con trazabilidad
- ✅ **Time Travel Queries** - consultar estado en cualquier fecha pasada
- ✅ **Event Replay** - reconstruir proyecciones desde cero

### CQRS (Command Query Responsibility Segregation)
- ✅ Comandos separados de queries
- ✅ Escritura optimizada (Event Store)
- ✅ Lectura optimizada (Proyecciones)
- ✅ Escalamiento independiente

### Funcionalidades
- 🏦 Crear cuentas bancarias
- 💰 Realizar depósitos
- 💸 Realizar retiros
- 📊 Dashboard con estadísticas en tiempo real
- 📜 Ver historial completo de eventos
- ⏰ Auditoría: consultar saldo en fechas pasadas
- 🔄 Reconstrucción de proyecciones

---

## 🏗️ Arquitectura

```
┌─────────────┐
│   Cliente   │
└──────┬──────┘
       │
┌──────▼────────┐
│  API Gateway  │
│  (Express.js) │
└──────┬────────┘
       │
   ┌───┴────┐
   │        │
Commands  Queries
   │        │
   ▼        ▼
┌────────┐ ┌──────────┐
│Command │ │  Query   │
│Handler │ │  Handler │
└───┬────┘ └────┬─────┘
    │           │
    ▼           ▼
┌─────────┐ ┌──────────┐
│  Event  │ │   Read   │
│  Store  │ │  Model   │
│(Postgre)│ │(Postgre) │
└────┬────┘ └──────────┘
     │
     ▼
┌─────────┐
│Event Bus│
│ (Redis) │
└────┬────┘
     │
     ▼
┌─────────┐
│Projector│
└─────────┘
```

### Componentes

**Event Store**
- Base de datos append-only
- Almacena todos los eventos
- PostgreSQL con tabla especializada

**Command Handler**
- Procesa comandos del usuario
- Valida reglas de negocio
- Genera eventos

**Event Bus**
- Redis Pub/Sub
- Distribuye eventos a subscriptores
- Desacopla componentes

**Projector**
- Escucha eventos
- Actualiza proyecciones (read models)
- Puede reconstruirse desde cero

**Read Model**
- Proyecciones optimizadas para queries
- Denormalizadas
- Tablas separadas (cuentas, transacciones)

---

## 📦 Requisitos

- **Docker** y **Docker Compose** (Recomendado)
  - [Instalar Docker Desktop](https://www.docker.com/products/docker-desktop)

O alternativamente:

- **Node.js** 16+
- **PostgreSQL** 15+
- **Redis** 7+

---

## 🚀 Instalación

### Opción 1: Con Docker (Recomendado)

```bash
# 1. Clonar repositorio
git clone <tu-repo>
cd event-sourcing-bank

# 2. Iniciar servicios
docker-compose up -d

# 3. Esperar a que servicios estén listos
sleep 15

# 4. Verificar servicios
docker ps

# 5. Instalar dependencias
cd backend
npm install

# 6. Iniciar servidor
npm start
```

### Opción 2: Sin Docker

```bash
# 1. Instalar PostgreSQL y Redis
# Ubuntu/Debian:
sudo apt install postgresql redis-server

# macOS:
brew install postgresql redis

# 2. Crear base de datos
createdb eventstore
psql eventstore < database/init.sql

# 3. Instalar dependencias
cd backend
npm install

# 4. Configurar variables de entorno
cp .env.example .env
# Editar .env con tus credenciales

# 5. Iniciar Redis
redis-server

# 6. Iniciar servidor
npm start
```

### Abrir aplicación

Navega a: **http://localhost:3001**

---

## 💻 Uso

### Crear una Cuenta

1. Ir a pestaña "Crear Cuenta"
2. Ingresar ID único (ej: `CTA-001`)
3. Nombre del titular
4. Depósito inicial (opcional)
5. Click en "Crear Cuenta"

### Realizar Transacciones

**Depósito:**
1. Pestaña "Depósito"
2. ID de cuenta
3. Monto
4. Descripción (opcional)
5. Click "Depositar"

**Retiro:**
1. Pestaña "Retiro"
2. ID de cuenta
3. Monto
4. Descripción (opcional)
5. Click "Retirar"

### Ver Eventos (Event Stream)

1. Click en una cuenta de la lista
2. Panel "Event Stream" mostrará todos los eventos
3. Ver eventos en formato JSON con versiones

### Auditoría (Time Travel)

1. Sección "Viaje en el Tiempo"
2. Ingresar ID de cuenta
3. Seleccionar fecha y hora pasada
4. Click "Consultar Saldo"
5. Ver saldo exacto en esa fecha

### Reconstruir Proyecciones

Si las proyecciones se corrompen o necesitas agregar una nueva:

1. Click en "Reconstruir Proyecciones"
2. Confirmar operación
3. Sistema replay todos los eventos
4. Proyecciones reconstruidas desde cero

---

## 🎯 Conceptos Clave

### ¿Qué es Event Sourcing?

En lugar de almacenar solo el estado actual:

```
❌ Estado Tradicional:
Cuenta: { id: "123", saldo: $500 }
```

Almacenamos la secuencia completa de eventos:

```
✅ Event Sourcing:
1. CuentaCreada { id: "123", titular: "Juan" }
2. DepositoRealizado { monto: $1000 }
3. RetiroRealizado { monto: $500 }

Saldo actual = replay de eventos = $500
```

### Ventajas

1. **Auditabilidad Completa**
   - Cada cambio queda registrado permanentemente
   - Sabes quién, qué, cuándo y por qué

2. **Time Travel**
   - Consulta el estado en cualquier momento del pasado
   - Útil para debugging y análisis

3. **Event Replay**
   - Reconstruye proyecciones desde cero
   - Recuperación ante corrupción de datos

4. **Escalabilidad**
   - CQRS permite escalar lectura/escritura independientemente
   - Event streaming para procesamiento distribuido

### Flujo de un Comando

```
1. Usuario ejecuta comando: "Depositar $500"
   ↓
2. Command Handler valida reglas de negocio
   ↓
3. Se genera evento: "DepositoRealizado"
   ↓
4. Evento se persiste en Event Store
   ↓
5. Evento se publica al Event Bus
   ↓
6. Projector actualiza Read Model
   ↓
7. Usuario ve saldo actualizado
```

---

## 📡 API Endpoints

### Comandos (Escritura)

```
POST /api/commands/crear-cuenta
Body: {
  "cuentaId": "CTA-001",
  "titular": "Juan Pérez",
  "depositoInicial": 1000
}

POST /api/commands/depositar
Body: {
  "cuentaId": "CTA-001",
  "monto": 500,
  "descripcion": "Depósito en efectivo"
}

POST /api/commands/retirar
Body: {
  "cuentaId": "CTA-001",
  "monto": 200,
  "descripcion": "Retiro en cajero"
}
```

### Queries (Lectura)

```
GET /api/queries/cuentas
→ Lista todas las cuentas

GET /api/queries/cuentas/:id
→ Obtiene cuenta específica

GET /api/queries/cuentas/:id/transacciones
→ Historial de transacciones

GET /api/queries/cuentas/:id/eventos
→ Event Stream completo (todos los eventos)

GET /api/queries/cuentas/:id/saldo-en-fecha?fecha=2025-01-15T10:00:00
→ Time Travel: saldo en fecha específica

GET /api/queries/estadisticas
→ Estadísticas generales del sistema
```

### Admin

```
POST /api/admin/rebuild-projections
→ Reconstruir todas las proyecciones desde eventos
```

---

## 🛠️ Troubleshooting

### Error: "Cannot connect to PostgreSQL"

**Solución:**
```bash
# Verificar que contenedor está corriendo
docker ps

# Ver logs
docker logs eventsourcing-db

# Reiniciar
docker-compose restart postgres
```

### Error: "Redis connection refused"

**Solución:**
```bash
# Verificar Redis
docker logs eventsourcing-redis

# Reiniciar
docker-compose restart redis
```

### Proyecciones desfasadas

Si las proyecciones no coinciden con eventos:

1. Ir a la aplicación
2. Click en "Reconstruir Proyecciones"
3. Esperar que termine
4. Verificar datos

O desde línea de comandos:
```bash
curl -X POST http://localhost:3000/api/admin/rebuild-projections
```

### Ver eventos directamente en DB

```bash
# Conectar a PostgreSQL
docker exec -it eventsourcing-db psql -U eventuser -d eventstore

# Ver todos los eventos
SELECT * FROM event_store ORDER BY created_at DESC LIMIT 10;

# Ver eventos de una cuenta específica
SELECT * FROM event_store WHERE aggregate_id = 'CTA-001';

# Salir
\q
```

---

## 📊 Queries SQL Útiles

### Ver último evento de cada cuenta

```sql
SELECT DISTINCT ON (aggregate_id) 
  aggregate_id,
  event_type,
  event_data,
  created_at
FROM event_store
WHERE aggregate_type = 'CuentaBancaria'
ORDER BY aggregate_id, event_version DESC;
```

### Contar eventos por tipo

```sql
SELECT 
  event_type,
  COUNT(*) as cantidad
FROM event_store
GROUP BY event_type
ORDER BY cantidad DESC;
```

### Calcular saldo actual desde eventos

```sql
SELECT 
  aggregate_id,
  SUM(CASE 
    WHEN event_type = 'DepositoRealizado' 
    THEN (event_data->>'monto')::DECIMAL
    WHEN event_type = 'RetiroRealizado' 
    THEN -(event_data->>'monto')::DECIMAL
    ELSE 0
  END) as saldo_calculado
FROM event_store
WHERE aggregate_type = 'CuentaBancaria'
GROUP BY aggregate_id;
```

### Verificar consistencia entre eventos y proyección

```sql
SELECT 
  c.cuenta_id,
  c.saldo as saldo_proyeccion,
  calc.saldo_eventos,
  c.saldo - calc.saldo_eventos as diferencia
FROM cuentas c
LEFT JOIN (
  SELECT 
    aggregate_id,
    SUM(CASE 
      WHEN event_type = 'DepositoRealizado' 
      THEN (event_data->>'monto')::DECIMAL
      WHEN event_type = 'RetiroRealizado' 
      THEN -(event_data->>'monto')::DECIMAL
      ELSE 0
    END) as saldo_eventos
  FROM event_store
  WHERE aggregate_type = 'CuentaBancaria'
  GROUP BY aggregate_id
) calc ON c.cuenta_id = calc.aggregate_id
WHERE ABS(c.saldo - calc.saldo_eventos) > 0.01;
```

---

## 🎓 Aprendizajes Clave

### 1. Eventos son Inmutables

Una vez creado, un evento NUNCA se modifica. Si hay un error:

```javascript
// ❌ INCORRECTO: Modificar evento
UPDATE event_store SET event_data = {...} WHERE event_id = '123';

// ✅ CORRECTO: Evento compensatorio
{
  type: 'DepositoRevertido',
  data: {
    eventoOriginal: 'evt_123',
    razon: 'Error en monto'
  }
}
```

### 2. Nombrado de Eventos

Siempre en tiempo pasado:

```javascript
// ✅ CORRECTO
CuentaCreada
DepositoRealizado
RetiroRealizado

// ❌ INCORRECTO
CrearCuenta
RealizarDeposito
RetirarDinero
```

### 3. Consistencia Eventual

Las proyecciones NO se actualizan instantáneamente:

```
T0: Comando ejecutado → Evento guardado
T1: (+5ms) Evento publicado
T2: (+10ms) Proyección actualizada

Usuario puede leer estado desactualizado entre T0 y T2
```

**Solución:** Diseñar UI que tolere este delay

### 4. Snapshots para Performance

Con muchos eventos, reconstruir es lento:

```javascript
// Sin snapshot: procesar 10,000 eventos
loadAggregate() // ~500ms

// Con snapshot cada 100 eventos:
loadSnapshot() + replayLast100Events() // ~20ms
```

