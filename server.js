// Servidor – Turismo Concepción (Tucumán). Uso: node server.js
const express = require('express'), multer = require('multer'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const app = express(), PORT = Number(process.env.PORT) || 3000;
const DATA = path.resolve(process.env.TURISMO_DATA_DIR || path.join(__dirname, 'data'));
const UP = path.resolve(process.env.TURISMO_UPLOAD_DIR || path.join(DATA, 'uploads'));
const DB = path.join(DATA, 'db.json'), AUTH = path.join(DATA, 'auth.json');
fs.mkdirSync(DATA, { recursive: true }); fs.mkdirSync(UP, { recursive: true });
const COLS = ['banners', 'atractivos', 'eventos', 'noticias', 'formularios', 'info', 'visitas', 'alojamientos', 'gastronomia', 'corredores', 'historia', 'parquesBanners', 'parquesAvisos', 'parquesNoticias'];

// ---------- Datos ----------
const load = () => JSON.parse(fs.readFileSync(DB, 'utf8'));
const save = d => { fs.writeFileSync(DB + '.tmp', JSON.stringify(d, null, 2)); fs.renameSync(DB + '.tmp', DB); };
if (!fs.existsSync(DB)) save(require('./seed'));
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
if (!fs.existsSync(AUTH)) {
  const salt = crypto.randomBytes(16).toString('hex');
  fs.writeFileSync(AUTH, JSON.stringify({ user: 'admin', salt, hash: hash('Admin123', salt) }));
}
const checkPw = (u, p) => { const a = JSON.parse(fs.readFileSync(AUTH)); return u === a.user && crypto.timingSafeEqual(Buffer.from(hash(p, a.salt), 'hex'), Buffer.from(a.hash, 'hex')); };

// ---------- Sesiones ----------
const SESS_FILE = path.join(DATA, 'sessions.json');
const loadSessions = () => {
  try {
    if (fs.existsSync(SESS_FILE)) {
      const data = JSON.parse(fs.readFileSync(SESS_FILE, 'utf8'));
      const map = new Map();
      const now = Date.now();
      for (const [k, v] of Object.entries(data)) {
        if (Number(v) > now) map.set(k, Number(v));
      }
      return map;
    }
  } catch {}
  return new Map();
};
const saveSessions = () => {
  try {
    fs.writeFileSync(SESS_FILE + '.tmp', JSON.stringify(Object.fromEntries(sessions), null, 2));
    fs.renameSync(SESS_FILE + '.tmp', SESS_FILE);
  } catch {}
};
const sessions = loadSessions(), fails = new Map();
const cookie = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(c => c[0]));
const authed = req => { const s = cookie(req).sid, e = sessions.get(s); return e && e > Date.now(); };
const need = (req, res, next) => authed(req) ? next() : res.status(401).json({ error: 'La sesión expiró. Iniciá sesión nuevamente.' });

app.use(express.json({ limit: '2mb' }));
app.use((req, res, next) => { res.set('Access-Control-Allow-Origin', '*'); next(); });
const uploadCacheOpts = { maxAge: '7d', etag: true, lastModified: true };
app.use('/uploads', express.static(UP, uploadCacheOpts));
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), uploadCacheOpts));
app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html', extensions: ['html'], maxAge: 0 }));

// Panel oculto: solo se entra escribiendo /login
app.get('/login', (_, res) => { res.set('X-Robots-Tag', 'noindex'); res.sendFile(path.join(__dirname, 'public/admin/index.html')); });
app.get('/parque-nacional', (_, res) => { res.sendFile(path.join(__dirname, 'public/parque-nacional/index.html')); });

app.get('/api/content', (_, res) => res.json(load()));
app.get('/api/me', (req, res) => res.json({ ok: !!authed(req) }));
app.post('/api/login', (req, res) => {
  const ip = req.ip, f = fails.get(ip) || { n: 0, t: 0 };
  if (f.n >= 5 && Date.now() - f.t < 5 * 60e3) return res.status(429).json({ error: 'Demasiados intentos. Esperá 5 minutos.' });
  const { user = '', password = '' } = req.body || {};
  let ok = false; try { ok = checkPw(String(user), String(password)); } catch {}
  if (!ok) { fails.set(ip, { n: f.n + 1, t: Date.now() }); return res.status(401).json({ error: 'Usuario o clave incorrectos' }); }
  fails.delete(ip);
  const sid = crypto.randomBytes(24).toString('hex'); sessions.set(sid, Date.now() + 8 * 3600e3);
  saveSessions();
  res.setHeader('Set-Cookie', `sid=${sid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`); res.json({ ok: true });
});
app.post('/api/logout', (req, res) => { sessions.delete(cookie(req).sid); saveSessions(); res.setHeader('Set-Cookie', 'sid=; Max-Age=0; Path=/'); res.json({ ok: true }); });
app.post('/api/password', need, (req, res) => {
  const { current, next, user } = req.body || {};
  if (!checkPw(JSON.parse(fs.readFileSync(AUTH)).user, String(current || ''))) return res.status(400).json({ error: 'La clave actual no es correcta' });
  if (!next || String(next).length < 8) return res.status(400).json({ error: 'La nueva clave debe tener al menos 8 caracteres' });
  const salt = crypto.randomBytes(16).toString('hex');
  fs.writeFileSync(AUTH, JSON.stringify({ user: (user || 'admin').trim() || 'admin', salt, hash: hash(String(next), salt) })); res.json({ ok: true });
});

