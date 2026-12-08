const { consultar } = require('./db');

// Mapeamos created_at a "createdAt" para conservar exactamente el formato JSON del repositorio base
const COLUMNAS_USUARIO = 'id, name, email, created_at AS "createdAt"';

// Obtiene todos los usuarios ordenados por id ascendente
async function obtenerTodos() {
  const resultado = await consultar(
    `SELECT ${COLUMNAS_USUARIO} FROM users ORDER BY id ASC`
  );
  return resultado.rows;
}

// Busca un usuario por su identificador único
async function obtenerPorId(id) {
  const resultado = await consultar(
    `SELECT ${COLUMNAS_USUARIO} FROM users WHERE id = $1`,
    [id]
  );
  return resultado.rows[0] || null;
}

// Inserta un nuevo usuario y devuelve el registro creado (incluyendo id y createdAt)
async function crear({ name, email }) {
  const resultado = await consultar(
    `INSERT INTO users (name, email) VALUES ($1, $2) RETURNING ${COLUMNAS_USUARIO}`,
    [name, email]
  );
  return resultado.rows[0];
}

// Actualiza nombre y email de un usuario existente; devuelve null si no existe
async function actualizar(id, { name, email }) {
  const resultado = await consultar(
    `UPDATE users SET name = $1, email = $2 WHERE id = $3 RETURNING ${COLUMNAS_USUARIO}`,
    [name, email, id]
  );
  return resultado.rows[0] || null;
}

// Elimina un usuario por id; devuelve el registro borrado o null si no existía
async function eliminar(id) {
  const resultado = await consultar(
    `DELETE FROM users WHERE id = $1 RETURNING ${COLUMNAS_USUARIO}`,
    [id]
  );
  return resultado.rows[0] || null;
}

module.exports = {
  obtenerTodos,
  obtenerPorId,
  crear,
  actualizar,
  eliminar,
};
