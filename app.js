/* ============================================================
   TASKFLOW — MISSION CONTROL
   app.js — All application logic
   ============================================================ */

'use strict';

// ── State ──────────────────────────────────────────────────
const STORAGE_KEY = 'taskflow_tasks_v1';

let tasks = loadTasks();
let currentFilter = 'all';
let currentSort = 'created';
let searchQuery = '';
let editingId = null;
let selectedPriority = 'medium';

// ── Utility ────────────────────────────────────────────────
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function today() {
  return new Date().toISOString().split('T')[0];
}

function formatDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function isToday(dateStr) {
  return dateStr === today();
}

function isOverdue(dateStr) {
  if (!dateStr) return false;
  return dateStr < today();
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function loadTasks() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

const PRIO_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

// ── Clock ──────────────────────────────────────────────────
function updateClock() {
  const el = document.getElementById('live-clock');
  if (!el) return;
  const now = new Date();
  el.textContent = now.toTimeString().slice(0, 8);
}
setInterval(updateClock, 1000);
updateClock();

// ── Stats ──────────────────────────────────────────────────
function updateStats() {
  const total = tasks.length;
  const done = tasks.filter(t => t.completed).length;
  const pending = total - done;

  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-pending').textContent = pending;
  document.getElementById('stat-done').textContent = done;

  // Progress ring
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  const circumference = 251.2;
  const offset = circumference - (pct / 100) * circumference;
  document.getElementById('ring-fill').style.strokeDashoffset = offset;
  document.getElementById('ring-pct').textContent = pct + '%';
}

// ── Filter & Sort ──────────────────────────────────────────
function getFilteredTasks() {
  let filtered = [...tasks];

  // Search
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter(t =>
      t.title.toLowerCase().includes(q) ||
      (t.desc || '').toLowerCase().includes(q) ||
      (t.category || '').toLowerCase().includes(q)
    );
  }

  // Filter
  switch (currentFilter) {
    case 'today':
      filtered = filtered.filter(t => isToday(t.due));
      break;
    case 'pending':
      filtered = filtered.filter(t => !t.completed);
      break;
    case 'completed':
      filtered = filtered.filter(t => t.completed);
      break;
    case 'overdue':
      filtered = filtered.filter(t => isOverdue(t.due) && !t.completed);
      break;
    case 'critical':
    case 'high':
    case 'medium':
    case 'low':
      filtered = filtered.filter(t => t.priority === currentFilter);
      break;
  }

  // Sort
  filtered.sort((a, b) => {
    switch (currentSort) {
      case 'duedate':
        if (!a.due && !b.due) return 0;
        if (!a.due) return 1;
        if (!b.due) return -1;
        return a.due.localeCompare(b.due);
      case 'priority':
        return PRIO_ORDER[a.priority] - PRIO_ORDER[b.priority];
      case 'name':
        return a.title.localeCompare(b.title);
      default: // created
        return b.createdAt - a.createdAt;
    }
  });

  return filtered;
}

// ── Render Tasks ───────────────────────────────────────────
function renderTasks() {
  const list = document.getElementById('task-list');
  const empty = document.getElementById('empty-state');
  const filtered = getFilteredTasks();

  // Remove existing cards (not the empty state)
  const existing = list.querySelectorAll('.task-card');
  existing.forEach(el => el.remove());

  if (filtered.length === 0) {
    empty.style.display = 'flex';
  } else {
    empty.style.display = 'none';
    filtered.forEach(task => {
      list.appendChild(createTaskCard(task));
    });
  }

  updateStats();
}

