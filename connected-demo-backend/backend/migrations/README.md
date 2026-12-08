# Database Migrations

Este directorio contiene todos los migrations SQL para DocuScout. El sistema está diseñado para ser:
- **Idempotente**: Se pueden ejecutar múltiples veces sin errores
- **Trackeado**: Cada ejecución se registra en `schema_migrations`
- **Versionado**: Archivos numerados para orden de ejecución
- **Auditable**: Checksums SHA256 detectan cambios

## Estructura

```
001_initial_schema.sql   - Tablas base (organizations, users, roles, products, etc.)
002_quote_tables.sql     - Tablas de quotes, versiones, line items
003_event_log.sql        - Event logging y auditoría
```

## Flujo de Ejecución

1. **Al iniciar la aplicación** (`npm run dev` o Lambda cold start):
   - Lee todos los archivos SQL en esta carpeta
   - Compara con tabla `schema_migrations` en DB
   - Ejecuta solo las migrations pendientes
   - Registra ejecución con checksum

2. **Tabla de tracking** (`schema_migrations`):
```sql
CREATE TABLE schema_migrations (
  version INTEGER PRIMARY KEY,          -- 001, 002, 003...
  name VARCHAR(255) NOT NULL UNIQUE,    -- initial_schema, quote_tables...
  checksum VARCHAR(64),                 -- SHA256 del archivo SQL
  executed_at TIMESTAMPTZ DEFAULT NOW()
);
```

## Endpoints de Administración

Require header: `Authorization: Bearer <ADMIN_MIGRATION_TOKEN>`

### GET `/api/admin/migrations/status`
Obtiene estado actual de migraciones:
```bash
curl -H "Authorization: Bearer <token>" \
  https://api.docuscout.com/api/admin/migrations/status
```

Respuesta:
```json
{
  "available": [
    { "version": 1, "name": "initial_schema", "checksum": "abc123..." },
    { "version": 2, "name": "quote_tables", "checksum": "def456..." }
  ],
  "executed": [
    { "version": 1, "name": "initial_schema", "executed_at": "2026-01-22T10:30:00Z" }
  ],
  "pending": [
    { "version": 2, "name": "quote_tables" }
  ],
  "summary": {
    "total": 2,
    "executed": 1,
    "pending": 1
  }
}
```

### POST `/api/admin/migrations/run`
Ejecuta todas las migraciones pendientes:
```bash
curl -X POST -H "Authorization: Bearer <token>" \
  https://api.docuscout.com/api/admin/migrations/run
```

Respuesta:
```json
{
  "success": true,
  "executed": [
    { "version": 2, "name": "quote_tables" }
  ],
  "skipped": [
    { "version": 1, "name": "initial_schema" }
  ],
  "errors": [],
  "timestamp": "2026-01-22T10:35:00Z"
}
```

### GET `/api/admin/migrations/verify`
Verifica checksums (detecta si archivos fueron modificados):
```bash
curl -H "Authorization: Bearer <token>" \
  https://api.docuscout.com/api/admin/migrations/verify
```

## Agregar Nueva Migration

1. **Crear archivo numerado**:
```bash
# Crear 004_new_feature.sql
touch backend/migrations/004_new_feature.sql
```

2. **Escribir SQL idempotente**:
```sql
-- Migration: 004_new_feature.sql
-- Usar CREATE TABLE IF NOT EXISTS, ADD COLUMN IF NOT EXISTS, etc.

CREATE TABLE IF NOT EXISTS new_table (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  -- ...
);
CREATE INDEX IF NOT EXISTS idx_new_table_org ON new_table(org_id);
```

3. **Guardar en git** y la siguiente vez que se inicie:
   - Automáticamente se detecta como pendiente
   - Se ejecuta y se registra en `schema_migrations`

## Características de Seguridad

✅ **Idempotencia**: `CREATE TABLE IF NOT EXISTS` previene errores  
✅ **Checksum tracking**: Detecta si archivo fue modificado  
✅ **Rate limiting**: El endpoint de migraciones se rate-limita  
✅ **Token auth**: Requiere `ADMIN_MIGRATION_TOKEN`  
✅ **Logging**: Todas las operaciones se auditan  
✅ **Transacciones**: Cada statement es atómico  

## Verificar Estado en Producción

```bash
# Ver qué migraciones se han ejecutado
SELECT * FROM schema_migrations ORDER BY version;

# Ver checksums para detectar modificaciones
SELECT version, name, checksum FROM schema_migrations WHERE version = 1;
```

## Rollback Manual

Si necesitas revertir una migration (NO recomendado en prod):

```sql
-- 1. Primero remove datos dependientes (si aplica)
DROP TABLE IF EXISTS quote_versions CASCADE;
DROP TABLE IF EXISTS quote_line_items CASCADE;
DROP TABLE IF EXISTS quote_adjustments CASCADE;

-- 2. Luego borra el registro de migration
DELETE FROM schema_migrations WHERE version = 2;

-- 3. La próxima vez que la app inicie, reejecutará migration 2
```

## Mejores Prácticas

1. **Siempre usa `IF NOT EXISTS`** en CREATE y ALTER statements
2. **Mantén migrations pequeñas** - un cambio lógico por archivo
3. **Comenta el propósito** al inicio del archivo
4. **Usa UNIQUE constraints** en `schema_migrations` para evitar duplicados
5. **Test localmente** antes de mergear a producción
6. **Versiona en git** - nunca modifiques una migration ya ejecutada

## Monitoreo

Monitorea en producción:
```sql
-- Últimas 10 migrations ejecutadas
SELECT * FROM schema_migrations ORDER BY executed_at DESC LIMIT 10;

-- Ver si hay pending
SELECT COUNT(*) as pending_count FROM schema_migrations 
WHERE version > (SELECT MAX(version) FROM schema_migrations);
```
