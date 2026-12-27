/* ── DOM refs (cached) ── */
const $ = (id) => document.getElementById(id);
const dom = {
  syncPill: $('sync-pill'), syncDot: $('sync-dot'), syncText: $('sync-text'),
  switcher: $('setlist-switcher'), switcherBtn: $('setlist-switcher-btn'),
  switcherName: $('setlist-switcher-name'), switcherCount: $('setlist-switcher-count'),
  switcherMenu: $('setlist-menu'),
  search: $('search-input'),
  sidebar: $('sidebar'), sidebarOverlay: $('sidebar-overlay'),
  menuToggle: $('menu-toggle'),
  menuTip: $('menu-tip'), menuTipClose: $('menu-tip-close'),
  songList: $('song-list'),
  activeSetlistLabel: $('active-setlist-label'),
  songsCount: $('songs-count'),
  btnAddSong: $('btn-add-song'),
  btnEditSetlist: $('btn-edit-setlist'),
  emptyAdd: $('empty-add'),
  emptySample: $('empty-sample'),
  trackHead: $('track-head'),
  uiArtist: $('ui-artist'), uiTitle: $('ui-title'),
  uiKey: $('ui-key'), uiBpm: $('ui-bpm'),
  pillBpm: $('pill-bpm'),
  uiTrans: $('ui-trans'),
  uiTabs: $('ui-tabs'), tabPanel: $('tab-panel'), emptyStage: $('empty-stage'),
  uiVideo: $('ui-video'), videoPanel: $('video-panel'),
  beatDot: $('beat-dot'),
  beatBar: $('beat-bar'),
  scrollProgress: $('scroll-progress'),
  scrollProgressFill: $('scroll-progress-fill'),
  btnTransUp: $('btn-trans-up'), btnTransDown: $('btn-trans-down'),
  btnScrollUp: $('btn-scroll-up'), btnScrollDown: $('btn-scroll-down'),
  btnScrollPlay: $('btn-scroll-play'),
  btnMetro: $('btn-metro'),
  btnMoreCtrls: $('btn-more-ctrls'),
  controlsSecondary: $('controls-secondary'),
  btnBpmDown: $('btn-bpm-down'), btnBpmUp: $('btn-bpm-up'),
  btnZoomDown: $('btn-zoom-down'), btnZoomUp: $('btn-zoom-up'),
  btnVideo: $('btn-video'), btnEdit: $('btn-edit'),
  btnShortcuts: $('btn-shortcuts'), btnShare: $('btn-share'),
  btnPrint: $('btn-print'),
  btnTheme: $('btn-theme'),
  printHeader: $('print-header'), printTitle: $('print-title'),
  printArtist: $('print-artist'), printMeta: $('print-meta'),
  /* Editor modal */
  editorModal: $('editor-modal'), editorTitle: $('editor-title'),
  editorClose: $('editor-close'), editorCancel: $('editor-cancel'),
  editorSave: $('editor-save'), editorDelete: $('editor-delete'),
  editId: $('edit-id'), editTitle: $('edit-title'), editArtist: $('edit-artist'),
  editKey: $('edit-key'), editBpm: $('edit-bpm'), editDuration: $('edit-duration'),
  editYt: $('edit-yt'), editContent: $('edit-content'),
  /* Setlist modal */
  setlistModal: $('setlist-modal'), setlistTitle: $('setlist-title'),
  setlistClose: $('setlist-close'), setlistCancel: $('setlist-cancel'),
  setlistSave: $('setlist-save'), setlistDelete: $('setlist-delete'),
  setlistId: $('setlist-id'), setlistName: $('setlist-name'),
  setlistPicker: $('setlist-picker'), setlistPickerHint: $('setlist-picker-hint'),
  /* Import modal */
  importModal: $('import-modal'), importTitle: $('import-title'),
  importClose: $('import-close'), importCancel: $('import-cancel'),
  importRun: $('import-run'), importExport: $('import-export'), importTemplate: $('import-template'),
  importDrop: $('import-drop'), importBrowse: $('import-browse'), importFile: $('import-file'),
  importDupes: $('import-dupes'), importTarget: $('import-target'),
  importNewSetlistField: $('import-newsetlist-field'), importNewSetlist: $('import-newsetlist'),
  importPreview: $('import-preview'), importSummary: $('import-summary'), importList: $('import-list'),
  btnImport: $('btn-import'),
  /* Shortcuts modal */
  shortcutsModal: $('shortcuts-modal'), shortcutsClose: $('shortcuts-close'),
  /* Toast */
  toastArea: $('toast-area'),
};

function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.textContent = msg;
  dom.toastArea.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}
// SYNC STATUS
function setStatus(online, text) {
  dom.syncPill.classList.toggle('online', !!online);
  dom.syncText.textContent = text;
}

/* Generic modal helpers */
function showModal(el) { el.classList.add('active'); }
function hideModal(el) { el.classList.remove('active'); }

export { $, dom, hideModal, setStatus, showModal, toast };
