# PROJECT_SPEC — INFINITY FACTORING

Documento de especificación maestra del proyecto. El texto siguiente se incorpora completo, tal como fue entregado el 30 de noviembre de 2026. La Fase 1 cubre arquitectura, base de datos, autenticación y seguridad. Los módulos de negocio de las fases 2 a 14 no se implementan hasta una autorización expresa.

---
# INSTRUCCIONES MAESTRAS DE DESARROLLO
# PROYECTO: INFINITY FACTORING

## 1. IDENTIDAD DEL PROYECTO

Desarrollar una plataforma profesional denominada INFINITY FACTORING para la empresa FLUJO FACTORING S.A., cuyo representante es el señor Marco Basantes.

El sistema permitirá administrar la compra de cartera, negociación de documentos de valor, descuentos financieros, costos operativos, desembolsos, cobranzas y control de rentabilidad.

El producto deberá tener arquitectura escalable, seguridad empresarial y diseño moderno. Se construye exclusivamente para FLUJO FACTORING S.A.; no es un producto SaaS ni multiempresa.

El proyecto contempla dos interfaces:

1. Panel administrativo para FLUJO FACTORING S.A.
2. Aplicación web para clientes, con registro, envío de documentos y solicitudes de compra de cartera.

## 2. REGLAS GENERALES DE DESARROLLO

Antes de escribir código:

- Inspeccionar todo el repositorio.
- Identificar tecnologías existentes.
- Revisar package.json.
- Revisar schema.prisma.
- Revisar variables de entorno.
- Revisar la estructura de carpetas.
- Revisar las migraciones existentes.
- Identificar funcionalidades ya desarrolladas.
- No sobrescribir código funcional.
- No eliminar funcionalidades existentes.
- No modificar configuraciones productivas sin autorización.

Si el repositorio está vacío, inicializar Next.js, TypeScript, PostgreSQL y Prisma.

Utilizar arquitectura modular y separación de responsabilidades.

Todo desarrollo debe tener:
- Validaciones de backend.
- Validaciones de frontend.
- Manejo de errores.
- Registro de auditoría.
- Pruebas automatizadas.
- Migraciones versionadas.
- Documentación técnica.

No crear botones decorativos sin funcionalidad.

No utilizar información ficticia como si fuera información real de operaciones.

## 3. ARQUITECTURA DE UNA SOLA EMPRESA Y MÚLTIPLES USUARIOS

INFINITY FACTORING es de uso exclusivo de FLUJO FACTORING S.A. No se desarrollará comercialización SaaS, alta de tenants ni administración de empresas externas.

Implementar:

- Una única organización operativa: FLUJO FACTORING S.A. El modelo técnico Organization se conserva como representación de esta empresa, no como soporte multiempresa.
- Sucursales de FLUJO FACTORING S.A. mediante Branch cuando la empresa las requiera.
- Usuarios internos, roles y permisos.
- Clientes externos personas naturales y jurídicas; no son tenants ni organizaciones propietarias.
- Separación de solicitudes, expedientes y archivos por cliente.
- Auditoría de operaciones.

La autorización se aplica por usuario y por expediente/cliente. Un cliente externo solo puede consultar su propia información. Los usuarios internos acceden según sus permisos y funciones. Se conserva RLS como defensa adicional.

## 4. MÓDULOS DEL SISTEMA

### MÓDULO 1: DASHBOARD

Mostrar:

- Capital disponible.
- Cartera adquirida.
- Cartera vigente.
- Cartera vencida.
- Operaciones pendientes.
- Desembolsos.
- Recuperaciones.
- Rentabilidad proyectada.
- Rentabilidad realizada.
- Vencimientos próximos.
- Alertas de cobranza.
- Indicadores por período.

Filtros por fecha, cliente, tipo de documento y estado.

### MÓDULO 2: CLIENTES

Registrar personas naturales y jurídicas.

Campos:
- Cédula o RUC.
- Nombres o razón social.
- Dirección.
- Teléfono.
- Correo.
- Actividad económica.
- Representante legal.
- Información bancaria.
- Documentos de identificación.
- Beneficiarios finales.
- Observaciones.

