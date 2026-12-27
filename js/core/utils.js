const categoryPresets = ['Japanese', 'Korean', 'Indonesian', 'Western'];

// HELPERS
function uid(prefix = 's') {
  if (window.crypto && crypto.randomUUID) return prefix + '_' + crypto.randomUUID().split('-')[0];
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function escHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function parseDuration(str) {
  if (!str) return 0;
  const m = String(str).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return 0;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}
function formatDuration(sec) {
  if (!sec || sec <= 0) return '';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function categoriesOf(values) {
  const labels = Array.isArray(values) ? values : typeof values === 'string' ? values.split(',') : [];
  const unique = new Map();
  for (const item of labels) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const name = item.trim();
    const key = name.toLowerCase();
    if (!unique.has(key)) unique.set(key, categoryPresets.find(p => p.toLowerCase() === key) || name);
  }
  return [...unique.values()];
}

export { categoryPresets, categoriesOf, escHtml, uid };
