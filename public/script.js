/* =============================================
   NEXAVOO AI — Frontend Script
   Firebase Auth + Firestore + OpenRouter chat
   File attachments, voice input, markdown, particles
   ============================================= */

'use strict';

// =============================================
// FIREBASE CONFIG & INIT
// =============================================
const firebaseConfig = {
  apiKey:            "AIzaSyBmnjmpXmxj_bUtvSN1QLHdxkXEAgTVPRI",
  authDomain:        "nexavo-ai-11f32.firebaseapp.com",
  projectId:         "nexavo-ai-11f32",
  storageBucket:     "nexavo-ai-11f32.firebasestorage.app",
  messagingSenderId: "828200424742",
  appId:             "1:828200424742:web:1a7dbded1f76667b13dde7",
  measurementId:     "G-ZWNEG1FTXY"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db   = firebase.firestore();

// ── Configure Firestore for offline persistence ──
// Use new cache API instead of deprecated enablePersistence
try {
  db.settings({ cacheSizeBytes: firebase.firestore.CACHE_SIZE_UNLIMITED });
} catch(e) {}
db.settings({ merge: true });
db.enablePersistence({ synchronizeTabs: true }).catch(() => {});

// ── DOM refs ──────────────────────────────────
const $  = id => document.getElementById(id);
const chatArea       = $('chatArea');
const heroEl         = $('hero');
const inputEl        = $('input');
const sendBtn        = $('sendBtn');
const micBtn         = $('micBtn');
const menuBtn        = $('menuBtn');
const sidebar        = $('sidebar');
const sidebarClose   = $('sidebarClose');
const newChatBtn     = $('newChatBtn');
const chatHistory    = $('chatHistory');
const voiceViz       = $('voiceViz');
const cursorGlow     = $('cursorGlow');
const statusDot      = $('statusDot');
const statusText     = $('statusText');
const appEl          = $('app');
const grainCanvas    = $('grainCanvas');
const particleCanvas = $('particleCanvas');

// ── State ─────────────────────────────────────
let currentUser    = null;
let sessions       = [];        // [{ id, title, updatedAt }]
let currentSession = null;      // { id, title, messages[] }
let isLoading      = false;
let sidebarOpen    = false;
let pendingFile    = null;      // { name, content }

// =============================================
// AUTH GUARD — redirect to login if not signed in
// =============================================
auth.onAuthStateChanged(user => {
  if (!user) {
window.location.replace('login.html');
    return;
  }
  currentUser = user;
  updateUserBadge(user);
  appBoot();
});

function updateUserBadge(user) {
  const badge = $('userBadge');
  if (!badge) return;
  badge.textContent = user.displayName || user.email || 'User';
}

async function signOut() {
  try {
    await auth.signOut();
  } catch (e) {
    console.error('Signout error: - script.js:85', e);
  }
  window.location.href = 'login.html';
}

// =============================================
// BOOT — called after auth confirmed
// =============================================
async function appBoot() {
  initGrain();
  initParticles();
  // Pre-warm the API connection so first message is faster
  fetch('/api/health').catch(() => {});
  initCursorGlow();
  initSidebar();
  initInput();
  initMic();
  initChips();
  initFileInput();
  checkServerHealth();

  await loadSessionsList();
  if (sessions.length === 0) {
    await newSession();
  } else {
    await loadSession(sessions[0].id);
  }
}

// =============================================
// SERVER HEALTH CHECK
// =============================================
async function checkServerHealth() {
  try {
    const res  = await fetch('/api/health');
    const data = await res.json();
    if (data.apiKeySet) {
      setStatus('ready', 'Ready');
    } else {
      setStatus('error', 'API key missing');
      console.warn('⚠ Server running but OPENROUTER_API_KEY is not set in .env - script.js:125');
    }
  } catch {
    setStatus('error', 'Server offline');
  }
}

// =============================================
// GRAIN TEXTURE
// =============================================
function initGrain() {
  const ctx = grainCanvas.getContext('2d');
  function resize() {
    grainCanvas.width  = innerWidth;
    grainCanvas.height = innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);
  let tick = 0;
  (function draw() {
    tick++;
    if (tick % 3 === 0) {
      const w   = grainCanvas.width;
      const h   = grainCanvas.height;
      const img = ctx.createImageData(w, h);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = (Math.random() * 255) | 0;
        img.data[i] = img.data[i+1] = img.data[i+2] = v;
        img.data[i+3] = 18;
      }
      ctx.putImageData(img, 0, 0);
    }
    requestAnimationFrame(draw);
  })();
}