Permitir consultar el historial de operaciones de cada cliente.

### MÓDULO 3: DOCUMENTOS DE VALOR

Crear un registro centralizado de documentos con las siguientes categorías:

1. Cheques.
2. Facturas comerciales negociables.
3. Letras de cambio.
4. Pagarés.
5. Carteras de crédito.
6. Otros derechos de cobro.

Cada documento tendrá:
- Código interno.
- Número externo.
- Tipo.
- Cedente.
- Deudor.
- Beneficiario.
- Valor nominal.
- Saldo pendiente.
- Fecha de emisión.
- Fecha de vencimiento.
- Estado.
- Archivos adjuntos.
- Historial de cambios.
- Historial de cesiones y endosos.

Controlar documentos duplicados y evitar compras simultáneas del mismo documento.

### MÓDULO 4: CONFIGURACIÓN FINANCIERA

ESTE MÓDULO ES CRÍTICO.

FLUJO FACTORING S.A. proporcionará los formatos y condiciones comerciales que utiliza actualmente.

El sistema debe permitir configurar:

- Porcentajes de descuento.
- Tasas financieras.
- Descuentos por plazo.
- Costos operativos internos.
- Comisiones.
- Gastos administrativos.
- Otros valores de negociación.
- Reglas por tipo de documento.
- Reglas por plazo.
- Condiciones particulares por cliente.
- Vigencia de parámetros.

No inventar porcentajes ni fórmulas.

No asumir que todos los documentos utilizan la misma metodología.

Crear un módulo de administración financiera donde los usuarios autorizados puedan modificar parámetros sin intervención del programador.

Guardar historial de cada modificación, usuario responsable, fecha y motivo.

### MÓDULO 5: COTIZADOR DE COMPRA DE CARTERA

Crear un cotizador automático.

Debe permitir:

1. Seleccionar cliente.
2. Seleccionar documento.
3. Ingresar valor nominal.
4. Registrar vencimiento.
5. Aplicar parámetros comerciales.
6. Calcular descuentos.
7. Calcular costos operativos.
8. Determinar valor neto.
9. Generar liquidación preliminar.
10. Generar propuesta para el cliente.

Mostrar el desglose completo de cada concepto.

Los cálculos deben ejecutarse en backend utilizando precisión decimal, nunca mediante operaciones financieras basadas exclusivamente en números de punto flotante del navegador.

### MÓDULO 6: COMPRA DE CARTERA

Permitir operaciones individuales y masivas.

Estados:

- Borrador.
- En revisión.
- Pendiente de aprobación.
- Aprobada.
- Rechazada.
- Pendiente de formalización.
- Pendiente de desembolso.
- Desembolsada.
- Cancelada.

Cada operación tendrá un expediente digital.

Incluir:
- Datos del cedente.
- Datos del deudor.
- Documentos negociados.
- Valor nominal.
- Descuentos.
- Costos internos.
- Valor neto.
- Condiciones comerciales.
- Contrato.
- Aprobaciones.
- Comprobante de desembolso.

### MÓDULO 7: TÉRMINOS Y CONDICIONES

FLUJO FACTORING S.A. entregará su formato contractual y términos y condiciones de compra de cartera.

Implementar un generador documental que:

- Utilice el formato entregado.
- Incorpore datos de la empresa.
- Incorpore datos del cliente.
- Incorpore documentos negociados.
- Incorpore descuentos.
- Incorpore costos operativos.
- Incorpore el valor neto.
- Incorpore las condiciones particulares.
- Genere PDF.
- Permita revisión antes de emitir.

No modificar unilateralmente las cláusulas del cliente.

Mantener versiones de las plantillas contractuales.

### MÓDULO 8: APROBACIONES

Implementar niveles de autorización.

- Registro de operación.
- Revisión documental.
- Aprobación financiera.
- Formalización.
- Autorización de desembolso.

Permitir configurar límites por monto y usuario.

Evitar que un usuario apruebe su propia operación cuando la política de segregación lo prohíba.