function createTaskCard(task) {
  const card = document.createElement('div');
  card.className = `task-card prio-${task.priority}${task.completed ? ' completed' : ''}${isOverdue(task.due) && !task.completed ? ' overdue' : ''}`;
  card.dataset.id = task.id;

  const checkmark = task.completed ? '✓' : '';
  const badgeClass = `badge-${task.priority}`;
  const prioText = task.priority.toUpperCase();

  let metaHTML = '';
  if (task.due) {
    const overdueMark = isOverdue(task.due) && !task.completed;
    metaHTML += `
      <span class="task-meta-item ${overdueMark ? 'overdue-text' : ''}">
        <span class="meta-icon">${overdueMark ? '⚠' : '📅'}</span>
        ${overdueMark ? 'OVERDUE · ' : ''}${formatDate(task.due)}
      </span>`;
  }
  if (isToday(task.due) && !task.completed) {
    metaHTML += `<span class="task-meta-item" style="color:var(--yellow)"><span class="meta-icon">◉</span> TODAY</span>`;
  }
  if (task.category) {
    metaHTML += `<span class="task-cat-tag">${escapeHtml(task.category)}</span>`;
  }

  card.innerHTML = `
    <button class="task-check" title="Toggle complete">${checkmark}</button>
    <div class="task-content">
      <div class="task-title-row">
        <span class="task-title">${escapeHtml(task.title)}</span>
        <span class="task-prio-badge ${badgeClass}">${prioText}</span>
      </div>
      ${task.desc ? `<div class="task-desc">${escapeHtml(task.desc)}</div>` : ''}
      <div class="task-meta">${metaHTML}</div>
    </div>
    <div class="task-actions">
      <button class="action-btn edit-btn" title="Edit">✎</button>
      <button class="action-btn delete-btn" title="Delete">✕</button>
    </div>
  `;

  // Event listeners
  card.querySelector('.task-check').addEventListener('click', () => toggleComplete(task.id));
  card.querySelector('.edit-btn').addEventListener('click', () => openEditModal(task.id));
  card.querySelector('.delete-btn').addEventListener('click', () => deleteTask(task.id));

  return card;
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

// ── Task Operations ────────────────────────────────────────
function toggleComplete(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.completed = !task.completed;
  saveTasks();
  renderTasks();
  showToast(task.completed ? '✓ TASK COMPLETED' : '◌ TASK REOPENED');
}

function deleteTask(id) {
  const idx = tasks.findIndex(t => t.id === id);
  if (idx === -1) return;

  // Animate out
  const card = document.querySelector(`.task-card[data-id="${id}"]`);
  if (card) {
    card.style.transition = 'all 0.2s ease';
    card.style.opacity = '0';
    card.style.transform = 'translateX(20px)';
    setTimeout(() => {
      tasks.splice(idx, 1);
      saveTasks();
      renderTasks();
    }, 200);
  } else {
    tasks.splice(idx, 1);
    saveTasks();
    renderTasks();
  }
  showToast('✕ TASK DELETED');
}

function saveTask() {
  const title = document.getElementById('task-title').value.trim();
  if (!title) {
    document.getElementById('task-title').style.borderColor = 'var(--red)';
    document.getElementById('task-title').focus();
    setTimeout(() => {
      document.getElementById('task-title').style.borderColor = '';
    }, 1500);
    return;
  }

  const taskData = {
    title,
    desc: document.getElementById('task-desc').value.trim(),
    priority: selectedPriority,
    due: document.getElementById('task-due').value || null,
    category: document.getElementById('task-cat').value.trim() || null,
  };

  if (editingId) {
    const task = tasks.find(t => t.id === editingId);
    if (task) Object.assign(task, taskData);
    showToast('✎ TASK UPDATED');
  } else {
    tasks.push({
      id: uid(),
      ...taskData,
      completed: false,
      createdAt: Date.now(),
    });
    showToast('+ TASK DEPLOYED');
  }

  saveTasks();
  closeModal();
  renderTasks();
}

// ── Modal ──────────────────────────────────────────────────
function openAddModal() {
  editingId = null;
  selectedPriority = 'medium';
  document.getElementById('modal-title').textContent = '// NEW TASK';
  document.getElementById('save-btn').textContent = 'DEPLOY TASK';
  document.getElementById('task-title').value = '';
  document.getElementById('task-desc').value = '';
  document.getElementById('task-due').value = '';
  document.getElementById('task-cat').value = '';
  updatePrioButtons('medium');
  showModal();
  setTimeout(() => document.getElementById('task-title').focus(), 250);
}

function openEditModal(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  editingId = id;
  selectedPriority = task.priority;
  document.getElementById('modal-title').textContent = '// EDIT TASK';
  document.getElementById('save-btn').textContent = 'UPDATE TASK';
  document.getElementById('task-title').value = task.title;
  document.getElementById('task-desc').value = task.desc || '';
  document.getElementById('task-due').value = task.due || '';
  document.getElementById('task-cat').value = task.category || '';
  updatePrioButtons(task.priority);
  showModal();
}

function showModal() {
  document.getElementById('modal-overlay').classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('active');
  document.body.style.overflow = '';
  editingId = null;
}

function updatePrioButtons(prio) {
  document.querySelectorAll('.prio-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.prio === prio);
  });
}

// ── Toast ──────────────────────────────────────────────────
let toastTimer = null;
function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

// ── Event Listeners ────────────────────────────────────────
document.getElementById('open-modal-btn').addEventListener('click', openAddModal);
document.getElementById('modal-close').addEventListener('click', closeModal);
document.getElementById('cancel-btn').addEventListener('click', closeModal);
document.getElementById('save-btn').addEventListener('click', saveTask);

// Close modal on overlay click
document.getElementById('modal-overlay').addEventListener('click', e => {
  if (e.target === document.getElementById('modal-overlay')) closeModal();
});

// Keyboard: Enter to save, Escape to close
document.addEventListener('keydown', e => {
  const overlay = document.getElementById('modal-overlay');
  if (!overlay.classList.contains('active')) return;
  if (e.key === 'Escape') closeModal();
  if (e.key === 'Enter' && !e.shiftKey && document.activeElement.tagName !== 'TEXTAREA') {
    e.preventDefault();
    saveTask();
  }
});

// Priority buttons
document.querySelectorAll('.prio-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    selectedPriority = btn.dataset.prio;
    updatePrioButtons(selectedPriority);
  });
});

// Filter buttons
document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderTasks();
  });
});

// Sort
document.getElementById('sort-select').addEventListener('change', e => {
  currentSort = e.target.value;
  renderTasks();
});

// Search
document.getElementById('search-input').addEventListener('input', e => {
  searchQuery = e.target.value;
  renderTasks();
});

// ── Init ───────────────────────────────────────────────────
(function init() {
  // Seed demo tasks if empty
  if (tasks.length === 0) {
    const demo = [
      { title: 'Review project proposal', desc: 'Check all sections and add feedback before the deadline.', priority: 'critical', due: today(), category: 'Work', completed: false },
      { title: 'Set up CI/CD pipeline', desc: 'Configure GitHub Actions for automated deployment.', priority: 'high', due: null, category: 'Dev', completed: false },
      { title: 'Weekly team sync', desc: '', priority: 'medium', due: today(), category: 'Work', completed: true },
      { title: 'Update dependencies', desc: 'Run npm audit and fix vulnerabilities.', priority: 'low', due: null, category: 'Dev', completed: false },
      {
        title: 'Write documentation',
        desc: 'API docs for the new endpoints.',
        priority: 'high',
        due: new Date(Date.now() - 86400000 * 2).toISOString().split('T')[0], // 2 days ago
        category: 'Dev',
        completed: false
      },
    ];
    demo.forEach(d => {
      tasks.push({ id: uid(), ...d, createdAt: Date.now() });
    });
    saveTasks();
  }

  renderTasks();
})();
