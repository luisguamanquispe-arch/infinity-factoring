# Imagen candidata para la etapa 0.
# No sustituye a postgres:16-alpine ni al contenedor infinity-factoring-postgres.
# La base queda fijada por digest. El tag postgres:16 no decide el contenido.
# El fuente de pg_argon2id entra como archivo del contexto, no por git dentro
# de la imagen: este entorno no valida el certificado de GitHub desde el contenedor.

FROM postgres:16@sha256:a902560563d3a5661228585f53474c5065e7f273b21ffd77e555a8b5682c5690 AS build

ARG ARGON2_COMMIT=df949026ea01e9978092b24582ba6f7cb3897a6d
ARG ARGON2_ARCHIVE_SHA256=301cfb576f1f7e3f74dcb8897edf949ef1ebbf6e3e6a4d88e3241d3331f58943
ARG LIBARGON2_VERSION=0~20190702+dfsg-4+b2
ARG PG_SERVER_DEV_VERSION=16.15-1.pgdg13+2
ARG BUILD_ESSENTIAL_VERSION=12.12
ARG GCC_VERSION=4:14.2.0-1
ARG MAKE_VERSION=4.4.1-2

USER root

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        build-essential=${BUILD_ESSENTIAL_VERSION} \
        gcc=${GCC_VERSION} \
        make=${MAKE_VERSION} \
        postgresql-server-dev-16=${PG_SERVER_DEV_VERSION} \
        libargon2-dev=${LIBARGON2_VERSION} \
        libargon2-1=${LIBARGON2_VERSION} \
    && rm -rf /var/lib/apt/lists/*

COPY pg_argon2id-df949026.tar /tmp/pg_argon2id.tar

RUN printf '%s  %s\n' "${ARGON2_ARCHIVE_SHA256}" /tmp/pg_argon2id.tar | sha256sum -c - \
    && tar -xf /tmp/pg_argon2id.tar -C /tmp \
    && grep -F 'PG_CPPFLAGS = -Wall -Wextra -Werror' /tmp/pg_argon2id/Makefile \
    && make -C /tmp/pg_argon2id >/tmp/pg-argon2id-build.log 2>&1 \
    && grep -F -- '-Werror' /tmp/pg-argon2id-build.log \
    && make -C /tmp/pg_argon2id install \
    && mkdir -p /usr/share/doc/pg_argon2id \
    && cp /tmp/pg_argon2id/LICENSE /usr/share/doc/pg_argon2id/LICENSE \
    && cp /tmp/pg-argon2id-build.log /usr/share/doc/pg_argon2id/build.log \
    && printf '%s\n' "${ARGON2_COMMIT}" > /usr/share/doc/pg_argon2id/COMMIT \
    && rm -rf /tmp/pg_argon2id /tmp/pg_argon2id.tar

FROM postgres:16@sha256:a902560563d3a5661228585f53474c5065e7f273b21ffd77e555a8b5682c5690

ARG LIBARGON2_VERSION=0~20190702+dfsg-4+b2
ARG ARGON2_COMMIT=df949026ea01e9978092b24582ba6f7cb3897a6d

LABEL org.infinityfactoring.purpose="argon2-validation-stage0" \
      org.infinityfactoring.pg_argon2id.commit="${ARGON2_COMMIT}" \
      org.infinityfactoring.base-digest="sha256:a902560563d3a5661228585f53474c5065e7f273b21ffd77e555a8b5682c5690"

USER root

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        libargon2-1=${LIBARGON2_VERSION} \
    && rm -rf /var/lib/apt/lists/*

COPY --from=build /usr/lib/postgresql/16/lib/pg_argon2id.so /usr/lib/postgresql/16/lib/pg_argon2id.so
COPY --from=build /usr/share/postgresql/16/extension/pg_argon2id.control /usr/share/postgresql/16/extension/pg_argon2id.control
COPY --from=build /usr/share/postgresql/16/extension/pg_argon2id--1.0.sql /usr/share/postgresql/16/extension/pg_argon2id--1.0.sql
COPY --from=build /usr/share/postgresql/16/extension/pg_argon2id--uninstall--1.0.sql /usr/share/postgresql/16/extension/pg_argon2id--uninstall--1.0.sql
COPY --from=build /usr/share/doc/pg_argon2id/LICENSE /usr/share/doc/pg_argon2id/LICENSE
COPY --from=build /usr/share/doc/pg_argon2id/COMMIT /usr/share/doc/pg_argon2id/COMMIT
COPY --from=build /usr/share/doc/pg_argon2id/build.log /usr/share/doc/pg_argon2id/build.log

USER postgres