### MÓDULO 9: TESORERÍA

- Cuentas bancarias.
- Registro de desembolsos.
- Registro de transferencias.
- Comprobantes.
- Ingresos.
- Egresos.
- Movimientos.
- Saldos.
- Conciliación bancaria.

No permitir desembolsos duplicados.

### MÓDULO 10: COBRANZAS

- Calendario de vencimientos.
- Alertas preventivas.
- Documentos vencidos.
- Registro de pagos parciales.
- Pagos totales.
- Saldos pendientes.
- Gestiones de cobranza.
- Compromisos de pago.
- Historial de recuperación.

### MÓDULO 11: CONTABILIDAD BÁSICA

- Plan de cuentas.
- Períodos contables.
- Asientos.
- Movimientos.
- Ingresos.
- Egresos.
- Conciliación.
- Exportación para contador.

Los asientos deben estar equilibrados y conservar trazabilidad.

La política de reconocimiento contable deberá ser configurable y validada por el contador de la empresa.

### MÓDULO 12: REPORTES INSTITUCIONALES

Implementar herramientas de preparación y exportación de información para:

UAFE:
- Registro de operaciones.
- Alertas de montos.
- Acumulación de operaciones.
- Debida diligencia.
- Preparación de información RESU.
- Expedientes y alertas ROS.
- Control de reportes.

SRI:
- Información tributaria.
- RUC.
- Datos fiscales.
- Información de operaciones.
- Reportes de apoyo.

SUPERINTENDENCIA DE COMPAÑÍAS:
- Reportes financieros.
- Información de cartera.
- Información administrativa.
- Exportación contable.

Los formatos deben ser configurables según las obligaciones y especificaciones vigentes.

No simular conexiones oficiales ni declarar que un reporte fue presentado si no existe confirmación real de la institución.

Las integraciones automáticas se desarrollarán únicamente cuando existan interfaces oficiales y autorizaciones necesarias.

### MÓDULO 13: APP PARA CLIENTES

Implementar una aplicación web responsive instalable como PWA.

Los clientes podrán:

- Registrarse.
- Iniciar sesión.
- Actualizar sus datos.
- Subir cédula o RUC.
- Adjuntar documentos.
- Subir cheques.
- Subir facturas.
- Subir letras.
- Subir pagarés.
- Enviar carteras de crédito.
- Registrar montos y vencimientos.
- Solicitar compra de cartera.
- Consultar el estado de solicitudes.
- Recibir observaciones.
- Recibir notificaciones.
- Consultar propuestas y liquidaciones autorizadas.

Flujo:

CLIENTE → REGISTRO → CARGA DE DOCUMENTOS → SOLICITUD → REVISIÓN → CALIFICACIÓN → APROBACIÓN O RECHAZO.

Los documentos enviados desde la aplicación deben aparecer automáticamente en el panel administrativo.

La carga inicial constituye una precalificación y no representa aprobación automática de compra.

### MÓDULO 14: IDENTIDAD CORPORATIVA

Crear el logotipo de FLUJO FACTORING S.A.

Desarrollar:
- Identidad visual.
- Colores corporativos.
- Tipografía.
- Logotipo principal.
- Versión horizontal.
- Versión para aplicaciones.
- Aplicación en el sistema.
- Aplicación en el portal de clientes.

### MÓDULO 15: ADMINISTRACIÓN

- Usuarios.
- Roles.
- Permisos.
- Sucursales.
- Parámetros.
- Configuración financiera.
- Plantillas.
- Notificaciones.
- Auditoría.

## 5. SEGURIDAD

Implementar:

- Autenticación segura.
- Contraseñas con hash robusto.
- Autorización por roles.
- Control de acceso por usuario, cliente y expediente dentro de una única empresa.
- Validación de archivos.
- Almacenamiento privado.
- URLs firmadas.
- Protección contra accesos no autorizados.
- Registro de auditoría.
- Control de sesiones.
- Respaldos automáticos.
- Protección de datos personales.

No permitir que un cliente consulte documentos de otro cliente.

No permitir que una empresa consulte información de otra organización.

