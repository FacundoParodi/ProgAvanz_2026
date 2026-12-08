# TP6 — Node.js REST API CRUD con PostgreSQL en Docker

API REST CRUD de usuarios (`users`) construida sobre el repositorio base `api-rest-full-crud-nodejs` (Express 5 + CommonJS), migrada desde almacenamiento en memoria hacia **PostgreSQL 16 corriendo en Docker** mediante `docker-compose.yml` y el driver nativo `pg` (`node-postgres`).

## Estructura del proyecto

```text
tp6/
├── db/
│   └── init.sql               # Esquema inicial de la tabla users (ejecutado al crear el volumen)
├── src/
│   ├── db.js                     # Pool de conexiones a PostgreSQL (pg) y probarConexion()
│   └── usuarios.repositorio.js   # Consultas SQL parametrizadas del CRUD de usuarios
├── server.js                  # Servidor Express 5, endpoints REST y manejo de errores
├── docker-compose.yml         # Servicio PostgreSQL 16 con volumen persistente y healthcheck
├── .env.example               # Plantilla de variables de entorno
├── .gitignore                 # Ignora .env y node_modules/
└── package.json
```

## Requisitos previos (Windows)

1. **Node.js** (v18+ recomendado) y **npm**.
2. **WSL 2** y **Docker Desktop** instalados y en ejecución:
   - Instalar WSL 2 en PowerShell (como Administrador):
     ```powershell
     wsl --install
     ```
     *(Reiniciar Windows si lo solicita).*
   - Descargar e instalar **Docker Desktop for Windows** desde https://www.docker.com/products/docker-desktop/ y abrirlo hasta que indique *Engine running*.
   - Verificar en terminal:
     ```powershell
     docker --version
     docker compose version
     ```

## Puesta en marcha

1. **Configurar variables de entorno** (si todavía no existe `.env`):
   ```powershell
   Copy-Item .env.example .env
   ```

2. **Instalar dependencias de Node.js:**
   ```powershell
   npm install
   ```

3. **Levantar PostgreSQL en Docker:**
   ```powershell
   docker compose up -d
   ```
   Verificá que el contenedor esté saludable (`healthy`):
   ```powershell
   docker compose ps
   ```

4. **Iniciar la API localmente:**
   ```powershell
   npm run dev
   # o en modo normal:
   npm start
   ```

## Endpoints disponibles

| Método | Ruta | Body JSON | Respuesta |
|---|---|---|---|
| `GET` | `/health` | — | `200 OK` `{ "estado": "ok", "baseDeDatos": "conectada" }` |
| `GET` | `/users` | — | `200 OK` lista de usuarios |
| `GET` | `/users/:id` | — | `200 OK` usuario o `404 Not Found` |
| `POST` | `/users` | `{ "name": "...", "email": "..." }` | `201 Created` usuario creado |
| `PUT` | `/users/:id` | `{ "name": "...", "email": "..." }` | `200 OK` usuario actualizado o `404 Not Found` |
| `DELETE` | `/users/:id` | — | `204 No Content` o `404 Not Found` |

## Ejemplos de prueba (PowerShell)

```powershell
# 1. Verificar conexión con PostgreSQL
Invoke-RestMethod http://localhost:3000/health

# 2. Crear un usuario
Invoke-RestMethod -Method Post http://localhost:3000/users -ContentType "application/json" -Body '{"name":"Ana","email":"ana@example.com"}'

# 3. Listar usuarios
Invoke-RestMethod http://localhost:3000/users

# 4. Consultar usuario por ID
Invoke-RestMethod http://localhost:3000/users/1

# 5. Actualizar usuario
Invoke-RestMethod -Method Put http://localhost:3000/users/1 -ContentType "application/json" -Body '{"name":"Ana María","email":"ana.maria@example.com"}'

# 6. Eliminar usuario
Invoke-RestMethod -Method Delete http://localhost:3000/users/1
```

## Prueba de persistencia real

1. Creá un usuario con `POST /users`.
2. Detené la API (`Ctrl+C`) y reiniciá el contenedor de PostgreSQL:
   ```powershell
   docker compose restart db
   ```
3. Volvé a iniciar la API (`npm start`) y consultá `GET /users`.
4. El usuario creado sigue existiendo porque los datos se guardan en el volumen Docker `postgres_data`.

> **Nota:** `docker compose down` detiene el contenedor conservando los datos. Para borrar también el volumen y reiniciar la base de cero, usá `docker compose down -v`.
