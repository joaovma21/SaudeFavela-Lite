// Saúde Favela-Lite: servidor local em Node.js puro (sem npm install).
// Uso: node server.js  ->  http://localhost:8000
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = +process.env.PORT || 8000;
const HOST = process.env.HOST || '127.0.0.1';
const CAMPOS = ['uuid', 'nome', 'unidade', 'motivo', 'data', 'hora'];
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png'
};
// Só estes arquivos são servidos (o banco e o server.js ficam protegidos)
const ESTATICOS = new Set(['index.html', 'sw.js', 'manifest.json', 'icon-192.png', 'icon-512.png']);

/* ---------- Banco: SQLite nativo do Node (22.13+); senão, arquivo JSON ---------- */
function abrirBanco() {
  if (process.env.STORAGE !== 'json') {
    try {
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(process.env.DB_PATH || path.join(__dirname, 'favela_lite.db'));
      db.exec(`CREATE TABLE IF NOT EXISTS agendamentos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT NOT NULL UNIQUE,
        nome TEXT NOT NULL, unidade TEXT NOT NULL, motivo TEXT NOT NULL,
        data TEXT NOT NULL, hora TEXT NOT NULL,
        criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
      const ins = db.prepare('INSERT OR IGNORE INTO agendamentos (uuid,nome,unidade,motivo,data,hora) VALUES (?,?,?,?,?,?)');
      const sel = db.prepare('SELECT * FROM agendamentos ORDER BY data, hora');
      return {
        tipo: 'SQLite',
        listar: () => sel.all(),
        inserir: a => ins.run(...CAMPOS.map(k => a[k])).changes > 0
      };
    } catch (e) { /* Node sem node:sqlite: cai para JSON */ }
  }
  const arq = process.env.DB_PATH || path.join(__dirname, 'favela_lite.json');
  let dados = [];
  try { dados = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) {}
  return {
    tipo: 'arquivo JSON',
    listar: () => dados,
    inserir: a => {
      if (dados.some(x => x.uuid === a.uuid)) return false;
      dados.push({ id: dados.length + 1, ...a, criado_em: new Date().toISOString() });
      fs.writeFileSync(arq + '.tmp', JSON.stringify(dados, null, 1));
      fs.renameSync(arq + '.tmp', arq);
      return true;
    }
  };
}
const banco = abrirBanco();

/* ---------- Servidor ---------- */
const json = (res, cod, obj) => {
  const b = JSON.stringify(obj);
  res.writeHead(cod, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(b) });
  res.end(b);
};

http.createServer((req, res) => {
  const rota = new URL(req.url, 'http://localhost').pathname;

  if (rota === '/api/agendamentos') {
    if (req.method === 'GET') return json(res, 200, banco.listar());
    if (req.method !== 'POST') return json(res, 405, { erro: 'método não permitido' });
    let corpo = '';
    req.on('data', c => { corpo += c; if (corpo.length > 1e4) req.destroy(); });
    req.on('end', () => {
      let d;
      try {
        d = JSON.parse(corpo);
        if (!CAMPOS.every(k => typeof d[k] === 'string' && d[k].trim())) throw 0;
      } catch (e) { return json(res, 400, { erro: 'dados inválidos' }); }
      const a = {};
      CAMPOS.forEach(k => { a[k] = d[k].trim(); });
      // uuid único: reenviar o mesmo agendamento não duplica
      const novo = banco.inserir(a);
      json(res, novo ? 201 : 200, { ok: true, novo });
    });
    return;
  }

  const arq = rota === '/' ? 'index.html' : rota.slice(1);
  if (req.method !== 'GET' || !ESTATICOS.has(arq)) { res.writeHead(404); return res.end('Não encontrado'); }
  fs.readFile(path.join(__dirname, arq), (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Não encontrado'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)], 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}).listen(PORT, HOST, () => {
  console.log(`Servidor em http://localhost:${PORT}  |  banco: ${banco.tipo}  |  Ctrl+C para parar`);
});
