/* MineCAD prototype device vault. Stores ONLY a non-extractable PBKDF2
   CryptoKey, not a password string or plaintext data. Origin/browser scoped.
   This is remembered unlock, NOT user authentication or hardware binding. */
globalThis.MineCADDeviceVault=(()=>{
 const DB='MineCAD.DeviceVault.v1',STORE='credentials',ID='mcd-pbkdf2-v1';
 function isCredential(k){
  return !!k&&Object.prototype.toString.call(k)==='[object CryptoKey]'&&
   k.type==='secret'&&k.extractable===false&&k.algorithm?.name==='PBKDF2'&&
   k.usages.length===1&&k.usages[0]==='deriveKey';
 }
 async function importPassword(password){
  if(typeof password!=='string'||password.length<12)throw Error('Introduce la contraseña de MCD (12 caracteres como mínimo).');
  if(!globalThis.crypto?.subtle)throw Error('Web Crypto no está disponible. Usa HTTPS o localhost.');
  const raw=new TextEncoder().encode(password);
  try{
   const key=await crypto.subtle.importKey('raw',raw,'PBKDF2',false,['deriveKey']);
   if(!isCredential(key))throw Error('No se pudo crear la credencial no exportable.');
   return key;
  }finally{raw.fill(0)}
 }
 function open(){
  return new Promise((resolve,reject)=>{
   let req;
   try{if(!globalThis.indexedDB)throw Error('IndexedDB no disponible.');req=indexedDB.open(DB,1)}
   catch(e){reject(e);return}
   req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE)};
   req.onerror=()=>reject(req.error||Error('No se pudo abrir IndexedDB.'));
   req.onblocked=()=>reject(Error('IndexedDB está bloqueada por otra pestaña.'));
   req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();resolve(db)};
  })
 }
 async function transaction(mode,action){
  const db=await open();
  try{return await new Promise((resolve,reject)=>{
   let tx,req,value;
   try{
    tx=db.transaction(STORE,mode);req=action(tx.objectStore(STORE));
    req.onsuccess=()=>{value=req.result};
    req.onerror=()=>reject(req.error||Error('No se pudo completar la operación de IndexedDB.'));
    tx.oncomplete=()=>resolve(value);
    tx.onabort=()=>reject(tx.error||Error('Operación IndexedDB cancelada.'));
    tx.onerror=()=>reject(tx.error||Error('Error de IndexedDB.'));
   }catch(e){try{tx?.abort()}catch{}reject(e)}
  })}finally{db.close()}
 }
 async function restore(){
  const record=await transaction('readonly',s=>s.get(ID));
  if(record===undefined)return null;
  if(record?.version!==1||!isCredential(record.key))throw Error('Credencial recordada inválida. Olvida el dispositivo y vuelve a desbloquear.');
  return record.key;
 }
 async function remember(key){
  if(!isCredential(key))throw Error('No se puede almacenar una credencial exportable o inválida.');
  await transaction('readwrite',s=>s.put({version:1,key},ID));
  // Read after commit; some browsers/contexts do not support storing CryptoKey.
  const saved=await restore();
  if(!isCredential(saved))throw Error('La credencial no persistió.');
  return saved;
 }
 async function forget(){
  await transaction('readwrite',s=>s.delete(ID));
  const left=await transaction('readonly',s=>s.get(ID));
  if(left!==undefined)throw Error('No se confirmó la eliminación de la credencial.');
 }
 return {isCredential,importPassword,restore,remember,forget};
})();

export default globalThis.MineCADDeviceVault;
