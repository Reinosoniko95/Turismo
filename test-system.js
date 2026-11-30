const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const vm = require('vm');
const { spawn } = require('child_process');

const rootDir = __dirname;
const tempPrefix = 'turismo-admin-check-';
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), tempPrefix));
let child;
let baseUrl;
let childOutput = '';
const passed = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
  passed.push(message);
}
function request(pathname, { method = 'GET', body, cookie } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, baseUrl);
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    const req = http.request(url, { method, headers }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => text += chunk);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() }));
    });
    req.on('error', reject);
    if (body !== undefined) req.write(JSON.stringify(body));
    req.end();
  });
}
async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', error => error ? reject(error) : resolve()));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
async function waitForServer() {
  let lastError;
  let lastResponse;
  for (let attempt = 0; attempt < 50; attempt++) {
    if (child.exitCode !== null) throw new Error('El servidor de prueba terminó antes de iniciar.');
    try {
      const response = await request('/api/content');
      if (response.status === 200) return;
      lastResponse=`HTTP ${response.status}: ${response.text.slice(0,180)}`;
    } catch (error) { lastError=error; }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`El servidor de prueba no respondió a tiempo. ${lastError?.message || ''} ${lastResponse || ''} ${childOutput || ''}`);
}
function dateOffset(offset) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
async function run() {
  const clientScript = fs.readFileSync(path.join(rootDir, 'public', 'app.js'), 'utf8');
  new vm.Script(clientScript, { filename: 'public/app.js' });
  const adminHtml = fs.readFileSync(path.join(rootDir, 'public', 'admin', 'index.html'), 'utf8');
  const inline = [...adminHtml.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(match => match[1]);
  if (inline.length !== 1) throw new Error('No se encontró exactamente un script del panel.');
  new vm.Script(inline[0], { filename: 'public/admin/index.html:inline-script' });
  new vm.Script(fs.readFileSync(path.join(rootDir, 'server.js'), 'utf8'), { filename: 'server.js' });
  assert(true, 'Sintaxis de app.js, panel y servidor válida.');
  if (!process.argv.includes('--integration')) {
    console.log(`Correcto: ${passed.length} comprobación estática completada. Ejecutá "npm run test:integration" para los flujos HTTP.`);
    return;
  }

  const port = await freePort();
  baseUrl = `http://localhost:${port}`;
  child = spawn(process.execPath, ['server.js'], {
    cwd: rootDir,
    env: { ...process.env, PORT: String(port), TURISMO_DATA_DIR: path.join(tempDir, 'data'), TURISMO_UPLOAD_DIR: path.join(tempDir, 'uploads') },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });
  child.stdout.on('data', data => childOutput += data.toString());
  child.stderr.on('data', data => childOutput += data.toString());
  await waitForServer();

  for (const [url, label] of [['/', 'landing'], ['/login', 'login'], ['/admin/admin.css', 'estilos del panel'], ['/app.js', 'script de la landing']]) {
    const response = await request(url);
    assert(response.status === 200, `Ruta ${label} disponible.`);
  }

  const login = await request('/api/login', { method: 'POST', body: { user: 'admin', password: 'Admin123' } });
  assert(login.status === 200 && login.headers['set-cookie'], 'Ingreso y emisión de sesión válidos.');
  const cookie = login.headers['set-cookie'][0].split(';')[0];
  assert((await request('/api/me', { cookie })).json?.ok === true, 'Sesión reconocida en el panel.');
  assert((await request('/api/forms/nonexistent/responses')).status === 401, 'Respuestas protegidas sin sesión.');

  const form = {
    title: 'Formulario de control',
    startDate: dateOffset(-1),
    endDate: dateOffset(1),
    maxParticipants: '1',
    formConfig: { questions: [{ id: 'name', label: 'Nombre', type: 'text', required: true, options: [] }] }
  };
  const created = await request('/api/formularios', { method: 'POST', body: form, cookie });
  assert(created.status === 200 && created.json?.id, 'Creación de formulario desde el panel.');
  const formId = created.json.id;
  assert((await request(`/api/forms/${formId}/status`)).json?.open === true, 'Disponibilidad de fechas al inicio del período.');

  const missing = await request(`/api/forms/${formId}/submit`, { method: 'POST', body: { submissionId: 'missing-required', submittedAt: new Date().toISOString() } });
  assert(missing.status === 400, 'El servidor rechaza preguntas obligatorias vacías.');
  const payload = { submissionId: 'response-once', submittedAt: new Date().toISOString(), questionSnapshot: form.formConfig.questions, q_0: 'Participante de prueba' };
  const submitted = await request(`/api/forms/${formId}/submit`, { method: 'POST', body: payload });
  assert(submitted.status === 200 && submitted.json?.total === 1, 'Envío de formulario guarda la respuesta.');
  const duplicate = await request(`/api/forms/${formId}/submit`, { method: 'POST', body: payload });
  assert(duplicate.status === 200 && duplicate.json?.duplicate === true, 'Reintentar el envío no duplica respuestas.');
  const status = await request(`/api/forms/${formId}/status`);
  assert(status.json?.open === false && status.json?.count === 1, 'El cupo completo cierra el formulario en la landing.');
  const synced = await request(`/api/forms/${formId}/sync`, { method: 'POST', body: { items: [{ ...payload, submissionId: 'offline-over-capacity', q_0: 'Respuesta offline' }] } });
  assert(synced.status === 200 && synced.json?.skippedIds?.includes('offline-over-capacity'), 'La sincronización conserva la respuesta pendiente si alcanzó el cupo.');
  const responses = await request(`/api/forms/${formId}/responses`, { cookie });
  assert(responses.status === 200 && responses.json.length === 1, 'El panel recibe las respuestas sincronizadas sin duplicados.');
  assert((await request('/api/forms/unknown/sync', { method: 'POST', body: { items: [] } })).status === 404, 'La sincronización rechaza formularios inexistentes.');

  await request(`/api/formularios/${formId}`, { method: 'PUT', body: { endDate: dateOffset(-1) }, cookie });
  const expired = await request(`/api/forms/${formId}/submit`, { method: 'POST', body: { ...payload, submissionId: 'after-close', submittedAt: new Date().toISOString() } });
  assert(expired.status === 400, 'El formulario respeta el cierre por fecha.');

  const eventA = await request('/api/eventos', { method: 'POST', body: { title: 'Primero', publishFrom: dateOffset(0), publishUntil: dateOffset(7) }, cookie });
  const eventB = await request('/api/eventos', { method: 'POST', body: { title: 'Segundo' }, cookie });
  await request(`/api/eventos/${eventA.json.id}/move`, { method: 'POST', body: { dir: 1 }, cookie });
  const content = await request('/api/content');
  assert(content.json?.eventos?.[1]?.title === 'Primero', 'El orden manual de eventos queda guardado.');
  assert(content.json?.eventos?.[1]?.publishUntil === dateOffset(7), 'El plazo de publicación queda guardado.');

  assert((await request('/api/logout', { method: 'POST', cookie })).status === 200, 'Cierre de sesión correcto.');
  assert((await request('/api/me', { cookie })).json?.ok === false, 'La sesión queda revocada al salir.');
  console.log(`Correcto: ${passed.length} comprobaciones completadas.`);
  passed.forEach(item => console.log(`  ✓ ${item}`));
}
run().catch(error => {
  console.error('Falló la revisión del panel:', error.message);
  process.exitCode = 1;
}).finally(async () => {
  if (child && child.exitCode === null) {
    child.kill();
    await new Promise(resolve => { const timer = setTimeout(resolve, 1800); child.once('exit', () => { clearTimeout(timer); resolve(); }); });
  }
  const resolved = path.resolve(tempDir);
  const allowed = path.resolve(os.tmpdir()) + path.sep;
  if (resolved.toLowerCase().startsWith(allowed.toLowerCase()) && path.basename(resolved).startsWith(tempPrefix)) {
    try { fs.rmSync(resolved, { recursive: true, force: true }); } catch (error) { console.warn('No se pudo limpiar la carpeta temporal de pruebas:', error.message); }
  }
});
