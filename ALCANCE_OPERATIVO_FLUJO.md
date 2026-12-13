# Alcance operativo — INFINITY FACTORING

**Versión de trabajo:** 1.0  
**Empresa propietaria y única operadora:** FLUJO FACTORING S.A.

Este documento prevalece sobre cualquier referencia anterior en el repositorio a comercialización SaaS, multiempresa o administración de tenants. INFINITY FACTORING se construye exclusivamente para FLUJO FACTORING S.A.

## 1. Modelo de operación

- Existe una sola empresa operativa: FLUJO FACTORING S.A.
- No se ofrecerá el sistema como SaaS ni se habilitará alta de empresas clientes/tenants.
- Se conserva el concepto técnico `Organization` como representación de FLUJO FACTORING S.A. y `Branch` para sus sucursales. No representa una capacidad de multiempresa comercial.
- Los usuarios internos pertenecen a FLUJO FACTORING S.A. y operan conforme a permisos asignados.
- Los clientes de factoring son personas naturales o jurídicas externas. No son organizaciones propietarias del sistema ni tenants.
- Los expedientes, solicitudes y archivos de cada cliente deben permanecer separados y ser accesibles únicamente a usuarios internos autorizados y al propio cliente según su ámbito.

## 2. Primera entrega funcional (MVP)

Incluye:
1. Registro y administración de clientes (persona natural y persona jurídica).
2. Registro y seguimiento de solicitudes de compra de cartera.
3. Expediente digital por solicitud.
4. Carga, consulta y descarga controlada de documentos privados.
5. Revisión documental, observaciones y requerimientos de subsanación.
6. Doble aprobación independiente, con trazabilidad de cada decisión.
7. Auditoría de acciones relevantes.
8. Panel interno de seguimiento y portal del cliente para consultar sus solicitudes y observaciones.

No incluye en este MVP: cotizador, tasas, porcentajes, fórmulas de descuento, compra definitiva de cartera, formalización contractual, desembolsos, tesorería, cobranzas, pagos ni contabilidad.

## 3. Reglas de negocio y seguridad

- No inventar tasas, fórmulas, requisitos documentales ni condiciones comerciales.
- No presentar datos de prueba como operaciones reales.
- Un cliente externo solo puede consultar sus propios datos, solicitudes y archivos.
- La autorización de un usuario interno se verifica en backend; ocultar enlaces en la interfaz no es un control de acceso.
- Las dos aprobaciones deben ser realizadas por usuarios distintos. Un solicitante no puede aprobar su propia solicitud.
- Cada transición relevante debe dejar registro de actor, fecha, acción y resultado.
- Los archivos se guardan en almacenamiento privado; no se publican rutas o URLs permanentes accesibles sin autorización.
- Las operaciones de base de datos deben respetar RLS y el contexto validado de sesión.
- No se permite modificar producción ni desplegar sin autorización expresa.

## 4. Arquitectura que se conserva

- Next.js, TypeScript, PostgreSQL y Prisma existentes.
- Autenticación, sesiones, roles, permisos y auditoría existentes, sujetos a la auditoría de seguridad correspondiente.
- PostgreSQL Row Level Security (RLS).
- `Organization` como registro único de FLUJO FACTORING S.A.
- `Branch` para sucursales de la misma empresa.
- No eliminar modelos, funciones o políticas existentes de forma automática. Cualquier simplificación debe preservar la seguridad y tener una migración reversible.

## 5. Orden de construcción

1. Modelo de clientes, solicitudes y expedientes.
2. API y pantallas de gestión de clientes y solicitudes.
3. Archivos privados y revisión documental.
4. Flujo de observaciones y subsanación.
5. Doble aprobación independiente.
6. Portal de cliente, seguimiento y auditoría integral.
7. Pruebas unitarias, integración y aislamiento de acceso por cliente.

## 6. Criterio de entrega

Una funcionalidad se considera entregada cuando existe código integrado en la rama de trabajo, migración versionada si corresponde, pruebas ejecutadas con resultado verificable y recorrido funcional completo. Un documento de diseño o una pantalla sin operaciones reales no constituye entrega funcional.
