# 02 — Cómo se Encaró el Proyecto y Por Qué se Tomó Cada Decisión

Este documento explica la metodología con la que se abordó el **TP6**, qué encontramos al inspeccionar el repositorio base, qué decisiones de arquitectura y diseño se tomaron (y qué alternativas se descartaron) y cómo se resolvieron los inconvenientes reales que aparecieron durante el desarrollo.

---

## 1. Cómo se encaró el proyecto paso a paso

En lugar de escribir código a ciegas, el trabajo se dividió en 4 etapas claras:

1. **Inspección del repositorio base (`api-rest-full-crud-nodejs`):**
   - Se clonó intacto en `tp6/` y se analizaron `package.json` y `server.js`.
   - Se verificó que el proyecto usa **CommonJS**, **Express 5 (`^5.1.0`)**, un único archivo `server.js` de 79 líneas y almacenamiento en memoria (`let users = []`).
   - Se detectaron dos puntos importantes del código original:
     - Solo implementaba `GET /users`, `GET /users/:id`, `POST /users` y `DELETE /users/:id` (**faltaba la operación Update**).
     - En `POST /users` había un comentario explícito: `// super basico sin validar email unico ni formato`.
2. **Definición previa de ambigüedades (entrevista `/grill-me`):**
   - Antes de programar, se discutieron y cerraron una por una todas las decisiones técnicas abiertas: motor de base de datos, alcance de Docker, librería de acceso a datos, inclusión de `PUT`, reglas sobre `email` y estructura de carpetas.
3. **Implementación incremental y en español:**
   - Primero se creó la infraestructura Docker (`docker-compose.yml`, `db/init.sql`, `.env`, `.env.example`, `.gitignore`).
   - Luego se implementó la capa de conexión (`src/db.js`), el repositorio SQL (`src/usuarios.repositorio.js`) y se migró `server.js` al CRUD completo con validaciones, manejo centralizado de errores y cierre ordenado.
   - Todo el código interno, comentarios, nombres de funciones/variables y mensajes se escribieron en **español**, conservando únicamente las rutas `/users` y las claves JSON (`id`, `name`, `email`, `createdAt`) del contrato base.
4. **Puesta en marcha en Windows y pruebas reales:**
   - Se instaló WSL 2 / Virtual Machine Platform y Docker Desktop en Windows.
   - Se levantó el contenedor `tp6-postgres` y se ejecutaron pruebas integrales de todos los endpoints (`200`, `201`, `204`, `400`, `404`) más la **prueba obligatoria de persistencia** apagando Node.js y reiniciando el contenedor Docker.

---

## 2. Justificación de cada decisión técnica tomada

### Decisión 1: PostgreSQL 16 (`postgres:16-alpine`) con `docker-compose.yml`
- **Alternativas consideradas:** MySQL, MongoDB, o levantar PostgreSQL con un comando `docker run` suelto.
- **Por qué se eligió:**
  - PostgreSQL es un motor relacional robusto, estándar en la industria y la cátedra, con soporte nativo para `RETURNING`.
  - Fijar la versión `16-alpine` (en vez de `latest`) evita roturas inesperadas y mantiene la imagen liviana.
  - `docker-compose.yml` documenta y versiona puerto, credenciales, volumen persistente, `init.sql` y `healthcheck` en un archivo reproducible con un solo comando (`docker compose up -d`).

### Decisión 2: Solo PostgreSQL en Docker + API Node.js corriendo localmente
- **Alternativas consideradas:** contenerizar también la API Node.js en otro contenedor con un `Dockerfile`.
- **Por qué se eligió:**
  - La consigna pide literalmente: *"integre una base de datos para persistir la información. La misma debe estar en una instancia de Docker"*.
  - Mantener Node.js local agiliza el desarrollo y la depuración (`nodemon`, logs directos, cero rebuilds de imágenes) y evita errores de red innecesarios (`localhost` vs. nombre de servicio interno).

### Decisión 3: Driver nativo `pg` (`node-postgres`) con `Pool` y SQL parametrizado
- **Alternativas consideradas:** ORMs como Prisma o Sequelize.
- **Por qué se eligió:**
  - Para un modelo de una sola tabla (`users`), un ORM agrega complejidad innecesaria (esquemas propietarios, generación de clientes, migraciones pesadas).
  - Usar `pg` directo permite aprender y controlar exactamente las sentencias SQL, usar un `Pool` eficiente y proteger cada consulta contra Inyección SQL con parámetros posicionales (`$1`, `$2`, ...).