// ---------- Subida de archivos ----------
const ok = /^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm|quicktime))$/;
const upload = multer({
  storage: multer.diskStorage({ destination: UP, filename: (_, f, cb) => cb(null, Date.now() + '-' + crypto.randomBytes(3).toString('hex') + path.extname(f.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '')) }),
  limits: { fileSize: 800 * 1024 * 1024 }, fileFilter: (_, f, cb) => cb(ok.test(f.mimetype) ? null : new Error('Formato no permitido (usá JPG, PNG, WEBP, MP4 o WEBM)'), ok.test(f.mimetype))
});
app.post('/api/upload', need, (req, res) => upload.single('file')(req, res, e => e || !req.file ? res.status(400).json({ error: e ? e.message : 'Sin archivo' }) : res.json({ url: '/uploads/' + req.file.filename })));

// ---------- CRUD ----------
app.put('/api/settings', need, (req, res) => {
  const d = load();
  const next = { ...d.settings, ...req.body };
  Object.keys(next).forEach(key => {
    const value = next[key];
    if (typeof value === 'string' && /^\s*\[/.test(value)) {
      try { next[key] = JSON.parse(value); } catch {}
    }
  });
  d.settings = next; save(d); res.json(d.settings);
});
const col = (req, res, next) => COLS.includes(req.params.col) ? next() : res.status(404).json({ error: 'Sección inexistente' });
app.post('/api/:col', need, col, (req, res) => { const d = load(), it = { id: crypto.randomBytes(5).toString('hex'), ...req.body }; d[req.params.col].push(it); save(d); res.json(it); });
app.put('/api/:col/:id', need, col, (req, res) => {
  const d = load(), l = d[req.params.col], i = l.findIndex(x => x.id === req.params.id); if (i < 0) return res.status(404).json({ error: 'No existe' });
  l[i] = { ...l[i], ...req.body, id: l[i].id }; save(d); res.json(l[i]);
});
app.post('/api/:col/:id/move', need, col, (req, res) => {
  const d = load(), l = d[req.params.col], i = l.findIndex(x => x.id === req.params.id), j = i + (req.body.dir < 0 ? -1 : 1);
  if (i >= 0 && j >= 0 && j < l.length) [l[i], l[j]] = [l[j], l[i]]; save(d); res.json({ ok: true });
});
app.delete('/api/:col/:id', need, col, (req, res) => { const d = load(); d[req.params.col] = d[req.params.col].filter(x => x.id !== req.params.id); save(d); res.json({ ok: true }); });

// ---------- Respuestas de formularios ----------
const RESP_FILE = path.join(DATA, 'form_responses.json');
const loadResponses = () => {
  try {
    if (fs.existsSync(RESP_FILE)) return JSON.parse(fs.readFileSync(RESP_FILE, 'utf8'));
  } catch {}
  return {};
};
const saveResponses = r => {
  fs.writeFileSync(RESP_FILE + '.tmp', JSON.stringify(r, null, 2));
  fs.renameSync(RESP_FILE + '.tmp', RESP_FILE);
};
const localDateKey = (date = new Date()) => { const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(part=>[part.type,part.value])); return `${parts.year}-${parts.month}-${parts.day}`; };
const formIsOpenOn = (form, day = localDateKey()) => (!form.startDate || day >= form.startDate) && (!form.endDate || day <= form.endDate);
const formSchema = form => {
  const raw = form?.formConfig || form?.form || '';
  if (raw && typeof raw === 'object') return raw;
  try { return JSON.parse(raw); } catch { return null; }
};
const missingRequiredAnswer = (form, payload, schema = formSchema(form)) => {
  const questions = schema?.questions;
  if (!Array.isArray(questions)) return null;
  const index = questions.findIndex((question, i) => {
    if (!question.required) return false;
    const value = payload[`q_${i}`];
    return question.type === 'checkbox' ? !Array.isArray(value) || value.length === 0 : value == null || String(value).trim() === '';
  });
  return index < 0 ? null : `Completá la pregunta obligatoria: ${questions[index].label || `Pregunta ${index + 1}`}.`;
};
app.get('/api/forms/:id/status', (req, res) => {
  const form = (load().formularios || []).find(item => item.id === req.params.id);
  if (!form) return res.status(404).json({ error: 'Formulario no encontrado.' });
  const list = loadResponses()[form.id] || [];
  const max = Number(form.maxParticipants || 0);
  const open = formIsOpenOn(form) && !(max > 0 && list.length >= max);
  const reason = !formIsOpenOn(form) ? (form.closedText || 'Este formulario no está disponible en este momento.') : max > 0 && list.length >= max ? (form.closedText || 'Se alcanzó el cupo máximo disponible.') : '';
  res.json({ open, count: list.length, max, reason });
});

