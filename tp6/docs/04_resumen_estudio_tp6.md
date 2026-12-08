# 04 — Resumen de Estudio Rápido (TP6)

Guía corta para repasar en 5 minutos **qué hace el TP6**, **cómo encajan todas sus piezas** y **cómo responder las preguntas típicas en clase**.

---

## 1. La idea central en 30 segundos

El repositorio base guardaba usuarios en un **array en memoria RAM**, así que al reiniciar Node.js se perdía todo (y le faltaba `PUT`).

En el **TP6** reemplazamos esa memoria volátil por **PostgreSQL 16 dentro de Docker** con un **volumen persistente**, conectado desde Node.js con el driver **`pg` (`Pool` + SQL parametrizado)**, dejando un **CRUD completo** sobre `/users`.

---

## 2. Diagrama del sistema

```mermaid
flowchart LR
  C["Cliente HTTP"] -->|JSON :3000| S["server.js<br/>(Express 5)"]
  S --> R["src/usuarios.repositorio.js<br/>(SQL parametrizado)"]
  R --> DB["src/db.js<br/>(pg.Pool + .env)"]
  DB -->|localhost:5433| PG["Docker: tp6-postgres<br/>(postgres:16-alpine :5432)"]
  PG <--> V[("Volumen<br/>postgres_data")]
```

**Regla clave:** Node.js no guarda estado en memoria (*stateless*). Todo persiste en el volumen `postgres_data` de Docker.

---

## 3. Qué hace cada archivo (en una línea)

- **`docker-compose.yml`**: levanta PostgreSQL 16 en Docker en `5433:5432` con volumen `postgres_data`, `init.sql` y `healthcheck`.
- **`db/init.sql`**: crea la tabla `users` (`id`, `name`, `email`, `created_at`) en el primer arranque del volumen.
- **`.env` / `.env.example`**: guardan puerto y credenciales fuera del código fuente.
- **`src/db.js`**: configura el `Pool` de `pg` y expone `consultar()` y `probarConexion()`.
- **`src/usuarios.repositorio.js`**: ejecuta las 5 queries SQL (`obtenerTodos`, `obtenerPorId`, `crear`, `actualizar`, `eliminar`) usando `$1, $2` y `RETURNING`.
- **`server.js`**: expone las rutas HTTP (`/health`, `/users`, `/users/:id`), valida entradas, maneja errores de Express 5 y cierra el `Pool` ordenadamente al apagar.

---

## 4. Tabla de endpoints

| Método | Ruta | Acción | Códigos |
|---|---|---|---|
| `GET` | `/health` | Verifica conexión con PostgreSQL | `200`, `503` |
| `GET` | `/users` | Lista todos los usuarios | `200` |
| `GET` | `/users/:id` | Obtiene un usuario por id | `200`, `400`, `404` |
| `POST` | `/users` | Crea usuario (`{ name, email }`) | `201`, `400` |
| `PUT` | `/users/:id` | Actualiza usuario (`{ name, email }`) | `200`, `400`, `404` |
| `DELETE` | `/users/:id` | Elimina usuario por id | `204`, `400`, `404` |

---

## 5. Preguntas típicas de defensa oral (respuestas cortas)

1. **¿Por qué usamos un volumen en Docker (`postgres_data`)?**
   Porque el disco interno del contenedor es efímero. Con el volumen montado en `/var/lib/postgresql/data`, los datos sobreviven aunque reinicies o recrees el contenedor. *(Solo `docker compose down -v` los borra).*
2. **¿Por qué solo PostgreSQL corre en Docker y no la API Node.js?**
   La consigna exige la base de datos en Docker. Correr Node.js local simplifica desarrollo y depuración sin incumplir ningún requisito.
3. **¿Por qué `pg` directo y no un ORM (Prisma/Sequelize)?**
   Para una sola tabla (`users`), `pg` evita complejidad y dependencias extra y permite controlar el SQL real.
4. **¿Por qué `Pool` en vez de un `Client` por request?**
   Abrir y cerrar una conexión TCP por petición es lento y satura la base. `Pool` reutiliza conexiones y maneja concurrencia automáticamente.
5. **¿Cómo prevenís Inyección SQL?**
   Con **consultas parametrizadas** (`$1`, `$2`, ...), pasando los valores en un array aparte en vez de concatenarlos al string SQL.
6. **¿Para qué sirve `RETURNING` en PostgreSQL?**
   Devuelve directamente la fila creada, actualizada o borrada en la misma query (con `id` y `created_at` generados), evitando hacer un segundo `SELECT`.
7. **¿Por qué mapeamos el puerto `5433:5432`?**
   Porque en Windows ya había un PostgreSQL nativo escuchando en `5432`. Usar `5433` en el host evita el conflicto sin tocar el puerto interno del contenedor.
8. **¿Qué hace `created_at AS "createdAt"` en las queries?**
   Traduce el nombre de columna SQL (`snake_case`) al formato JSON del repositorio base (`camelCase`) para mantener compatibilidad total.
9. **¿Qué ventaja tiene Express 5 acá?**
   Captura automáticamente errores de rutas `async` y los envía al middleware centralizado de errores (`400`, `503`, `500`), evitando que el servidor se caiga ante un fallo de la base.