### Decisión 4: Agregar `PUT /users/:id` para completar el CRUD
- **Alternativas consideradas:** dejar solo los 4 endpoints originales (`GET`, `GET/:id`, `POST`, `DELETE`) o sumar también `PATCH`.
- **Por qué se eligió:**
  - El trabajo se llama *"Rest API CRUD"*, y sin actualización solo era un "CRD".
  - Agregar `PUT /users/:id` (actualizando `name` y `email`) completa el ciclo CRUD de forma limpia y consistente con `POST /users`, sin romper ningún endpoint existente.

### Decisión 5: Permitir emails repetidos y sin validación de formato
- **Alternativas consideradas:** agregar restricción `UNIQUE` en PostgreSQL + validación regex devolviendo `409 Conflict`.
- **Por qué se eligió:**
  - Fue una definición explícita para respetar exactamente el comportamiento del repositorio base (`// super basico sin validar email unico ni formato`), manteniendo total compatibilidad con pruebas rápidas o repetitivas sobre el mismo email.

### Decisión 6: Estructura liviana en capas (`src/db.js` + `src/usuarios.repositorio.js` + `server.js`)
- **Alternativas consideradas:** meter todas las queries SQL directo dentro de `server.js`, o crear una estructura pesada con 5 carpetas (`routes/`, `controllers/`, `services/`, `repositories/`, `config/`).
- **Por qué se eligió:**
  - Es el punto justo de **mínima complejidad limpia**:
    - `src/db.js` se encarga únicamente de la conexión (`Pool` + `.env`).
    - `src/usuarios.repositorio.js` encapsula todo el SQL.
    - `server.js` se enfoca en HTTP (rutas, validaciones de entrada y códigos de estado).
  - Además se agregó `.gitignore` para no versionar `.env`, `node_modules/` ni documentación privada de estudio.

### Decisión 7: Inicializar la tabla mediante `db/init.sql` montado en `/docker-entrypoint-initdb.d/`
- **Alternativas consideradas:** crear la tabla manualmente entrando con `psql`, o ejecutar `CREATE TABLE` desde Node.js cada vez que arranca la API.
- **Por qué se eligió:**
  - Separa la responsabilidad de infraestructura (Docker/PostgreSQL crea su esquema al inicializarse) de la lógica de la API.
  - Garantiza que cualquier persona que clone el proyecto y ejecute `docker compose up -d` tenga la tabla `users` creada automáticamente.

### Decisión 8 (ajuste real en Windows): Mapeo de puerto `5433:5432`
- **Problema real encontrado:** al probar `GET /health` por primera vez, Node.js recibió el error `28P01: la autentificación password falló para el usuario «postgres»` en **español**. Como la imagen Docker `postgres:16-alpine` responde en inglés, eso reveló que en Windows ya existía un **servicio PostgreSQL nativo escuchando en el puerto `5432`**.
- **Solución elegida:** cambiar el mapeo del contenedor a **`5433:5432`** (actualizando `.env`, `.env.example`, `docker-compose.yml` y el valor por defecto en `src/db.js`).
- **Por qué fue la mejor solución:** evita detener o desinstalar el PostgreSQL nativo de Windows, mantiene el puerto estándar `5432` dentro del contenedor y asegura que Node.js siempre se conecte a la instancia Docker.

---

## 3. Resumen rápido de decisiones

| Eje | Decisión final |
|---|---|
| Motor DB | PostgreSQL 16 (`postgres:16-alpine`) en Docker Compose |
| Qué corre en Docker | Solo PostgreSQL (API Node.js en local) |
| Puerto expuesto | `5433:5432` (evita colisión con PostgreSQL nativo en `5432`) |
| Librería DB | `pg` (`Pool`) + `dotenv` + SQL parametrizado |
| Endpoints | `GET /health`, `GET /users`, `GET /users/:id`, `POST /users`, `PUT /users/:id`, `DELETE /users/:id` |
| Regla de `email` | Requerido (`NOT NULL`), sin `UNIQUE` ni regex (igual que el repo base) |
| Organización | `server.js` + `src/db.js` + `src/usuarios.repositorio.js` + `db/init.sql` |
| Idioma | Código, comentarios y logs en español; rutas `/users` y JSON del contrato base intactos |
