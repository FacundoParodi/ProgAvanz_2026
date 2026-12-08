# 01 — Conocimientos Previos Nuevos para Arrancar el TP6

Este documento explica, desde cero y en lenguaje claro, todos los **conceptos nuevos** que necesitás entender antes de abordar el **Trabajo Práctico 6 (Node.js REST API CRUD + PostgreSQL en Docker)**.

---

## 1. Qué problema resuelve este TP

En el repositorio base (`api-rest-full-crud-nodejs`), la API guardaba los usuarios en una variable de JavaScript en memoria RAM:

```js
let users = [];
let nextId = 1;
```

Eso sirve para aprender Express, pero tiene un problema crítico en el mundo real: **la memoria RAM es volátil**. Apenas se apaga o reinicia el servidor Node.js, todos los datos se pierden. Además, un array en memoria no soporta concurrencia real, múltiples instancias del servidor ni garantías de integridad.

El objetivo del TP6 es reemplazar ese almacenamiento volátil por una **base de datos relacional real (PostgreSQL)** ejecutándose dentro de un **contenedor Docker**, y conectar la API Node.js a esa base de datos.

---

## 2. API REST y protocolo HTTP

Una **API REST** es una interfaz que permite que un cliente (un navegador, Postman, PowerShell, `curl` o un frontend) se comunique con un servidor mediante el protocolo **HTTP**, intercambiando datos en formato **JSON**.

### Conceptos clave de REST
- **Recursos y URLs (endpoints):** las rutas representan *sustantivos* (recursos), no verbos.
  - Colección completa: `/users`
  - Un elemento puntual: `/users/:id` (donde `:id` es un parámetro dinámico de ruta, ej. `/users/5`).
- **Métodos (verbos) HTTP:** indican qué operación querés hacer sobre el recurso:
  - `GET`: consultar datos (no modifica nada).
  - `POST`: crear un recurso nuevo.
  - `PUT`: actualizar/reemplazar un recurso existente.
  - `DELETE`: eliminar un recurso.
- **Códigos de estado HTTP:** le dicen al cliente qué pasó:
  - `200 OK`: la operación salió bien y devuelve datos en JSON.
  - `201 Created`: se creó un recurso nuevo correctamente.
  - `204 No Content`: la operación salió bien y no hace falta devolver cuerpo (típico en `DELETE`).
  - `400 Bad Request`: el cliente mandó datos mal formados o incompletos (por ejemplo, faltó `email` o el `:id` no es un número).
  - `404 Not Found`: el recurso con ese `:id` no existe.
  - `500 Internal Server Error` / `503 Service Unavailable`: ocurrió un error interno o la base de datos no está disponible.
- **Statelessness (servidor sin estado):** la API no guarda datos del negocio en variables locales; cada petición se resuelve consultando o modificando la base de datos.

---

## 3. CRUD y su equivalencia directa HTTP ↔ SQL

**CRUD** son las cuatro operaciones básicas de persistencia: **C**reate (Crear), **R**ead (Leer), **U**pdate (Actualizar) y **D**elete (Eliminar).

| Operación | HTTP | SQL en PostgreSQL | Código HTTP |
|---|---|---|---|
| **Crear** | `POST /users` | `INSERT INTO users (name, email) VALUES ($1, $2) RETURNING ...` | `201 Created` |
| **Listar todos** | `GET /users` | `SELECT ... FROM users ORDER BY id ASC` | `200 OK` |
| **Leer uno** | `GET /users/:id` | `SELECT ... FROM users WHERE id = $1` | `200 OK` / `404` |
| **Actualizar** | `PUT /users/:id` | `UPDATE users SET name = $1, email = $2 WHERE id = $3 RETURNING ...` | `200 OK` / `404` |
| **Eliminar** | `DELETE /users/:id` | `DELETE FROM users WHERE id = $1 RETURNING ...` | `204 No Content` / `404` |

### Qué es `RETURNING` en PostgreSQL
En PostgreSQL podés agregar la cláusula `RETURNING` al final de un `INSERT`, `UPDATE` o `DELETE`. Eso hace que la base de datos te devuelva directamente la fila afectada (incluyendo el `id` autoincremental y la fecha `created_at` recién generados), evitando tener que hacer un segundo `SELECT`.

---

## 4. Base de datos relacional (PostgreSQL)

**PostgreSQL** es un sistema gestor de bases de datos relacional (RDBMS) open-source que guarda los datos en disco en **tablas** (filas y columnas tipadas) y garantiza propiedades **ACID** (*Atomicidad, Consistencia, Aislamiento y Durabilidad*).

