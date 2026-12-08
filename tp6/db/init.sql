-- Tabla principal de usuarios para persistir los datos de la API REST.
-- Se ejecuta automáticamente la primera vez que se crea el volumen de PostgreSQL.
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
