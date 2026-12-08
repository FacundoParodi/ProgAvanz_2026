const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const { Pool } = require('pg');

// Pool de conexiones reutilizables hacia la instancia de PostgreSQL en Docker
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5433,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'users_db',
});

pool.on('error', (error) => {
  console.error('Error inesperado en el pool de PostgreSQL:', error.message);
});

// Ejecuta una consulta SQL parametrizada ($1, $2, ...) para evitar inyección SQL
async function consultar(textoSql, parametros) {
  return pool.query(textoSql, parametros);
}

// Verifica que la base de datos responda correctamente
async function probarConexion() {
  await pool.query('SELECT 1');
}

module.exports = {
  pool,
  consultar,
  probarConexion,
};