### Conceptos SQL mínimos usados en este TP
- **`CREATE TABLE IF NOT EXISTS`**: crea la tabla solo si todavía no existe (script idempotente).
- **`SERIAL PRIMARY KEY`**: crea una columna entera autoincremental (`1, 2, 3...`) que identifica unívocamente cada fila.
- **`VARCHAR(n)`**: texto de longitud variable con tope máximo `n`.
- **`NOT NULL`**: impide guardar filas donde ese campo esté vacío/nulo.
- **`TIMESTAMPTZ DEFAULT NOW()`**: guarda fecha y hora con zona horaria, asignando automáticamente el instante actual al insertar.
- **Alias de columna (`AS "createdAt"`)**: en SQL se suele usar `snake_case` (`created_at`), pero en JavaScript/JSON se usa `camelCase` (`createdAt`). Las comillas dobles en PostgreSQL preservan las mayúsculas del alias.

---

## 5. Docker y Docker Compose

**Docker** permite empaquetar y ejecutar servicios (como PostgreSQL) dentro de **contenedores aislados**, evitando instalar y configurar motores directamente en tu sistema operativo y garantizando que funcione igual en cualquier PC.

### Los 6 conceptos de Docker que tenés que dominar
1. **Imagen vs. Contenedor:**
   - **Imagen** (ej. `postgres:16-alpine`): es una plantilla inmutable de solo lectura que contiene el sistema base y PostgreSQL.
   - **Contenedor** (ej. `tp6-postgres`): es una instancia viva corriendo a partir de esa imagen.
2. **Volúmenes (`volumes`):**
   - Todo lo que se escribe dentro del sistema de archivos interno de un contenedor se pierde si el contenedor se elimina.
   - Un **volumen nombrado** (ej. `postgres_data:/var/lib/postgresql/data`) guarda los archivos reales de PostgreSQL fuera del contenedor. Así, aunque reinicies o recrees el contenedor, tus registros siguen ahí.
   - *Ojo:* `docker compose down` conserva los volúmenes; `docker compose down -v` **borra** los volúmenes.
3. **Mapeo de puertos (`ports`):**
   - El formato `PUERTO_HOST:PUERTO_CONTENEDOR` conecta un puerto de tu Windows con un puerto interno del contenedor.
   - Ejemplo: `5433:5432` significa que tu PC escucha en `localhost:5433` y Docker redirige ese tráfico al puerto `5432` interno de PostgreSQL.
4. **Variables de entorno de inicialización:**
   - En el primer arranque (cuando el volumen está vacío), la imagen oficial de PostgreSQL lee `POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB` para crear el usuario y la base inicial.
5. **Carpeta `/docker-entrypoint-initdb.d/`:**
   - Todo archivo `.sql` montado en esa carpeta dentro del contenedor se ejecuta automáticamente **una única vez** al inicializarse un volumen nuevo. Ahí montamos `db/init.sql`.
6. **Healthcheck (`pg_isready`):**
   - Que el contenedor esté encendido no significa que PostgreSQL ya haya terminado de arrancar. Un `healthcheck` con `pg_isready` avisa cuándo la base realmente está lista para recibir consultas.
7. **WSL 2 en Windows:**
   - Los contenedores Docker corren sobre un kernel Linux. En Windows, **Docker Desktop** utiliza **WSL 2** (*Windows Subsystem for Linux* + *Virtual Machine Platform*) como capa liviana para ejecutar esos contenedores.

---

## 6. Integración de Node.js con PostgreSQL (`pg`) y Express 5

1. **Driver `pg` (`node-postgres`) y `Pool` de conexiones:**
   - Para que Node.js hable con PostgreSQL usamos el driver `pg`.
   - En vez de abrir y cerrar una conexión TCP (`Client`) en cada petición HTTP, usamos un **`Pool`** (`new Pool(...)`), que mantiene un conjunto de conexiones reutilizables y maneja la concurrencia automáticamente.
2. **Consultas parametrizadas (prevención de Inyección SQL):**
   - **Nunca** concatenes datos del usuario en un string SQL (`... WHERE id = ${req.params.id}`).
   - **Siempre** usá marcadores posicionales (`$1`, `$2`, ...) pasando los valores en un arreglo aparte:
     ```js
     await pool.query('SELECT * FROM users WHERE id = $1', [id]);
     ```
   - Así PostgreSQL separa la instrucción SQL de los datos, neutralizando ataques de Inyección SQL.
3. **Asincronía (`async/await`) y manejo de errores en Express 5:**
   - Consultar la base de datos es una operación de red asíncrona que devuelve una `Promise`, por lo que las funciones y rutas deben ser `async` y usar `await`.
   - Este proyecto usa **Express 5**, que captura automáticamente cualquier error lanzado dentro de una ruta `async` y lo envía al middleware centralizado de errores `(error, req, res, next) => ...`.
4. **Variables de entorno (`.env` y `dotenv`):**
   - Las contraseñas, puertos y nombres de base nunca se escriben fijos en el código que se sube a GitHub.
   - Se guardan en `.env` (ignorado en `.gitignore`), se documentan en `.env.example` (versionado sin secretos reales) y se cargan con `dotenv`.
