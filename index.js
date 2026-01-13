const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const pool = require('./db');

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: 'cambia-esto-por-una-clave-larga',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax'
  }
}));

function requireLogin(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: 'No autenticado' });
  next();
}

// Home
app.get('/', (req, res) => {
  res.send('Aplicación web funcionando correctamente ');
});

// Test BD
app.get('/db-test', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT NOW() AS ahora');
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error conectando a la BD', details: err.message });
  }
});

// Registro
app.post('/register', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) return res.status(400).json({ error: 'Faltan campos' });
  if (username.length < 3) return res.status(400).json({ error: 'Username demasiado corto' });
  if (password.length < 6) return res.status(400).json({ error: 'Password demasiado corta' });

  try {
    const password_hash = await bcrypt.hash(password, 12);
    const [result] = await pool.query(
      'INSERT INTO usuarios (username, password_hash) VALUES (?, ?)',
      [username, password_hash]
    );

    res.json({ ok: true, user_id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ese usuario ya existe' });
    }
    res.status(500).json({ error: 'Error registrando usuario', details: err.message });
  }
});

// Login
app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Faltan campos' });

  try {
    const [rows] = await pool.query('SELECT id, username, password_hash FROM usuarios WHERE username = ?', [username]);
    if (rows.length === 0) return res.status(401).json({ error: 'Credenciales inválidas' });

    const user = rows[0];
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Credenciales inválidas' });

    req.session.user = { id: user.id, username: user.username };
    res.json({ ok: true, user: req.session.user });
  } catch (err) {
    res.status(500).json({ error: 'Error en login', details: err.message });
  }
});

// Logout
app.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

// Ruta protegida
app.get('/me', requireLogin, (req, res) => {
  res.json({ ok: true, user: req.session.user });
});

app.listen(3000, () => {
  console.log('Servidor Node.js escuchando en puerto 3000');
});