// =============================================
// FLOATING PARTICLES
// =============================================
function initParticles() {
  const canvas = particleCanvas;
  const ctx    = canvas.getContext('2d');
  const N      = 38;
  const particles = [];

  function resize() {
    canvas.width  = innerWidth;
    canvas.height = innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  for (let i = 0; i < N; i++) {
    particles.push({
      x:   Math.random() * canvas.width,
      y:   Math.random() * canvas.height,
      r:   Math.random() * 1.2 + 0.3,
      vx:  (Math.random() - 0.5) * 0.2,
      vy:  (Math.random() - 0.5) * 0.2,
      o:   Math.random() * 0.4 + 0.1,
      hue: Math.random() > 0.5 ? 190 : 265,
    });
  }

  (function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0) p.x = canvas.width;
      if (p.x > canvas.width)  p.x = 0;
      if (p.y < 0) p.y = canvas.height;
      if (p.y > canvas.height) p.y = 0;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${p.hue},90%,75%,${p.o})`;
      ctx.fill();
    });
    requestAnimationFrame(draw);
  })();
}

// =============================================
// CURSOR GLOW
// =============================================
function initCursorGlow() {
  let tx = innerWidth / 2, ty = innerHeight / 2;
  let cx = tx, cy = ty;
  document.addEventListener('mousemove', e => { tx = e.clientX; ty = e.clientY; });
  (function lerp() {
    cx += (tx - cx) * 0.08;
    cy += (ty - cy) * 0.08;
    cursorGlow.style.left = cx + 'px';
    cursorGlow.style.top  = cy + 'px';
    requestAnimationFrame(lerp);
  })();
}

// =============================================
// FIRESTORE — SESSION MANAGEMENT
// =============================================
function userSessionsRef() {
  return db.collection('users').doc(currentUser.uid).collection('sessions');
}

async function loadSessionsList() {
  try {
    const snap = await userSessionsRef()
      .orderBy('updatedAt', 'desc')
      .limit(40)
      .get();
    sessions = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderHistoryList();
  } catch (e) {
    console.error('loadSessionsList error: - script.js:238', e);
    sessions = [];
  }
}

async function newSession() {
  // CRITICAL: Clear chat immediately so old messages dont flash
  chatArea.innerHTML = '';
  showHero();

  const ref  = userSessionsRef().doc();
  const sess = { title: 'New conversation', messages: [], updatedAt: Date.now() };
  
  // Set currentSession immediately so send() never hits null
  currentSession = { id: ref.id, ...sess };
  sessions.unshift({ id: ref.id, ...sess });
  renderHistoryList();

  try {
    await ref.set(sess);
  } catch (e) {
    console.warn('newSession Firestore write failed, using local session');
  }
}

async function loadSession(id) {
  try {
    const doc = await userSessionsRef().doc(id).get();
    if (!doc.exists) {
      await newSession();
      return;
    }
    currentSession = { id: doc.id, ...doc.data() };
  } catch (e) {
    console.error('loadSession error: - script.js:265', e);
    currentSession = { id, title: 'Session', messages: [], updatedAt: Date.now() };
  }

  // CRITICAL: Always clear chatArea first before rendering new session
  chatArea.innerHTML = '';
  showHero(); // reset to hero state first

  if (!currentSession.messages) currentSession.messages = [];

  if (currentSession.messages.length === 0) {
    showHero();
  } else {
    hideHero();
    currentSession.messages.forEach(m => {
      if (m && m.role && m.content) renderMessage(m.role, m.content, false);
    });
    scrollToBottom();
  }
  renderHistoryList();
}

async function saveCurrentSession() {
  if (!currentSession || !currentUser) return;
  try {
    await userSessionsRef().doc(currentSession.id).set({
      title:     currentSession.title,
      messages:  currentSession.messages,
      updatedAt: Date.now(),
    });
    // Update local cache
    const idx = sessions.findIndex(s => s.id === currentSession.id);
    if (idx !== -1) {
      sessions[idx].title     = currentSession.title;
      sessions[idx].updatedAt = Date.now();
    } else {
      sessions.unshift({ id: currentSession.id, title: currentSession.title, updatedAt: Date.now() });
    }
    sessions.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    renderHistoryList();
  } catch (e) {
    console.error('saveCurrentSession error: - script.js:300', e);
  }
}

function renderHistoryList() {
  chatHistory.innerHTML = '';
  sessions.forEach(s => {
    const el = document.createElement('div');
    el.className = 'history-item' + (currentSession && s.id === currentSession.id ? ' active' : '');
    el.textContent = s.title || 'Conversation';

    // Delete button
    const del = document.createElement('button');
    del.className = 'history-delete-btn';
    del.innerHTML = '×';
    del.title = 'Delete conversation';
    // Fix: use both click and touchend for mobile
    const doDelete = async e => {
      e.stopPropagation();
      e.preventDefault();
      await deleteSession(s.id);
    };
    del.addEventListener('click', doDelete);
    del.addEventListener('touchend', doDelete);
    el.appendChild(del);

    el.addEventListener('click', () => {
      sidebarToggle(false);
      loadSession(s.id);
    });
    chatHistory.appendChild(el);
  });
}

async function deleteSession(id) {
  try {
    await userSessionsRef().doc(id).delete();
  } catch (e) {
    console.error('deleteSession error: - script.js:334', e);
  }
  sessions = sessions.filter(s => s.id !== id);
  if (currentSession && currentSession.id === id) {
    if (sessions.length > 0) await loadSession(sessions[0].id);
    else await newSession();
  } else {
    renderHistoryList();
  }
}

// =============================================
// SIDEBAR
// =============================================
function initSidebar() {
  // Overlay for mobile close-on-tap
  const overlay = document.createElement('div');
  overlay.className = 'sidebar-overlay';
  document.body.appendChild(overlay);
  window._sidebarOverlay = overlay;

  menuBtn.addEventListener('click',      () => sidebarToggle(true));
  sidebarClose.addEventListener('click', () => sidebarToggle(false));
  overlay.addEventListener('click',      () => sidebarToggle(false));
  newChatBtn.addEventListener('click',   () => { sidebarToggle(false); newSession(); });

  const soBtn = $('signOutBtn');
  if (soBtn) soBtn.addEventListener('click', signOut);
}

function sidebarToggle(open) {
  sidebarOpen = open;
  sidebar.classList.toggle('open', open);
  appEl.classList.toggle('sidebar-open', open);
  window._sidebarOverlay.classList.toggle('visible', open);
}

// =============================================
// HERO / CHAT TOGGLE
// =============================================
function showHero() {
  heroEl.style.display  = 'flex';
  chatArea.style.display = 'none';
}
function hideHero() {
  heroEl.style.display   = 'none';
  chatArea.style.display = 'flex';
  chatArea.style.flexDirection = 'column';
  chatArea.style.overflowY     = 'auto';
}

// =============================================
// INPUT & SEND
// =============================================
function initInput() {
  inputEl.addEventListener('input', () => {
    inputEl.style.height = 'auto';
    inputEl.style.height = Math.min(inputEl.scrollHeight, 180) + 'px';
    updateSendBtn();
  });
  inputEl.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  });
  sendBtn.addEventListener('click', send);
}

function updateSendBtn() {
  const hasContent = inputEl.value.trim().length > 0 || !!pendingFile;
  sendBtn.classList.toggle('ready', hasContent);
}

async function send() {
  const text = inputEl.value.trim();
  if ((!text && !pendingFile) || isLoading) return;
  // Always ensure valid session
  if (!currentSession) {
    currentSession = {
      id: 'local-' + Date.now(),
      title: 'New conversation',
      messages: [],
      updatedAt: Date.now(),
      isLocal: true
    };
  }
  if (!currentSession.messages) {
    currentSession.messages = [];
  }

  // Build message content (with optional file)
  let messageContent = text;
  let displayContent = text;

  if (pendingFile) {
    const fileBlock = `\n\n[File: ${pendingFile.name}]\n${pendingFile.content}`;
    messageContent  = text
      ? text + fileBlock
      : `Please analyse this file:\n${fileBlock}`;
    displayContent  = text
      ? `${text}\n\n📎 ${pendingFile.name}`
      : `📎 ${pendingFile.name}`;
    clearPendingFile();
  }

  // Reset input
  inputEl.value = '';
  inputEl.style.height = 'auto';
  sendBtn.classList.remove('ready');

 // Hide hero and ensure chatArea is visible before rendering
  hideHero();
  // Force browser to acknowledge display change before appending messages
  void chatArea.offsetHeight;

  // Add to session
  currentSession.messages.push({ role: 'user', content: messageContent });
  if (currentSession.messages.length === 1) {
    currentSession.title = (text || 'New chat').slice(0, 48);
    const idx = sessions.findIndex(s => s.id === currentSession.id);
    if (idx !== -1) sessions[idx].title = currentSession.title;
  }
  currentSession.updatedAt = Date.now();

  // Render user bubble and save
  renderMessage('user', displayContent);
  saveCurrentSession(); // async, fire-and-forget

  setStatus('loading', 'Thinking…');
  isLoading = true;

  const typingRow = addTypingIndicator();
  let typingRemoved = false;

  try {
    const res = await fetch('/api/chat', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        message: messageContent,
history: currentSession.messages.slice(0, -1).map(m => ({
  role: m.role === 'ai' ? 'assistant' : m.role,
  content: m.content,
})),      }),
    });

    if (!typingRemoved) { typingRow.remove(); typingRemoved = true; }

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.reply || `HTTP ${res.status}`);
    }

    const data  = await res.json();
    const reply = data.reply || 'No response received.';

    renderMessage('ai', reply);
currentSession.messages.push({ role: 'ai', content: reply });
    currentSession.updatedAt = Date.now();
    saveCurrentSession();
    setStatus('ready', 'Ready');

  } catch (err) {
    if (!typingRemoved) { typingRow.remove(); typingRemoved = true; }
    
    console.error('[NEXAVOO] Chat fetch error: - script.js:490', err.message);
    const errMsg = err.message.startsWith('⚠')
      ? err.message
      : '⚠ Connection error. Make sure the server is running on port 3003.';
   renderMessage('ai', errMsg, true, true);
    setStatus('error', 'Error');
    setTimeout(() => setStatus('ready', 'Ready'), 4000);
  } finally {
    isLoading = false;
    scrollToBottom();
  }
}

// =============================================
// FILE ATTACHMENT — reads file content for AI
// =============================================
function initFileInput() {
  const fileInput = $('fileInput');
  fileInput.addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = ''; // reset so same file can be re-selected

    const MAX_SIZE = 1.5 * 1024 * 1024; // 1.5 MB
    if (file.size > MAX_SIZE) {
      showFileError('File too large. Max 1.5 MB.');
      return;
    }

    setStatus('loading', 'Reading file…');
    try {
      const content = await readFileContent(file);
      pendingFile = { name: file.name, content };
      showFilePreview(file.name, content);
      setStatus('ready', 'Ready');
      updateSendBtn();
    } catch (err) {
      console.error('File read error: - script.js:527', err);
      showFileError(`Could not read file: ${err.message}`);
      setStatus('ready', 'Ready');
    }
  });
}

function readFileContent(file) {
  return new Promise((resolve, reject) => {
    const name = file.name.toLowerCase();

    // ── Image files ────────────────────────────
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload  = () => resolve(
        `[Image attached: ${file.name} (${file.type}, ${(file.size/1024).toFixed(1)} KB)]\n` +
        `Note: Describe what you'd like to know about this image, as the server processes text only in this version.`
      );
      reader.onerror = () => reject(new Error('Image read failed'));
      reader.readAsDataURL(file);
      return;
    }

    // ── PDF files ──────────────────────────────
    if (file.type === 'application/pdf' || name.endsWith('.pdf')) {
      const reader = new FileReader();
      reader.onload  = () => {
        // Try to extract readable text from PDF (works for text-based PDFs)
        const raw = reader.result;
        // Extract printable ASCII from raw binary — imperfect but useful for text PDFs
        let text = '';
        for (let i = 0; i < Math.min(raw.length, 50000); i++) {
          const c = raw.charCodeAt(i);
          if ((c >= 32 && c <= 126) || c === 10 || c === 13) text += raw[i];
        }
        // Filter out PDF noise — keep lines with actual content
        const lines = text.split('\n')
          .map(l => l.trim())
          .filter(l => l.length > 3 && !/^[\d\s\(\)\[\]\/\.\,\-]+$/.test(l));
        const cleaned = lines.join('\n').slice(0, 8000);
        resolve(
          `[PDF: ${file.name} — ${(file.size/1024).toFixed(1)} KB]\n\n` +
          (cleaned.length > 50 ? cleaned : '[PDF appears to be image-based or encrypted — content not extractable. Please paste the text manually.]')
        );
      };
      reader.onerror = () => reject(new Error('PDF read failed'));
      reader.readAsBinaryString(file);
      return;
    }

    // ── Text-based files (code, csv, json, md, txt, etc.) ──
    const textExtensions = /\.(txt|md|csv|json|js|ts|jsx|tsx|py|html|htm|css|xml|yaml|yml|sh|bash|env|log|sql|rb|go|rs|java|c|cpp|h|php|swift|kt|dart|r|lua|toml|ini|cfg|conf)$/i;
    const isText =
      file.type.startsWith('text/') ||
      file.type === 'application/json' ||
      file.type === 'application/javascript' ||
      file.type === 'application/typescript' ||
      file.type === 'application/xml' ||
      file.type === '' ||
      textExtensions.test(name);

    if (isText) {
      const reader = new FileReader();
      reader.onload  = () => {
        let text = reader.result;
        if (text.length > 12000) {
          text = text.slice(0, 12000) + '\n\n[...truncated at 12,000 characters]';
        }
        resolve(text);
      };
      reader.onerror = () => reject(new Error('Text read failed'));
      reader.readAsText(file, 'UTF-8');
      return;
    }

    // ── Fallback for unsupported binary types ──
    resolve(
      `[Binary file: ${file.name}, type: ${file.type || 'unknown'}, ` +
      `size: ${(file.size/1024).toFixed(1)} KB. Content preview not available.]`
    );
  });
}

