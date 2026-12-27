import { canDraft, connectRecovery, setIdentity, hasDraft } from './band-drafts.js';
import { firebaseConfig } from '../core/config.js';
import { $, setStatus, toast } from '../core/dom.js';
import { libraryEvents, personal, state } from '../core/state.js';

export const canEdit = () => personal || state.bandWritable === true;
export function requireEditor() {
  if (canEdit()) return true;
  toast('Band is read-only. Connect and sign in as an invited editor.', 'warn');
  return false;
}

// Match the verified Google address used by the RTDB rules. Commas cannot
// occur in an accepted address, so encoding dots never aliases two accounts.
function addressKey(address) {
  const email = address.trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return null;
  return email.replaceAll('.', ',');
}

export async function connectBand(onSongs, onLists, cache) {
  if (personal) return;
  const dialog = $('band-access');
  const login = $('band-login');
  const status = $('band-status');
  const message = text => { $('band-message').textContent = text; };
  let user, role, stopRole, stopList, pending = 0;
  let connected = false, songsReady = false, listsReady = false;
  const ready = () => connected && songsReady && listsReady;
  status.hidden = false;
  status.onclick = () => dialog.showModal();
  $('band-close').onclick = () => dialog.close();

  function paint() {
    const writable = ready() && (role === 'owner' || role === 'editor');
    const label = !writable ? (canDraft() ? 'Offline edits' : 'Read only') : role === 'owner' ? 'Owner' : 'Editor';
    status.textContent = 'Band · ' + label + '  ›';
    $('band-account').textContent = user ? user.email + ' · ' + label : 'Public viewing · No sign-in needed';
    login.textContent = user ? 'Sign out of Band' : 'Sign in with Google';
    login.disabled = !user && !connected;
    $('band-manage').hidden = role !== 'owner' || !writable;
    if (!ready() && canDraft()) message('Offline · Save edits to existing songs here. Sync requires your verified Band account.');
    else if (!ready()) message('Band editing requires a connection. Cached songs are still available.');
    else if (!user) message('Only the owner and invited Google accounts can edit these public charts.');
    else if (!role) message('This account can view Band. Ask the owner for editor access.');
    else message('Band changes are public. Your Personal library stays separate.');
    $('empty-hint').textContent = writable ? 'Add the first public Band chart.' : 'No Band charts available yet. You can create songs in Personal.';
    if ($('band-review').hidden) setStatus(ready() && !pending, !connected ? 'OFFLINE' : !ready() ? 'LOADING' : pending ? 'SAVING' : 'LIVE SYNC');
    document.body.classList.toggle('band-readonly', !writable);
    if (state.bandWritable !== writable) {
      state.bandWritable = writable;
      libraryEvents.dispatchEvent(new Event('library-change'));
    }
    connectRecovery(user?.uid,writable ? writeEdit : null);
  }
  libraryEvents.addEventListener('draft-status',paint);
  paint();
  const base = 'https://www.gstatic.com/firebasejs/11.10.0/firebase-';
  const [core, authSdk, sdk] = await Promise.all(['app','auth','database'].map(name=>import(base+name+'.js')));
  const app = core.initializeApp(firebaseConfig,'band');
  const auth = authSdk.initializeAuth(app, {
    persistence:[authSdk.indexedDBLocalPersistence,authSdk.browserLocalPersistence],
    popupRedirectResolver:authSdk.browserPopupRedirectResolver
  });
  const database = sdk.getDatabase(app);
  const ref = path => sdk.ref(database,path);
  function writeEdit(id, update) {
    if (!state.bandWritable || !user || user.uid !== auth.currentUser?.uid) throw new Error('Session changed');
    const identity = user.uid;
    return sdk.runTransaction(ref('setlist/'+id), current => {
      if (identity !== auth.currentUser?.uid || !state.bandWritable) return;
      return update(current);
    }, {applyLocally:false});
  }
  const listen = (path,receive,failed) => sdk.onValue(ref(path),snap=>receive(snap.val()),failed);

  login.onclick = async () => {
    login.disabled = true;
    try {
      if (user) await authSdk.signOut(auth);
      else await authSdk.signInWithPopup(auth,new authSdk.GoogleAuthProvider());
    } catch {
      message('Could not complete sign-in or sign-out. Check pop-ups and try again.');
    } finally { login.disabled = !user && !connected; }
  };

  function showEditors(roles) {
    const list = $('band-editors');
    list.replaceChildren();
    for (const [key, value] of Object.entries(roles || {})) {
      if (value !== 'editor') continue;
      const email = key.replaceAll(',', '.');
      const row = document.createElement('li');
      const remove = document.createElement('button');
      remove.className = 'btn-ghost';
      remove.textContent = 'Remove';
      remove.onclick = async () => {
        if (!ready() || role !== 'owner' || !confirm('Remove editor access for ' + email + '?')) return;
        try { await sdk.remove(ref('bandRoles/'+key)); message('Editor access removed.'); }
        catch { message('Could not remove editor.'); }
      };
      row.append(email,remove);
      list.append(row);
    }
  }
  $('band-invite').onsubmit = async event => {
    event.preventDefault();
    const field = $('band-email');
    const key = addressKey(field.value);
    if (!key || key === addressKey(user?.email || '')) return message('Enter another valid Google email.');
    if (!ready() || role !== 'owner') return;
    try {
      await sdk.set(ref('bandRoles/'+key),'editor');
      field.value = '';
      message('Editor added. Ask them to sign in to Band with that Google account.');
    } catch { message('Could not grant access.'); }
  };

  authSdk.onAuthStateChanged(auth, account => {
    stopRole?.(); stopList?.();
    showEditors(null);
    $('band-email').value = '';
    role = null;
    user = account;
    setIdentity(user?.uid,null);
    paint();
    const key = addressKey(account?.email || '');
    if (!key || !account.emailVerified) return;
    stopRole = listen('bandRoles/'+key, value => {
      if (user !== account) return;
      role = value;
      setIdentity(user.uid,role === 'owner' || role === 'editor');
      paint();
      if (role === 'owner') {
        stopList?.();
        stopList = listen('bandRoles', roles => { if (user === account && role === 'owner') showEditors(roles); },
          () => { showEditors(null); message('Could not load editors.'); });
      }
    }, () => { if (user === account) { role = null; setIdentity(user.uid,false); paint(); } });
  });

  // Never treat optimistic local events as a confirmed Band save.
  state.db = {
    async write(changes, success) {
      if (!requireEditor()) return false;
      if (Object.keys(changes).some(path=>path.startsWith('setlist/') && hasDraft(path.slice(8)))) {
        toast('Sync or resolve this song’s pending edit first.', 'warn');
        return false;
      }
      pending++;
      paint();
      try {
        await sdk.update(ref('/'),changes);
        if (success) toast(success,'ok');
        return true;
      } catch {
        toast('Band change not saved. Check editor access and connection.', 'err');
        return false;
      } finally {
        pending--;
        if (!pending && ready()) cache();
        paint();
      }
    }
  };
  listen('.info/connected', value => { connected = value === true; paint(); });
  listen('setlist', data => {
    onSongs(data);
    songsReady = true;
    if (!pending && listsReady) cache();
    paint();
  }, () => { songsReady = false; paint(); setStatus(false,'SYNC ERROR'); });
  listen('setlists', data => {
    onLists(data);
    listsReady = true;
    if (!pending && songsReady) cache();
    paint();
  }, () => { listsReady = false; paint(); setStatus(false,'SYNC ERROR'); });
}