## 6. DISEÑO DE INTERFAZ

Diseño profesional de plataforma financiera.

Características:
- Sidebar lateral.
- Dashboard ejecutivo.
- Tablas con filtros.
- Búsqueda avanzada.
- Formularios organizados.
- Ventanas de confirmación.
- Indicadores visuales.
- Diseño responsive.
- Interfaz en español.
- Moneda USD.
- Fechas en formato DD/MM/YYYY.

Usar una identidad visual moderna, sobria y empresarial.

## 7. ESTRUCTURA DE BASE DE DATOS

Diseñar entidades para:

- Organization (registro único de FLUJO FACTORING S.A.).
- Users.
- Roles.
- Permissions.
- Clients / Parties.
- Documents.
- DocumentTypes.
- DocumentFiles.
- DocumentEndorsements.
- PurchaseOperations.
- PurchaseOperationItems.
- FinancialParameters.
- FinancialParameterVersions.
- PurchaseQuotes.
- PurchaseApprovals.
- Contracts.
- ContractTemplates.
- Disbursements.
- BankAccounts.
- Collections.
- Payments.
- CollectionActions.
- AccountingEntries.
- AccountingEntryLines.
- ComplianceCases.
- Notifications.
- AuditLogs.

Utilizar relaciones correctamente definidas, índices, restricciones y migraciones Prisma.

## 8. METODOLOGÍA DE DESARROLLO

Trabajar por fases.

FASE 1: Arquitectura, base de datos, autenticación y seguridad.

FASE 2: Clientes y expedientes.

FASE 3: Documentos de valor.

FASE 4: Configuración financiera y cotizador.

FASE 5: Compra de cartera y aprobaciones.

FASE 6: Contratos y términos y condiciones.

FASE 7: Tesorería y desembolsos.

FASE 8: Cobranzas.

FASE 9: Contabilidad básica.

FASE 10: Reportes UAFE, SRI y Superintendencia.

FASE 11: Aplicación para clientes.

FASE 12: Logotipo e identidad corporativa.

FASE 13: Dashboard, reportes y auditoría.

FASE 14: Pruebas integrales y despliegue.

## 9. CONTROL DE CALIDAD

Cada fase deberá incluir:

- Código implementado.
- Migración correspondiente.
- Pruebas unitarias.
- Pruebas de integración.
- Pruebas de seguridad.
- Pruebas funcionales.
- Evidencia de resultados.
- Informe de errores.
- Documentación.
- Commit de Git.

No avanzar a la siguiente fase si existen errores críticos.

No desplegar en producción sin autorización expresa.

No modificar datos reales sin respaldo.

## 10. REGLA PRINCIPAL

El objetivo es entregar un sistema real y funcional, no un prototipo visual.

Todas las operaciones financieras deberán tener trazabilidad.

Todos los cálculos deberán ser verificables.

Todas las autorizaciones deberán quedar registradas.

Todos los documentos deberán estar protegidos.

El sistema debe respetar las políticas comerciales, formatos de negociación, descuentos y costos internos proporcionados por FLUJO FACTORING S.A.

Comenzar siempre inspeccionando el repositorio y entregar un informe de diagnóstico antes de implementar cambios.



## 11. ALCANCE OPERATIVO VIGENTE — PRIMERA ENTREGA

La primera entrega funcional comprende clientes (personas naturales y jurídicas), solicitudes, expedientes digitales, archivos privados, revisión documental, observaciones/subsanación, doble aprobación independiente, auditoría y seguimiento interno/portal de cliente.

Quedan fuera de esta primera entrega: cotizador, tasas y fórmulas financieras, compra definitiva de cartera, contratos, desembolsos, tesorería, cobranzas, pagos y contabilidad. No se inventarán condiciones financieras ni requisitos documentales que FLUJO FACTORING no haya definido.

La doble aprobación debe registrar dos decisiones independientes de usuarios distintos. No se permite autoaprobación. Los perfiles/cargos exactos y la política documental se configurarán conforme a las instrucciones institucionales, sin presumir valores predeterminados.