function showFilePreview(name, content) {
  clearFilePreview();
  const bar = document.createElement('div');
  bar.id        = 'filePreviewBar';
  bar.className = 'file-preview-bar';

  const icon = document.createElement('span');
  icon.className   = 'file-preview-icon';
  icon.textContent = getFileIcon(name);

  const info = document.createElement('div');
  info.className = 'file-preview-info';
  info.innerHTML = `
    <span class="file-preview-name">${escapeHtml(name)}</span>
    <span class="file-preview-size">${(content.length / 1024).toFixed(1)} KB read</span>
  `;

  const removeBtn = document.createElement('button');
  removeBtn.className   = 'file-preview-remove';
  removeBtn.innerHTML   = '×';
  removeBtn.title       = 'Remove file';
  removeBtn.addEventListener('click', () => {
    clearPendingFile();
    updateSendBtn();
  });

  bar.appendChild(icon);
  bar.appendChild(info);
  bar.appendChild(removeBtn);

  const wrapper  = document.querySelector('.input-wrapper');
  const inputBar = $('inputBar');
  wrapper.insertBefore(bar, inputBar);
}

function clearFilePreview() {
  const bar = $('filePreviewBar');
  if (bar) bar.remove();
}

function clearPendingFile() {
  pendingFile = null;
  clearFilePreview();
}

