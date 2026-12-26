// Simulated Firebase browser API for isolated Personal tests only.
const auth={currentUser:null};
export const getApps=()=>[], initializeApp=()=>({}), getFirestore=()=>({}), doc=(_,path,uid)=>uid;
export const indexedDBLocalPersistence={},browserLocalPersistence={},browserPopupRedirectResolver={};
export function initializeAuth(_,options){
  if(!options.persistence.includes(indexedDBLocalPersistence)) throw Error('Missing persistence');
  auth.currentUser=JSON.parse(localStorage.getItem('mockUser'));
  return auth;
}
let changed;
export function onAuthStateChanged(_,callback){
  changed=callback;
  queueMicrotask(()=>changed(auth.currentUser));
  window.addEventListener('storage', e=>{
    if(e.key==='mockUser') changed(auth.currentUser=JSON.parse(e.newValue));
  });
}
export const GoogleAuthProvider=class{};
export async function signInWithPopup(){
  auth.currentUser={uid:'demo',email:'demo@example.invalid'};
  localStorage.setItem('mockUser',JSON.stringify(auth.currentUser));
  changed(auth.currentUser);
  return {user:auth.currentUser};
}
export async function signOut(){localStorage.removeItem('mockUser');changed(auth.currentUser=null)}
export async function getDocFromServer(uid){
  const data=JSON.parse(localStorage.getItem('mockCloud.'+uid));
  return {exists:()=>!!data, data:()=>data,metadata:{}};
}
export function onSnapshot(){return ()=>{}}
export function serverTimestamp(){return null}
export async function runTransaction(db,fn){
  await fn({get:getDocFromServer,set:(uid,data)=>localStorage.setItem('mockCloud.'+uid,JSON.stringify(data))});
}
