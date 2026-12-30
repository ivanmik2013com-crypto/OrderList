const express = require('express');
const { Pool } = require('pg');
const db = new Pool({ connectionString: process.env.DATABASE_URL });
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10kb' }));
app.use(express.static('public'));

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
const id = req => Number(req.params.id) | 0;
app.get('/api/products', wrap(async (req, res) => {
  const { rows } = await db.query('SELECT * FROM items ORDER BY done, id DESC');
  res.json(rows);
}));
app.get('/api/history', wrap(async (req, res) => {
  const { rows } = await db.query('SELECT name, qty FROM history ORDER BY times DESC, name LIMIT 30');
  res.json(rows);
}));
app.post('/api/products', wrap(async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 100);
  const qty = String(req.body.qty || '').trim().slice(0, 30);
  if (!name) return res.status(400).json({ error: 'Напишите название продукта.' });
  await db.query('INSERT INTO items(name,qty) VALUES($1,$2)', [name, qty]);
  await db.query(`INSERT INTO history(key,name,qty) VALUES(lower($1),$1,$2)
    ON CONFLICT(key) DO UPDATE SET qty=$2, times=history.times+1`, [name, qty]);
  res.json({ ok: true });
}));
app.put('/api/products/:id', wrap(async (req, res) => {
  await db.query('UPDATE items SET done=$1 WHERE id=$2', [req.body.done === true, id(req)]);
  res.json({ ok: true });
}));
app.delete('/api/products/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM items WHERE id=$1', [id(req)]);
  res.json({ ok: true });
}));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Ошибка сервера. Попробуйте ещё раз.' });
});

db.query(`CREATE TABLE IF NOT EXISTS history(key TEXT PRIMARY KEY, name TEXT, qty TEXT, times INT DEFAULT 1);
  CREATE TABLE IF NOT EXISTS items(id SERIAL PRIMARY KEY, name TEXT, qty TEXT,
  done BOOLEAN DEFAULT false)`)
  .then(() => app.listen(process.env.PORT || 3000))
  .catch(e => { console.error(e); process.exit(1); });
