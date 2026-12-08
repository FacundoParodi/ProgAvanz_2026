# 03 — Cómo Funciona Todo el Proyecto TP6 (Explicación Completa)

Este documento explica en detalle **cómo funciona cada archivo del proyecto** y **cómo interactúan todas las capas entre sí** desde que llega una petición HTTP hasta que los datos quedan persistidos en el volumen de Docker.

---

## 1. Mapa completo de archivos del proyecto

```text
tp6/
├── db/
│   └── init.sql                  # Script SQL que crea la tabla users al inicializar PostgreSQL
├── src/
│   ├── db.js                     # Pool de conexiones a PostgreSQL (pg) y probarConexion()
│   └── usuarios.repositorio.js   # Consultas SQL parametrizadas del CRUD de usuarios
├── server.js                     # Servidor Express 5, rutas HTTP, validaciones y manejo de errores
├── docker-compose.yml            # Configuración del contenedor PostgreSQL, puerto y volumen
├── .env                          # Variables de entorno locales (ignorado en Git)
├── .env.example                  # Plantilla de variables de entorno (versionado en Git)
├── .gitignore                    # Archivos excluidos del repositorio
├── package.json                  # Dependencias (express, pg, dotenv, nodemon) y scripts
└── README.md                     # Instrucciones de instalación, ejecución y prueba
```

---

## 2. Arquitectura general (flujo entre capas)

```mermaid
flowchart LR
  Cliente["Cliente HTTP<br/>(PowerShell / Postman / Navegador)"] -->|HTTP + JSON<br/>Puerto 3000| Server["server.js<br/>(Express 5)"]
  Server -->|Llama funciones async| Repo["src/usuarios.repositorio.js<br/>(SQL parametrizado)"]
  Repo -->|consultar(sql, params)| DB["src/db.js<br/>(pg.Pool + .env)"]
  DB -->|TCP localhost:5433| Docker["Contenedor tp6-postgres<br/>(postgres:16-alpine :5432)"]
  Init["db/init.sql"] -.->|Se ejecuta al crear volumen| Docker
  Docker <-->|Persistencia en disco| Vol[("Volumen Docker<br/>postgres_data")]
```

---

## 3. Explicación detallada archivo por archivo

### 3.1 `docker-compose.yml` (Contenedor PostgreSQL)
Define el servicio `db`:
- **`image: postgres:16-alpine`**: usa la imagen oficial liviana de PostgreSQL 16.
- **`container_name: tp6-postgres`**: asigna un nombre fijo para poder inspeccionarlo fácilmente con `docker exec tp6-postgres ...`.
- **`restart: unless-stopped`**: si Docker Desktop se reinicia, el contenedor vuelve a levantarse solo salvo que lo hayas detenido manualmente.
- **`environment`**: inyecta `POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB` tomados de `.env` (con valores por defecto seguros si faltara alguna variable).
- **`ports: "${DB_PORT:-5433}:5432"`**: expone el puerto interno `5432` de PostgreSQL en el puerto `5433` de tu Windows.
- **`volumes`**:
  - `postgres_data:/var/lib/postgresql/data`: guarda todos los datos en un volumen gestionado por Docker para que sobrevivan a reinicios.
  - `./db/init.sql:/docker-entrypoint-initdb.d/init.sql:ro`: monta el script SQL en modo solo lectura (`:ro`) para crear la tabla en el primer arranque.
- **`healthcheck`**: corre `pg_isready` cada 5 segundos para verificar que PostgreSQL esté listo para recibir conexiones.

### 3.2 `db/init.sql` (Esquema relacional)
```sql
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```
- `id`: entero autoincremental y clave primaria.
- `name` y `email`: obligatorios (`NOT NULL`), sin restricción `UNIQUE` en `email` para respetar el comportamiento original del repo base.
- `created_at`: timestamp con zona horaria que PostgreSQL completa automáticamente con `NOW()` al insertar cada fila.

### 3.3 `.env`, `.env.example` y `.gitignore`
- `.env` define `PORT=3000`, las credenciales de inicialización de PostgreSQL (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`) y los datos de conexión de Node.js (`DB_HOST=localhost`, `DB_PORT=5433`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`).
- `.env.example` documenta las mismas variables para que cualquier persona que clone el repositorio sepa qué configurar.
- `.gitignore` excluye `.env`, `node_modules/`, logs y archivos locales para no filtrar secretos ni subir dependencias pesadas.

### 3.4 `src/db.js` (Pool de conexiones)
1. Carga `.env` mediante `dotenv` usando `path.join(__dirname, '..', '.env')` (así encuentra siempre el archivo `.env` correcto sin importar desde qué carpeta lances `node`).
2. Crea una única instancia de `new Pool(...)` configurada con las variables de entorno.
3. Escucha `pool.on('error', ...)` para registrar errores inesperados de conexiones inactivas sin tumbar silenciosamente el proceso.
4. Exporta tres elementos:
   - `consultar(textoSql, parametros)`: delega en `pool.query(textoSql, parametros)`.
   - `probarConexion()`: ejecuta `SELECT 1` para comprobar que PostgreSQL responde.
   - `pool`: expuesto para cerrarlo limpiamente al apagar el servidor (`pool.end()`).

### 3.5 `src/usuarios.repositorio.js` (Consultas SQL del CRUD)
Define la constante:
```js
const COLUMNAS_USUARIO = 'id, name, email, created_at AS "createdAt"';
```
Gracias al alias `created_at AS "createdAt"`, cada objeto que devuelve PostgreSQL tiene exactamente la forma `{ id, name, email, createdAt }` del proyecto original.