function showFileError(msg) {
  const bar = document.createElement('div');
  bar.className   = 'file-error-bar';
  bar.textContent = '⚠ ' + msg;
  const wrapper  = document.querySelector('.input-wrapper');
  const inputBar = $('inputBar');
  wrapper.insertBefore(bar, inputBar);
  setTimeout(() => bar.remove(), 4000);
}

function getFileIcon(name) {
  const ext = name.split('.').pop().toLowerCase();
  const map = {
    pdf: '📄', py: '🐍', js: '🟨', ts: '🔷', jsx: '⚛', tsx: '⚛',
    html: '🌐', htm: '🌐', css: '🎨', json: '📋', csv: '📊',
    md: '📝', txt: '📄', sh: '⚙', bash: '⚙',
    png: '🖼', jpg: '🖼', jpeg: '🖼', gif: '🖼', webp: '🖼', svg: '🖼',
    zip: '📦', rb: '💎', go: '🐹', rs: '🦀', java: '☕', cpp: '⚙',
    sql: '🗄', yaml: '📋', yml: '📋',
  };
  return map[ext] || '📎';
}

// =============================================
// RENDER MESSAGE
// =============================================
function renderMessage(role, content, animate = true, isError = false) {
  // Ensure chatArea is visible before appending
  if (chatArea.style.display === 'none' || chatArea.style.display === '') {
    hideHero();
  }
  const row    = createMsgRow(role);
  const bubble = row.querySelector('.msg-bubble');
  bubble.innerHTML = role === 'ai' ? renderMarkdown(content) : escapeHtml(content);
  if (isError) bubble.style.opacity = '0.7';
  if (role === 'ai') attachCodeCopyButtons(bubble);
  chatArea.appendChild(row);
  if (animate) {
    requestAnimationFrame(() => scrollToBottom());
  }
}

