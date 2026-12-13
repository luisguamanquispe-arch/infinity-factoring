# INFINITY FACTORING

Sistema interno de uso exclusivo de FLUJO FACTORING S.A. No es SaaS ni multiempresa. La arquitectura conserva Organization como registro único de la empresa y Branch para sus sucursales. Los clientes externos (personas naturales y jurídicas) son terceros con solicitudes y expedientes propios; no son tenants.

El alcance funcional de la primera entrega está definido en `ALCANCE_OPERATIVO_FLUJO.md`: clientes, solicitudes, expedientes, archivos privados, revisión documental, observaciones, doble aprobación independiente, auditoría y seguimiento. No incluye cotizador, contratos, desembolsos ni contabilidad.

La especificación completa está en `PROJECT_SPEC.md`. El diagnóstico previo a esta fase está en `DIAGNOSTICO_INICIAL.md`. El informe de esta entrega está en `FASE_1.md`.

## Versiones instaladas

| Componente | Versión |
|---|---|
| Node.js del entorno | 24.16.0 |
| Node.js exigido por el proyecto | `>=20.19.0` |
| npm | 11.13.0 |
| Next.js | 16.4.6 |
| React | 19.3.0 |
| TypeScript | 5 |
| Tailwind CSS | 4.3.3 |
| ESLint | 9, con `eslint-config-next` 16.4.6 |
| Prisma y `@prisma/client` | 7.10.1 |
| PostgreSQL del contenedor | 16.15 (imagen `postgres:16-alpine`) |
| Docker | 29.5.3 |
| Argon2 | `@node-rs/argon2` 2.2.2, algoritmo Argon2id |
| Zod | 3.25.76 |
| Vitest | 5.1.2 |

Prisma 8 sigue en versión candidata y no se usa.

## Requisitos

- Node.js 20.19 o superior.
- Docker, con el daemon en ejecución.
- No hace falta instalar PostgreSQL en el equipo. Los servicios PostgreSQL 16, 17 y 18 de Windows no forman parte de este proyecto y no deben usarse.

## Instalación local

```powershell
copy .env.example .env
copy .env.migrate.example .env.migrate
copy .env.seed.example .env.seed
copy docker\local.env.example docker\local.env
npm install
npm run db:setup
npm run dev
```

Antes de `db:setup`, reemplazar cada `REEMPLAZAR` por una clave local que no se versiona. `.env.migrate`, `.env.seed` y `docker\local.env` no los carga Next.js.

La aplicación queda en `http://localhost:3000`.

`db:setup` levanta el contenedor, espera a que esté sano, aplica las migraciones y carga la semilla de desarrollo. La semilla crea el registro único de FLUJO FACTORING S.A., la sucursal Matriz y usuarios locales de desarrollo. No carga tasas, porcentajes ni clientes reales.

## Comandos

| Comando | Uso |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run lint` | ESLint |
| `npm run typecheck` | Comprobación de TypeScript |
| `npm test` | Pruebas de integración contra `infinity_factoring_test` |
| `npm run db:up` | Solo el contenedor |
| `npm run db:migrate` | Aplica migraciones con el rol de migración |
| `npm run db:seed` | Repite la semilla de desarrollo |

## Base de datos

El archivo `docker-compose.yml` crea un proyecto Docker propio, `infinity-factoring`. El contenedor se llama `infinity-factoring-postgres` y publica PostgreSQL únicamente en `127.0.0.1:54329`.

Hay dos bases:

- `infinity_factoring`, para desarrollo.
- `infinity_factoring_test`, para Vitest.

Hay dos roles:

- `infinity_migrator` ejecuta migraciones y la semilla. Es superusuario del contenedor.
- `infinity_app` es el rol de la aplicación. No es superusuario y no puede saltarse las políticas de fila.

La aplicación rechaza arrancar una consulta de negocio si la conexión no es `infinity_app`.

## Variables de entorno

Next.js carga `.env`. No carga los otros tres archivos de trabajo.

| Archivo | Quién lo carga | Variables |
|---|---|---|
| `.env` | Next.js | `DATABASE_URL` de `infinity_app`, `APP_ORIGIN`, plazos de sesión y de recuperación, `PASSWORD_RESET_DELIVERY`, `TRUST_PROXY` |
| `.env.migrate` | `db:migrate` y la semilla | `DATABASE_URL_MIGRATE` |
| `.env.seed` | La semilla | `SEED_*` |
| `.env.test` | Vitest | Conexiones de la base `infinity_factoring_test`. No apunta a la base de desarrollo |
| `docker/local.env` | Solo el contenedor, al crearlo | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `APP_DB_PASSWORD` |

Las plantillas versionadas usan el marcador `REEMPLAZAR`. No contienen las claves locales. `.env`, `.env.migrate`, `.env.seed`, `.env.test` y `docker/local.env` quedan fuera de Git.

`TRUST_PROXY` permanece en `false` en local. Con ese valor no se usa `X-Forwarded-For`. Si Next encuentra `DATABASE_URL_MIGRATE`, `INFINITY_ALLOW_ADMIN_DB=1` o una contraseña de semilla, el arranque se detiene.

| Variable | Función |
|---|---|
| `DATABASE_URL` | Conexión de la aplicación, con `infinity_app` |
| `APP_ORIGIN` | Origen permitido para las operaciones que modifican datos |
| `SESSION_ABSOLUTE_SECONDS` | Vida máxima de la sesión. El defecto del código es 28800 |
| `SESSION_IDLE_SECONDS` | Inactividad máxima. El defecto del código es 1800 |
| `PASSWORD_RESET_SECONDS` | Vigencia del enlace de recuperación. El defecto del código es 1200 |
| `PASSWORD_RESET_DELIVERY` | `log` escribe el enlace en la consola del servidor solo fuera de producción. En producción el proceso se niega a arrancar con ese valor |
| `TRUST_PROXY` | `false` en local |

## Usuarios de desarrollo

Estos usuarios no representan personas reales. Sus contraseñas viven en `.env.seed`, fuera de Git.

| Correo | Ámbito |
|---|---|
| `plataforma@infinity.local` | Cuenta técnica heredada; no habilita operación SaaS ni alta de otras empresas |
| `admin@flujo.local` | Empresa |
| `operador@flujo.local` | Empresa |
| `cliente@flujo.local` | Portal de clientes |

## Recuperación de contraseña

En desarrollo, con `PASSWORD_RESET_DELIVERY=log`, el enlace de un solo uso aparece en la consola del servidor. La respuesta HTTP no incluye el token. No hay envío de correo real.

## Lo que esta fase no hace

No despliega en producción, no conecta servicios externos y no carga información real de clientes. Los módulos financieros comienzan en fases posteriores, cuando FLUJO FACTORING S.A. entregue sus condiciones comerciales.