Expone 5 funciones asíncronas, todas con parámetros posicionales (`$1`, `$2`, `$3`):
- **`obtenerTodos()`**: ejecuta `SELECT ... FROM users ORDER BY id ASC` y devuelve `resultado.rows` (array de usuarios).
- **`obtenerPorId(id)`**: ejecuta `SELECT ... FROM users WHERE id = $1` y devuelve `resultado.rows[0] || null`.
- **`crear({ name, email })`**: ejecuta `INSERT INTO users (name, email) VALUES ($1, $2) RETURNING ...` y devuelve el usuario recién creado.
- **`actualizar(id, { name, email })`**: ejecuta `UPDATE users SET name = $1, email = $2 WHERE id = $3 RETURNING ...` y devuelve el usuario actualizado o `null` si el `id` no existía.
- **`eliminar(id)`**: ejecuta `DELETE FROM users WHERE id = $1 RETURNING ...` y devuelve el usuario borrado o `null` si no existía.

### 3.6 `server.js` (Servidor HTTP Express 5)
1. **Inicialización:** carga `.env`, crea la app Express (`const app = express()`) y registra `app.use(express.json())` para parsear cuerpos JSON en `req.body`.
2. **Validación de `:id` (`parsearIdPositivo`):** convierte `req.params.id` a número y comprueba `Number.isInteger(id) && id > 0`. Si falla (por ejemplo `/users/abc` o `/users/0`), responde `400 Bad Request` antes de consultar PostgreSQL.
3. **Endpoints implementados:**
   - **`GET /health`**: llama a `probarConexion()`. Si responde bien devuelve `200 { estado: 'ok', baseDeDatos: 'conectada' }`; si falla devuelve `503`.
   - **`GET /users`**: llama a `repositorioUsuarios.obtenerTodos()` y devuelve `200` con el arreglo JSON.
   - **`GET /users/:id`**: valida `id` (`400`), consulta `obtenerPorId(id)`, devuelve `404` si es `null` o `200` con el usuario.
   - **`POST /users`**: valida que `name` y `email` estén presentes (`400`), inserta con `crear({ name, email })` y responde `201 Created`.
   - **`PUT /users/:id`**: valida `id` (`400`) y `name`/`email` (`400`), llama a `actualizar(id, { name, email })`, responde `404` si no existe o `200` con el registro actualizado.
   - **`DELETE /users/:id`**: valida `id` (`400`), llama a `eliminar(id)`, responde `404` si no existe o `204 No Content` sin cuerpo.
4. **Middleware centralizado de errores:**
   - En Express 5, cualquier error lanzado dentro de una ruta `async` llega automáticamente a `app.use((error, req, res, next) => ...)`.
   - Traduce JSON mal formado (`SyntaxError` con status `400`) y errores de tipo SQL (`22P02`) a `400 Bad Request`.
   - Traduce caídas o rechazos de conexión con PostgreSQL (`ECONNREFUSED`, `57P01`) a `503 Service Unavailable`.
   - Para cualquier otro error imprevisto registra el detalle en consola y devuelve `500 Internal Server Error`.
5. **Arranque condicional y cierre ordenado (*graceful shutdown*):**
   - Solo ejecuta `app.listen(PUERTO)` cuando `require.main === module`, lo que permite importar `app` en scripts de prueba sin abrir el puerto 3000 automáticamente.
   - Al recibir `SIGINT` (`Ctrl+C`) o `SIGTERM`, cierra primero el servidor HTTP (`servidor.close(...)`) y luego libera todas las conexiones de PostgreSQL (`await pool.end()`).

---

## 4. Ciclo de vida completo de una petición (`POST /users`)

1. El cliente envía `POST http://localhost:3000/users` con header `Content-Type: application/json` y cuerpo `{"name":"Ana","email":"ana@example.com"}`.
2. `express.json()` parsea el JSON y lo deja disponible en `req.body`.
3. La ruta `POST /users` en `server.js` comprueba que `name` y `email` existan y llama a `repositorioUsuarios.crear({ name, email })`.
4. `src/usuarios.repositorio.js` llama a `consultar(...)` pasando la sentencia `INSERT ... VALUES ($1, $2) RETURNING ...` y el array `["Ana", "ana@example.com"]`.
5. `src/db.js` usa el `Pool` de `pg` para enviar la consulta por TCP a `localhost:5433`.
6. Docker redirige `5433 → 5432` al contenedor `tp6-postgres`.
7. PostgreSQL inserta la fila en la tabla `users`, escribe en disco sobre el volumen `postgres_data`, asigna `id` y `created_at` automáticamente y retorna la fila completa.
8. `server.js` responde al cliente con estado **`201 Created`** y el objeto JSON `{ id, name, email, createdAt }`.

---

## 5. Cómo comprobar que la persistencia funciona de verdad

1. Levantá PostgreSQL (`docker compose up -d`) y la API (`npm run dev`).
2. Creá un usuario con `POST /users`.
3. Apagá la API (`Ctrl + C`) y reiniciá el contenedor (`docker compose restart db`).
4. Volvé a arrancar la API (`npm run dev`) y consultá `GET /users`.
5. El usuario sigue existiendo porque vive en el volumen Docker `postgres_data` y no en la memoria de Node.js.
