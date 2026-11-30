require('dotenv').config();
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Server } = require('socket.io');

const usersPath = path.join(__dirname, 'users.json');
if (!fs.existsSync(usersPath)) {
  throw new Error('users.json is missing. Create it with: npm run create-users');
}
const users = JSON.parse(fs.readFileSync(usersPath, 'utf8'));
if (!users || typeof users !== 'object' || Array.isArray(users) || Object.keys(users).length !== 2) {
  throw new Error('users.json must contain exactly two user accounts.');
}
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error('SESSION_SECRET must be set to a random value of at least 32 characters in .env');
}
const PORT = Number(process.env.PORT || 3000);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error('PORT must be a valid TCP port.');
}

const app = express();
app.set('trust proxy', 1); // we sit behind tailscale serve (HTTPS)
const server = http.createServer(app);
const sess = session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: true, maxAge: 1000 * 60 * 60 * 12 }
});
app.use(helmet({ contentSecurityPolicy: false }));
app.use(sess);
app.use(express.urlencoded({ extended: false }));

const io = new Server(server);
io.engine.use(sess);
io.use((socket, next) => {
  socket.request.session && socket.request.session.user ? next() : next(new Error('unauthorized'));
});

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5 });
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public/login.html')));
app.post('/login', loginLimiter, async (req, res) => {
  const { id, pass } = req.body;
  const hash = users[id];
  if (hash && await bcrypt.compare(pass || '', hash)) {
    req.session.user = id;
    return res.redirect('/');
  }
  res.status(401).send('Wrong ID or password. <a href="/login">Try again</a>');
});
app.post('/logout', (req, res) => req.session.destroy(() => res.redirect('/login')));

app.use((req, res, next) => (req.session.user ? next() : res.redirect('/login')));
app.use(express.static(path.join(__dirname, 'public')));

const multer = require('multer');
const { spawn } = require('child_process');
const MOVIES = path.join(__dirname, 'movies');
const TMP = path.join(__dirname, 'uploads-tmp');
fs.mkdirSync(MOVIES, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });
const listMovies = () => fs.readdirSync(MOVIES).filter(f => /\.(mp4|webm)$/i.test(f)).sort();
const announce = () => io.emit('library', listMovies());
app.get('/api/movies', (req, res) => res.json(listMovies()));

app.get('/movie/:name', (req, res) => {
  const file = path.join(MOVIES, path.basename(req.params.name));
  if (!fs.existsSync(file)) return res.sendStatus(404);
  const size = fs.statSync(file).size;
  const type = file.toLowerCase().endsWith('.webm') ? 'video/webm' : 'video/mp4';
  const range = req.headers.range;
  if (!range) {
    res.writeHead(200, { 'Content-Length': size, 'Content-Type': type });
    return fs.createReadStream(file).pipe(res);
  }
  const [a, b] = range.replace('bytes=', '').split('-');
  const start = parseInt(a, 10);
  const end = b ? parseInt(b, 10) : size - 1;
  res.writeHead(206, {
    'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
    'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1,
    'Content-Type': type
  });
  fs.createReadStream(file, { start, end }).pipe(res);
});

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, TMP),
    filename: (req, file, cb) => cb(null, Date.now() + '-' + Math.random().toString(36).slice(2) + path.extname(file.originalname).toLowerCase())
  }),
  limits: { fileSize: 20 * 1024 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /\.(mp4|webm|mkv|avi|mov)$/i.test(file.originalname))
});
const runFfmpeg = (args) => new Promise((resolve) => {
  const p = spawn('ffmpeg', args, { stdio: 'ignore' });
  p.on('error', () => resolve(1));
  p.on('close', resolve);
});
app.post('/api/upload', upload.single('movie'), (req, res) => {
  if (!req.file) return res.status(400).send('Only mp4, webm, mkv, avi, mov files are allowed.');
  const clean = path.basename(req.file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
  const base = clean.replace(/\.[^.]+$/, '');
  const tmpFile = req.file.path;
  if (/\.(mp4|webm)$/i.test(clean)) {
    fs.renameSync(tmpFile, path.join(MOVIES, clean));
    announce();
    return res.send('Uploaded. Ready to play.');
  }
  res.send('Uploaded. Converting to MP4, it will appear in the list when done.');
  io.emit('notice', 'Converting ' + clean + ' ...');
  const out = path.join(MOVIES, base + '.mp4');
  const tmpOut = path.join(TMP, base + '-' + Date.now() + '.converting.mp4');
  (async () => {
    let code = await runFfmpeg(['-y', '-i', tmpFile, '-c:v', 'copy', '-c:a', 'aac', '-movflags', '+faststart', tmpOut]);
    if (code !== 0) code = await runFfmpeg(['-y', '-i', tmpFile, '-c:v', 'libx264', '-c:a', 'aac', '-movflags', '+faststart', tmpOut]);
    if (code === 0) {
      fs.renameSync(tmpOut, out);
      io.emit('notice', 'Ready: ' + base + '.mp4');
      announce();
    } else {
      try { fs.unlinkSync(tmpOut); } catch (e) {}
      io.emit('notice', 'Conversion failed: ' + clean);
    }
    try { fs.unlinkSync(tmpFile); } catch (e) {}
  })();
});
app.get('/api/me', (req, res) => res.json({ id: req.session.user }));

io.on('connection', (socket) => {
  const me = socket.request.session.user;
  console.log('connected:', me);
  socket.emit('me', me);
  socket.on('signal', (data) => socket.broadcast.emit('signal', { from: me, data }));
  socket.on('disconnect', () => socket.broadcast.emit('signal', { from: me, data: { t: 'leave' } }));
  socket.on('chat', (msg) => {
    msg = String(msg).slice(0, 500);
    if (msg.trim()) socket.broadcast.emit('chat', { from: me, msg });
  });
  socket.on('player', (d) => {
    if (!d || !['load', 'play', 'pause', 'seek'].includes(d.action)) return;
    socket.broadcast.emit('player', {
      action: d.action,
      time: Number(d.time) || 0,
      name: typeof d.name === 'string' ? path.basename(d.name) : undefined
    });
  });
});
server.listen(PORT, '127.0.0.1', () => console.log('Running on 127.0.0.1:' + PORT));
