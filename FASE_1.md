# Informe de la Fase 1 — INFINITY FACTORING

**Fecha:** 30 de noviembre de 2026  
**Alcance:** arquitectura, base de datos exclusiva, autenticación, multiempresa, roles, auditoría e interfaz inicial.  
**Estado:** terminada en local. No desplegada. La Fase 2 no está iniciada.

## 1. Resultado

El repositorio quedó con una aplicación Next.js que autentica usuarios, aísla la información por organización y ofrece las pantallas de administración en español. Las tablas de parámetros financieros existen y están vacías. No hay tasas, porcentajes ni fórmulas.

Los servicios PostgreSQL 16, 17 y 18 instalados en Windows no fueron usados. La base `infinity_factoring` vive en el contenedor `infinity-factoring-postgres`, publicado solo en `127.0.0.1:54329`.

## 2. Versiones

| Componente | Versión |
|---|---|
| Node.js | 24.16.0, con `engines` `>=20.19.0` |
| npm | 11.13.0 |
| Next.js | 16.4.6 |
| React | 19.3.0 |
| TypeScript | 5 |
| Tailwind CSS | 4.3.3 |
| ESLint | 9 |
| Prisma | 7.10.1 |
| PostgreSQL | 16.15, imagen `postgres:16-alpine` |
| Docker | 29.5.3 |
| `@node-rs/argon2` | 2.2.2, Argon2id |
| Zod | 3.25.76 |
| Vitest | 5.1.2 |

Prisma 8.0.0-rc no se adoptó porque todavía es una versión candidata.

## 3. Estructura

```
src/app
  ingreso, recuperar-contrasena, restablecer-contrasena
  (private)/inicio, usuarios, roles, organizaciones, sucursales, perfil
  api/auth, users, roles, organizations, branches, profile
src/modules
  identity    autenticación, usuarios, roles y catálogo de permisos
  organization  empresas, sucursales y datos del inicio
  audit       escritura de auditoría
src/server
  auth        Argon2id, cookie y sesión de la petición
  db          cliente de aplicación, cliente de migración y contexto RLS
  http        validación, errores y manejadores
prisma
  schema.prisma, seed.ts y tres migraciones
docker
  contenedor exclusivo y script de inicio del rol de aplicación
tests
  pruebas de integración de la fase
docs/fase-1
  capturas de la verificación en navegador
```

`PROJECT_SPEC.md` conserva la especificación maestra. `DIAGNOSTICO_INICIAL.md` se mantuvo.

## 4. Modelos Prisma

Definidos en `prisma/schema.prisma`.

| Modelo | Función en esta fase |
|---|---|
| `Organization` | Empresa del servicio. La de arranque es FLUJO FACTORING S.A. |
| `Branch` | Sucursal de una organización. La inicial es Matriz |
| `User` | Usuario de plataforma, de empresa o del portal. El correo es único |
| `Role` | Rol de plataforma o de una organización |
| `Permission` | Permiso granular, ligado a un ámbito |
| `UserRole` | Asignación de rol a usuario |
| `RolePermission` | Permisos configurables de cada rol |
| `Session` | Sesión identificada por el hash del token |
| `PasswordResetToken` | Recuperación de un solo uso. El token se guarda como hash |
| `AuditLog` | Registro append-only de la operación |
| `FinancialParameter` | Identidad del parámetro. Sin columnas de tasa |
| `FinancialParameterVersion` | Versión, motivo, usuario y vigencia. Sin fórmula ni porcentaje |

La semilla y la verificación en navegador dejaron `FinancialParameter` y `FinancialParameterVersion` en cero filas.

## 5. Migraciones

Aplicadas en `infinity_factoring` y en `infinity_factoring_test`:

1. `20261130222523_init_identity`
2. `20261130223000_row_level_security`
3. `20261130224000_session_scope`

La tercera limita la lectura y la revocación de sesiones al alcance que corresponde al permiso: propio, de la organización o de plataforma.

## 6. Pruebas automatizadas

`npx vitest run` el 30 de noviembre de 2026: 1 archivo, 8 pruebas, todas aprobadas. La base usada fue `infinity_factoring_test` en `127.0.0.1:54329`, con el rol `infinity_app`.

