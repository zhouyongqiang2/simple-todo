'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { exec } = require('child_process');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_FILE = path.join(ROOT, 'data.json');
const OPEN_BROWSER = process.env.OPEN_BROWSER === '1';

/* ========== 常量 ========== */

const PRIORITIES = ['high', 'medium', 'low'];
const DEFAULT_CATEGORIES = [
  { name: '工作', color: '#0a84ff' },
  { name: '生活', color: '#30b158' },
  { name: '学习', color: '#ff9f0a' },
  { name: '其他', color: '#8e8e93' }
];
const PALETTE = ['#5e5ce6', '#ff375f', '#00b8a9', '#af52de', '#ff9f0a', '#0a84ff', '#30b158'];

/* ========== 数据 ========== */

let todos = [];
let categories = DEFAULT_CATEGORIES.map(c => ({ ...c }));

function ymd(date) {
  const p = n => String(n).padStart(2, '0');
  return date.getFullYear() + '-' + p(date.getMonth() + 1) + '-' + p(date.getDate());
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function normalizeTodo(t) {
  const due = typeof t.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.dueDate) ? t.dueDate : null;
  return {
    id: typeof t.id === 'string' && t.id ? t.id : crypto.randomUUID(),
    text: String(t.text || '').slice(0, 200),
    done: !!t.done,
    priority: PRIORITIES.includes(t.priority) ? t.priority : 'medium',
    dueDate: due,
    category: typeof t.category === 'string' && t.category.trim() ? t.category.trim().slice(0, 10) : null,
    createdAt: Number(t.createdAt) || Date.now(),
    completedAt: t.completedAt ? Number(t.completedAt) : null
  };
}

function saveData() {
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ todos, categories }, null, 2), 'utf8');
  fs.renameSync(tmp, DATA_FILE);
}

function seedDemo() {
  const now = Date.now();
  const today = new Date();
  todos = [
    normalizeTodo({
      text: '把项目周报写完发出去', priority: 'high',
      dueDate: ymd(today), category: '工作', createdAt: now
    }),
    normalizeTodo({
      text: '在输入框打几个字，回车就能加一条', priority: 'medium',
      dueDate: ymd(addDays(today, 1)), category: '其他', createdAt: now - 1000
    }),
    normalizeTodo({
      text: '试着用搜索框找一条任务', priority: 'low',
      category: '学习', createdAt: now - 2000
    }),
    normalizeTodo({
      text: '这一条是演示用的「已完成」状态', done: true, priority: 'medium',
      category: '生活', createdAt: now - 4000, completedAt: now - 3000
    })
  ];
  saveData();
}

function loadData() {
  if (!fs.existsSync(DATA_FILE)) return seedDemo();
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (Array.isArray(parsed.todos)) todos = parsed.todos.map(normalizeTodo);
    if (Array.isArray(parsed.categories) && parsed.categories.length) {
      categories = parsed.categories
        .filter(c => c && typeof c.name === 'string' && c.name.trim())
        .map(c => ({ name: c.name.trim().slice(0, 10), color: /^#[0-9a-f]{6}$/i.test(c.color || '') ? c.color : '#8e8e93' }));
    }
    saveData(); // 顺便把老数据补全字段写回去
  } catch (e) {
    todos = [];
    categories = DEFAULT_CATEGORIES.map(c => ({ ...c }));
  }
}

loadData();

/* ========== 工具 ========== */

function sendJSON(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 100 * 1024) {
        reject(new Error('请求内容过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error('请求格式不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });
}

function cleanDate(value) {
  if (value === null || value === '' || value === undefined) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? String(value) : null;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const filePath = path.join(PUBLIC_DIR, rel);
  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('404 页面不存在');
  }
  const buf = fs.readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': 'no-cache'
  });
  res.end(buf);
}

/* ========== 路由 ========== */