function createMsgRow(role) {
  const row = document.createElement('div');
  row.className = `msg-row ${role}`;

  if (role === 'ai') {
    const avatar = document.createElement('div');
    avatar.className = 'msg-avatar';
    const logoImg = document.createElement('img');
    logoImg.src       = 'logo.png';
    logoImg.alt       = 'NEXAVOO AI';
    logoImg.className = 'msg-avatar-logo';
    avatar.appendChild(logoImg);
    row.appendChild(avatar);
  }

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  row.appendChild(bubble);
  return row;
}

function addTypingIndicator() {
  const row = createMsgRow('ai');
  row.querySelector('.msg-bubble').innerHTML = `
    <div class="typing-indicator">
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
    </div>`;
  chatArea.appendChild(row);
  scrollToBottom();
  return row;
}

function scrollToBottom() {
  chatArea.scrollTop = chatArea.scrollHeight;
}

// =============================================
// MARKDOWN RENDERER
// =============================================
function renderMarkdown(md) {
  if (!md) return '';

  let html = escapeHtml(md);

  // Code blocks (``` ... ```)
  html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const label = lang || 'code';
    const encoded = encodeURIComponent(code.trim());
    return `<div class="code-block-wrapper">
      <div class="code-block-header">
        <span>${label}</span>
        <button class="copy-code-btn" data-code="${encoded}">Copy</button>
      </div>
      <pre><code class="lang-${label}">${code.trim()}</code></pre>
    </div>`;
  });

  // Inline code
  html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');

  // Headings
  html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
  html = html.replace(/^## (.+)$/gm,  '<h2>$1</h2>');
  html = html.replace(/^# (.+)$/gm,   '<h1>$1</h1>');

  // Horizontal rule
  html = html.replace(/^---$/gm, '<hr>');

  // Bold + italic
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  html = html.replace(/\*\*(.+?)\*\*/g,     '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g,         '<em>$1</em>');

  // Blockquote
  html = html.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');

  // Lists
  html = html.replace(/^[\*\-] (.+)$/gm, '<li>$1</li>');
  html = html.replace(/^(\d+)\. (.+)$/gm, '<li>$2</li>');

  // Links
  html = html.replace(/\[(.+?)\]\((.+?)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  // Paragraphs
  html = html.replace(/\n{2,}/g, '</p><p>');
  html = '<p>' + html + '</p>';

  // Clean up block elements inside <p>
  html = html
    .replace(/<p>\s*(<\/?(h[1-3]|ul|ol|li|pre|blockquote|hr|div)[^>]*>)\s*<\/p>/gi, '$1')
    .replace(/<p>\s*<\/p>/g, '');

  // Single line breaks
  html = html.replace(/\n/g, '<br>');

  return html;
}

function escapeHtml(str) {
  if (typeof str !== 'string') str = String(str);
  return str
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;')
    .replace(/'/g,  '&#39;');
}

function attachCodeCopyButtons(container) {
  container.querySelectorAll('.copy-code-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const code = decodeURIComponent(btn.dataset.code);
      navigator.clipboard.writeText(code).then(() => {
        btn.textContent = 'Copied!';
        btn.classList.add('copied');
        setTimeout(() => {
          btn.textContent = 'Copy';
          btn.classList.remove('copied');
        }, 2000);
      }).catch(() => {
        // Fallback for older browsers
        const ta = document.createElement('textarea');
        ta.value = code;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy'; }, 2000);
      });
    });
  });
}

// =============================================
// STATUS BAR
// =============================================
function setStatus(state, label) {
  statusDot.className  = 'status-dot' + (state !== 'ready' ? ` ${state}` : '');
  statusText.textContent = label;
}

// =============================================
// PROMPT CHIPS
// =============================================
function initChips() {
  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      inputEl.value = chip.dataset.prompt;
      inputEl.dispatchEvent(new Event('input'));
      inputEl.focus();
      send();
    });
  });
}

