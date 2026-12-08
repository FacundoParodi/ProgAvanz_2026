const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

const express = require('express');
const { pool, probarConexion } = require('./src/db');
const repositorioUsuarios = require('./src/usuarios.repositorio');

const app = express();
const PUERTO = process.env.PORT || 3000;

// Middleware para interpretar el cuerpo JSON de las peticiones entrantes
app.use(express.json());

// Valida que el parámetro :id sea un número entero positivo
function parsearIdPositivo(idCrudo) {
  const id = Number(idCrudo);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }
  return id;
}

// GET /health - Verifica la conectividad con PostgreSQL en Docker
app.get('/health', async (req, res) => {
  try {
    await probarConexion();
    res.json({ estado: 'ok', baseDeDatos: 'conectada' });
  } catch (error) {
    res.status(503).json({
      estado: 'error',
      baseDeDatos: 'desconectada',
      error: 'No se pudo conectar con la base de datos',
    });
  }
});

// GET /users - Lista todos los usuarios persistidos
app.get('/users', async (req, res) => {
  const usuarios = await repositorioUsuarios.obtenerTodos();
  res.json(usuarios);
});

// GET /users/:id - Obtiene un usuario específico por id
app.get('/users/:id', async (req, res) => {
  const id = parsearIdPositivo(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'El id debe ser un número entero positivo' });
  }

  const usuario = await repositorioUsuarios.obtenerPorId(id);
  if (!usuario) {
    return res.status(404).json({ error: 'Usuario no encontrado' });
  }

  res.json(usuario);
});

// POST /users - Crea un nuevo usuario
// Cuerpo JSON esperado (contrato del repo base): { name: string, email: string }
app.post('/users', async (req, res) => {
  const { name, email } = req.body || {};

  if (!name || !email) {
    return res.status(400).json({ error: 'Nombre y email son requeridos' });
  }

  const nuevoUsuario = await repositorioUsuarios.crear({ name, email });
  res.status(201).json(nuevoUsuario);
});

// PUT /users/:id - Actualiza un usuario existente
// Cuerpo JSON esperado: { name: string, email: string }
app.put('/users/:id', async (req, res) => {
  const id = parsearIdPositivo(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'El id debe ser un número entero positivo' });
  }

  const { name, email } = req.body || {};
  if (!name || !email) {
    return res.status(400).json({ error: 'Nombre y email son requeridos' });
  }

  const usuarioActualizado = await repositorioUsuarios.actualizar(id, { name, email });
  if (!usuarioActualizado) {
    return res.status(404).json({ error: 'Usuario no encontrado' });
  }

  res.json(usuarioActualizado);
});

// DELETE /users/:id - Elimina un usuario por id
app.delete('/users/:id', async (req, res) => {
  const id = parsearIdPositivo(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'El id debe ser un número entero positivo' });
  }

  const usuarioEliminado = await repositorioUsuarios.eliminar(id);
  if (!usuarioEliminado) {
    return res.status(404).json({ error: 'Usuario no encontrado' });
  }

  // 204 No Content: eliminación exitosa sin cuerpo de respuesta
  return res.status(204).send();
});

// Middleware centralizado de manejo de errores (Express 5 captura automáticamente errores async)
app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({ error: 'JSON inválido en el cuerpo de la petición' });
  }

  if (error.code === '22P02') {
    return res.status(400).json({ error: 'Formato de parámetro inválido' });
  }

  if (error.code === 'ECONNREFUSED' || error.code === '57P01') {
    return res.status(503).json({ error: 'Base de datos no disponible' });
  }

  console.error('Error interno en la API:', error);
  return res.status(500).json({ error: 'Error interno del servidor' });
});

// Solo inicia la escucha HTTP cuando se ejecuta directamente (permite importar app en pruebas)
if (require.main === module) {
  const servidor = app.listen(PUERTO, () => {
    console.log(`Servidor escuchando en el puerto ${PUERTO}`);
  });

  // Cierre ordenado: cierra primero el servidor HTTP y luego las conexiones del pool de PostgreSQL
  const cerrarServidor = async () => {
    console.log('Cerrando servidor y pool de PostgreSQL...');
    servidor.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', cerrarServidor);
  process.on('SIGTERM', cerrarServidor);
}

module.exports = app;