| Prueba | Resultado |
|---|---|
| Ingreso correcto y contraseña incorrecta | Aprobada. El mensaje es genérico y la cookie es HttpOnly |
| Sesión expirada | Aprobada |
| Usuario sin permisos y endpoint sin sesión | Aprobada. 403 y 401 |
| Organización A consultando datos de B | Aprobada |
| Cliente consultando a otro cliente | Aprobada. Solo ve su propio registro |
| Auditoría y prohibición de modificarla | Aprobada para el rol de aplicación y para el rol de migración |
| Migraciones, conexión y parámetros vacíos | Aprobada. El conteo financiero es 0 |
| Recuperación de contraseña | Aprobada. El token no sale en la respuesta y la sesión anterior queda inválida |

El hash generado en la prueba comienza con `$argon2id$`.

`npx tsc --noEmit` y `npx eslint . --max-warnings 0` terminaron sin errores después de los ajustes de esta fase.

## 7. Verificación en navegador

Se recorrió la aplicación en `http://localhost:3000`.

- Contraseña incorrecta: la pantalla muestra «Correo o contraseña incorrectos.»
- Ingreso de plataforma: inicio, usuarios, roles, organizaciones, sucursales y perfil.
- Alta real de la sucursal `VERIF` / «Sucursal de verificación» para FLUJO FACTORING S.A. La fila apareció en la tabla y la auditoría registró `branch.created`.
- Cierre de sesión: `POST /api/auth/logout` respondió 200.
- Ingreso del portal: el cliente solo ve Inicio y Perfil. Al abrir `/usuarios` ve «Sin permiso».
- El inicio no muestra cartera, capital ni tasas. Informa que esta fase no precarga porcentajes.

La sucursal `VERIF` es un registro de esta verificación, no un dato operativo. La dirección IP de esas auditorías quedó vacía porque `TRUST_PROXY=false` y la petición local no aporta una IP de confianza. El campo existe y se llena cuando la IP está disponible.

Capturas en `docs/fase-1`:

1. `01-ingreso-clave-incorrecta.png`
2. `02-inicio.png`
3. `03-usuarios.png`
4. `04-roles.png`
5. `05-organizaciones.png`
6. `06-sucursales.png`
7. `07-sucursal-creada.png`
8. `08-perfil.png`
9. `09-ingreso.png`
10. `10-portal-cliente.png`
11. `11-sin-permiso.png`

## 8. Resultados de seguridad

- Contraseñas con Argon2id, memoria 19456 KiB, 2 iteraciones y paralelismo 1.
- Cookie `if_session`: HttpOnly, SameSite Lax, Secure solo en producción, vida máxima de 8 horas e inactividad de 30 minutos.
- El token de sesión y el de recuperación se guardan como SHA-256. La respuesta de recuperación no devuelve el secreto.
- Cinco fallos de ingreso bloquean la cuenta 15 minutos. El mensaje no revela si el correo existe.
- El rol `infinity_app` tiene `rolsuper = false` y `rolbypassrls = false`.
- RLS está habilitado y forzado en las tablas de negocio. Cada transacción fija `app.realm`, `app.organization_id`, `app.user_id`, `app.session_scope` y `app.auth_purpose` con `set_config(..., true)`.
- Un usuario de plataforma no ve sesiones ajenas salvo que su permiso de revocación lo autorice. Un cliente solo ve su usuario.
- `AuditLog` no tiene permiso de UPDATE ni DELETE para la aplicación. Un disparador rechaza la modificación incluso para el superusuario del contenedor. TRUNCATE sigue disponible para el rol de migración, y las pruebas lo usan para limpiar la base de prueba.
- Los parámetros financieros no tienen política de inserción para `infinity_app`.
- Las cabeceras de respuesta incluyen `X-Frame-Options: DENY`, `nosniff`, una política de referrer estricta y permisos de cámara, micrófono y ubicación desactivados.
- No se conectó correo, pasarela, UAFE, SRI ni Superintendencia.

No apareció una decisión que obligara a detener la fase. La ausencia de tasas es intencional: inventarlas comprometería la integridad financiera.

## 9. Variables de entorno

La separación y las plantillas están en el README. `.env` es lo único que carga Next.js. `.env.migrate`, `.env.seed`, `.env.test` y `docker/local.env` quedan fuera de Git. `.env.test` apunta a `infinity_factoring_test`. Las plantillas versionadas no contienen claves locales.

## 10. Pendiente de autorización

No se construyeron clientes, documentos, cotizador, compras, contratos, tesorería, cobranzas, contabilidad ni reportes. Esas piezas corresponden a las fases 2 a 14 y esperan revisión.
