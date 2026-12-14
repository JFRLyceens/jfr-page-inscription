const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { readFileSync, mkdirSync } = require('node:fs');
const { join, extname } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { socialUrl } = require('./social-links');

const assets = ['/index.html', '/app.js', '/style.css', '/assets/jfr.svg', '/assets/logo_sciencescope.svg',
  '/assets/inter.woff2', '/assets/LICENSE-Inter.txt', '/assets/qrcode.js', '/assets/fa6-icons.js',
  '/social-links.js', '/badge-qr.js'];
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.txt': 'text/plain' };

function createServer(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`CREATE TABLE IF NOT EXISTS registrations (
    id TEXT PRIMARY KEY, firstName TEXT NOT NULL, lastName TEXT NOT NULL,
    email TEXT UNIQUE COLLATE NOCASE NOT NULL, affiliation TEXT NOT NULL,
    title TEXT NOT NULL, color TEXT NOT NULL, createdAt TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  // Keep historical roles intact. Validate the current choices on new registrations.
  const columns = db.prepare('PRAGMA table_info(registrations)').all().map(column => column.name);
  if (!columns.includes('role')) {
    db.exec("ALTER TABLE registrations ADD COLUMN role TEXT CHECK(role IN ('Conférencier', 'Auditeur'))");
  }
  if (!columns.includes('linkedin')) db.exec('ALTER TABLE registrations ADD COLUMN linkedin TEXT');
  if (!columns.includes('social')) db.exec('ALTER TABLE registrations ADD COLUMN social TEXT');
  if (!columns.includes('vcard')) db.exec('ALTER TABLE registrations ADD COLUMN vcard INTEGER NOT NULL DEFAULT 0');
  if (!columns.includes('vcardEmail')) db.exec('ALTER TABLE registrations ADD COLUMN vcardEmail INTEGER NOT NULL DEFAULT 0');
  if (!columns.includes('vcardLinks')) db.exec('ALTER TABLE registrations ADD COLUMN vcardLinks INTEGER NOT NULL DEFAULT 1');
  const save = db.prepare(`INSERT INTO registrations
    (id, firstName, lastName, email, affiliation, title, color, role, linkedin, social, vcard, vcardEmail, vcardLinks)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING`);
  const server = http.createServer(async (req, res) => {
    const send = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    };
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const path = req.url.split('?')[0];
      if (req.method === 'GET' && (path === '/' || assets.includes(path))) {
        const file = path === '/' ? '/index.html' : path;
        const content = readFileSync(join(__dirname, file));
        res.writeHead(200, { 'Content-Type': mime[extname(file)] });
        return res.end(content);
      }
      if (req.method !== 'POST' || path !== '/api/inscriptions') return send(404, {});
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415, {});
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 8192) return send(413, {});
        chunks.push(chunk);
      }
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString());
      } catch {
        return send(400, {});
      }
      const fields = { firstName: 50, lastName: 50, email: 254, affiliation: 90, title: 80 };
      const invalid = Object.entries(fields).some(([key, max]) =>
        typeof body?.[key] !== 'string' || !body[key].trim() || body[key].length > max ||
        /[\x00-\x1f]/.test(body[key]));
      if (invalid || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
        return send(400, { error: 'Vérifiez vos informations et le format de votre adresse e-mail.' });
      }
      if (!['Conférencier', 'Auditeur'].includes(body.role)) {
        return send(400, { error: 'Choisissez votre rôle à la conférence.' });
      }
      const linkedin = socialUrl(body.linkedin, true);
      const social = socialUrl(body.social);
      if (linkedin === null || social === null) {
        return send(400, { error: 'Vérifiez les liens vers vos réseaux sociaux.' });
      }
      const color = body.role === 'Auditeur' ? 'gray' : 'blue';
      const id = randomUUID();
      const result = save.run(id, body.firstName.trim(), body.lastName.trim(), body.email.trim(),
        body.affiliation.trim(), body.title.trim(), color, body.role, linkedin || null, social || null,
        body.vcard === 'yes' ? 1 : 0, body.vcard === 'yes' && body.vcardEmail === 'yes' ? 1 : 0,
        body.vcard === 'yes' && body.vcardLinks === 'yes' ? 1 : 0);
      if (!result.changes) return send(409, { error: 'Cette adresse e-mail est déjà inscrite à la conférence.' });
      send(201, { id });
    } catch (err) {
      console.error(err.code);
      send(500, {});
    }
  });
  server.on('close', () => db.close());
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  mkdirSync(join(__dirname, 'data'), { recursive: true });
  createServer(join(__dirname, 'data', 'jfr.sqlite')).listen(port, '127.0.0.1', () => {
    console.log('JFR 2027 — http://127.0.0.1:' + port);
  });
}
module.exports = { createServer };