const server = http.createServer(async (req, res) => {
  let pathname = '/';
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (e) {
    res.writeHead(400);
    return res.end('Bad Request');
  }

  if (pathname.startsWith('/api/')) {
    try {
      /* ---- 列表 + 分类 ---- */
      if (pathname === '/api/todos' && req.method === 'GET') {
        return sendJSON(res, 200, { todos, categories });
      }

      /* ---- 新增任务 ---- */
      if (pathname === '/api/todos' && req.method === 'POST') {
        const body = await readBody(req);
        const text = String(body.text || '').trim();
        if (!text) return sendJSON(res, 400, { error: '内容不能为空' });
        if (text.length > 200) return sendJSON(res, 400, { error: '内容最多 200 个字' });

        const priority = PRIORITIES.includes(body.priority) ? body.priority : 'medium';
        const category = typeof body.category === 'string' && body.category.trim() ? body.category.trim().slice(0, 10) : null;

        const todo = normalizeTodo({
          text,
          priority,
          dueDate: cleanDate(body.dueDate),
          category,
          done: false,
          createdAt: Date.now()
        });
        todos.unshift(todo);
        saveData();
        return sendJSON(res, 201, { todo });
      }

      /* ---- 分类 ---- */
      if (pathname === '/api/categories' && req.method === 'GET') {
        return sendJSON(res, 200, { categories });
      }

      if (pathname === '/api/categories' && req.method === 'POST') {
        const body = await readBody(req);
        const name = String(body.name || '').trim().slice(0, 10);
        if (!name) return sendJSON(res, 400, { error: '分类名不能为空' });
        if (categories.some(c => c.name === name)) {
          return sendJSON(res, 409, { error: '这个分类已经有了' });
        }
        const color = PALETTE[categories.length % PALETTE.length];
        const category = { name, color };
        categories.push(category);
        saveData();
        return sendJSON(res, 201, { category });
      }

      const catMatch = pathname.match(/^\/api\/categories\/(.+)$/);
      if (catMatch && req.method === 'DELETE') {
        const name = decodeURIComponent(catMatch[1]);
        const idx = categories.findIndex(c => c.name === name);
        if (idx === -1) return sendJSON(res, 404, { error: '没有这个分类' });
        categories.splice(idx, 1);
        todos.forEach(t => { if (t.category === name) t.category = null; });
        saveData();
        return sendJSON(res, 200, { ok: true });
      }

      /* ---- 单条任务 ---- */
      const m = pathname.match(/^\/api\/todos\/([\w-]+)$/);
      if (m) {
        const id = m[1];

        if (req.method === 'PATCH') {
          const todo = todos.find(t => t.id === id);
          if (!todo) return sendJSON(res, 404, { error: '这条任务不存在' });
          const body = await readBody(req);

          if (typeof body.done === 'boolean') {
            todo.done = body.done;
            todo.completedAt = body.done ? Date.now() : null;
          }
          if (typeof body.text === 'string') {
            const text = body.text.trim();
            if (!text) return sendJSON(res, 400, { error: '内容不能为空' });
            todo.text = text.slice(0, 200);
          }
          if (typeof body.priority === 'string') {
            if (!PRIORITIES.includes(body.priority)) return sendJSON(res, 400, { error: '优先级不对' });
            todo.priority = body.priority;
          }
          if ('dueDate' in body) {
            todo.dueDate = cleanDate(body.dueDate);
          }
          if ('category' in body) {
            const c = body.category;
            todo.category = typeof c === 'string' && c.trim() ? c.trim().slice(0, 10) : null;
          }
          saveData();
          return sendJSON(res, 200, { todo });
        }

        if (req.method === 'DELETE') {
          const idx = todos.findIndex(t => t.id === id);
          if (idx === -1) return sendJSON(res, 404, { error: '这条任务不存在' });
          todos.splice(idx, 1);
          saveData();
          return sendJSON(res, 200, { ok: true });
        }
      }

      return sendJSON(res, 405, { error: '不支持的请求方式' });
    } catch (err) {
      return sendJSON(res, 400, { error: err.message || '请求出错' });
    }
  }

  if (req.method !== 'GET') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Method Not Allowed');
  }

  if (pathname === '/admin' || pathname === '/admin/') pathname = '/admin.html';
  serveStatic(req, res, pathname);
});

/* ========== 启动 ========== */

function lanIPs() {
  const out = [];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) out.push(item.address);
    }
  }
  return out;
}

function openBrowser(url) {
  const cmd =
    process.platform === 'win32' ? `start "" "${url}"` :
    process.platform === 'darwin' ? `open "${url}"` :
    `xdg-open "${url}"`;
  exec(cmd, () => {});
}

server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.log(`端口 ${PORT} 已被占用，服务可能已经在运行。`);
    console.log(`直接打开：http://127.0.0.1:${PORT}`);
    if (OPEN_BROWSER) openBrowser(`http://127.0.0.1:${PORT}`);
    setTimeout(() => process.exit(0), 500);
    return;
  }
  console.error('启动失败：', err.message);
  process.exit(1);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('待办清单已启动');
  console.log(`前台：http://127.0.0.1:${PORT}`);
  console.log(`后台：http://127.0.0.1:${PORT}/admin`);
  for (const ip of lanIPs()) {
    console.log(`手机：http://${ip}:${PORT}`);
  }
  console.log('关掉这个窗口或按 Ctrl+C 即停止服务');
  if (OPEN_BROWSER) openBrowser(`http://127.0.0.1:${PORT}`);
});