// =============================================
// VOICE / MIC INPUT (Web Speech API)
// =============================================
function initMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    micBtn.disabled      = true;
    micBtn.style.opacity = '0.3';
    micBtn.title         = 'Speech recognition not supported in this browser';
    return;
  }

  const recognition       = new SR();
  recognition.lang        = 'en-IN';
  recognition.continuous  = false;
  recognition.interimResults = true;
  let isRecording = false;

  // Randomise visualiser bar heights
  voiceViz.querySelectorAll('span').forEach(s =>
    s.style.setProperty('--h', Math.random().toString())
  );

  micBtn.addEventListener('click', () => {
    if (isRecording) recognition.stop();
    else             recognition.start();
  });

  recognition.onstart = () => {
    isRecording = true;
    micBtn.classList.add('recording');
    voiceViz.classList.add('active');
  };

  recognition.onresult = e => {
    const transcript = Array.from(e.results)
      .map(r => r[0].transcript)
      .join('');
    inputEl.value = transcript;
    inputEl.dispatchEvent(new Event('input'));
  };

  recognition.onend = () => {
    isRecording = false;
    micBtn.classList.remove('recording');
    voiceViz.classList.remove('active');
    if (inputEl.value.trim()) send();
  };

  recognition.onerror = e => {
    console.error('Mic error: - script.js:906', e.error);
    isRecording = false;
    micBtn.classList.remove('recording');
    voiceViz.classList.remove('active');
  };
}

// =============================================
// KEYBOARD SHORTCUTS
// =============================================
document.addEventListener('keydown', e => {
  // Cmd/Ctrl+K → new chat
  if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
    e.preventDefault();
    newSession();
  }
  // Escape → close sidebar
  if (e.key === 'Escape' && sidebarOpen) {
    sidebarToggle(false);
  }
});