// Enviar respuesta (público)
app.post('/api/forms/:id/submit', (req, res) => {
  const d = load();
  const form = (d.formularios || []).find(f => f.id === req.params.id);
  if (!form) return res.status(404).json({ error: 'Formulario no encontrado' });
  const responses = loadResponses();
  const list = responses[form.id] || [];
  const submissionId = String(req.body?.submissionId || '');
  if (submissionId && list.some(item => item.submissionId === submissionId)) {
    return res.json({ ok: true, duplicate: true, total: list.length });
  }
  if (!formIsOpenOn(form)) return res.status(400).json({ error: form.closedText || 'Este formulario no está disponible en este momento.' });
  const missing = missingRequiredAnswer(form, req.body || {});
  if (missing) return res.status(400).json({ error: missing });
  const max = Number(form.maxParticipants || 0);
  if (max > 0 && list.length >= max) {
    return res.status(400).json({ error: form.closedText || 'Se alcanzó el cupo máximo disponible.' });
  }
  const item = {
    ...req.body,
    id: crypto.randomBytes(4).toString('hex'),
    submittedAt: req.body.submittedAt || new Date().toISOString()
  };
  list.push(item);
  responses[form.id] = list;
  saveResponses(responses);
  res.json({ ok: true, id: item.id, total: list.length });
});

// Sincronizar respuestas pendientes desde localStorage (público)
app.post('/api/forms/:id/sync', (req, res) => {
  const { items = [] } = req.body || {};
  if (!Array.isArray(items) || items.length > 200) return res.status(400).json({ error: 'La sincronización admite hasta 200 respuestas por envío.' });
  const d = load(), form = (d.formularios || []).find(f => f.id === req.params.id);
  if (!form) return res.status(404).json({ error: 'Formulario no encontrado.' });
  if (!items.length) return res.json({ ok: true, synced: 0, resolvedIds: [] });
  const responses = loadResponses();
  const list = responses[req.params.id] || [];
  let synced = 0; const resolvedIds = [], skippedIds = [];
  for (const it of items) {
    const submissionId = String(it?.submissionId || '');
    const exists = list.some(x => submissionId && x.submissionId === submissionId) || list.some(x => x.submittedAt === it.submittedAt && JSON.stringify(x.q_0) === JSON.stringify(it.q_0));
    if (exists) { if (submissionId) resolvedIds.push(submissionId); continue; }
    const submittedDate = it?.submittedAt && !Number.isNaN(new Date(it.submittedAt).getTime()) ? localDateKey(new Date(it.submittedAt)) : localDateKey();
    const max = Number(form.maxParticipants || 0);
    const responseSchema=Array.isArray(it?.questionSnapshot)?{questions:it.questionSnapshot}:formSchema(form);
    if (!formIsOpenOn(form, submittedDate) || (max > 0 && list.length >= max) || missingRequiredAnswer(form, it || {}, responseSchema)) {
      if (submissionId) skippedIds.push(submissionId);
      continue;
    }
    list.push({ ...it, id: crypto.randomBytes(4).toString('hex') });
    synced++; if (submissionId) resolvedIds.push(submissionId);
  }
  if (synced > 0) {
    responses[req.params.id] = list;
    saveResponses(responses);
  }
  res.json({ ok: true, synced, total: list.length, resolvedIds, skippedIds });
});

// Resumen de cantidad de respuestas (panel admin)
app.get('/api/forms/summary', need, (req, res) => {
  const responses = loadResponses();
  const summary = {};
  for (const [k, v] of Object.entries(responses)) {
    summary[k] = Array.isArray(v) ? v.length : 0;
  }
  res.json(summary);
});

// Obtener todas las respuestas de un formulario (panel admin)
app.get('/api/forms/:id/responses', need, (req, res) => {
  const responses = loadResponses();
  res.json(responses[req.params.id] || []);
});

// Borrar una respuesta individual (panel admin)
app.delete('/api/forms/:id/responses/:respId', need, (req, res) => {
  const responses = loadResponses();
  const list = responses[req.params.id] || [];
  responses[req.params.id] = list.filter(x => x.id !== req.params.respId);
  saveResponses(responses);
  res.json({ ok: true });
});

// Vaciar todas las respuestas de un formulario (panel admin)
app.delete('/api/forms/:id/responses', need, (req, res) => {
  const responses = loadResponses();
  responses[req.params.id] = [];
  saveResponses(responses);
  res.json({ ok: true });
});

app.listen(PORT, () => console.log(`\n  Turismo Concepción en http://localhost:${PORT}\n  Panel de administración: http://localhost:${PORT}/login\n`));
