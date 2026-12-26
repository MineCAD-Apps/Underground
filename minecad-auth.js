import vault from './minecad-vault.js';
import { MineCADCore } from './minecad-core.js';

// The credential is scoped to the browser/origin, not to a user or hardware.
const LOCK = 'minecad-mcd-locked-v1';
let key = null, confirmed = false, remembered = false, locked = false, generation = 0, pending = null, channel, button, dialog;
try { locked = sessionStorage.getItem(LOCK) === '1'; } catch {}
const status = () => locked ? 'Bloqueado · Desbloquear MCD' : remembered ? 'MCD · Olvidar dispositivo' : key ? 'MCD · Cerrar sesión' : 'MCD · Credenciales';
function render(){if(button){button.textContent=status();button.title=status();}}
const ready = (async()=>{
  if(locked)return;
  try { const saved=await vault.restore();if(!locked&&saved){key=saved;remembered=true;} } catch {}
  render();
})();
function lockLocal(){
  ++generation;key=null;confirmed=false;remembered=false;locked=true;
  try{sessionStorage.setItem(LOCK,'1')}catch{}
  if(dialog?.open)dialog.close('cancel');
  render();
}
function reload(){location.reload();}
if(typeof window!=='undefined'){
  try{channel=new BroadcastChannel('minecad-mcd-v1');channel.onmessage=e=>{if(e.data==='forget'){lockLocal();reload();}};}catch{}
}
function lockedError(){return Error('Contenido MCD bloqueado. Usa el botón MCD para desbloquear.');}
function sharedSession(){
  try{const top=window.top;if(top!==window&&top.location.origin===location.origin&&top.MineCADSession?.version===1)return top.MineCADSession;}catch{}
  return null;
}
function makeDialog(){
  if(dialog)return dialog;
  dialog=document.createElement('dialog');dialog.className='mcd-dialog';
  dialog.innerHTML='<form method="dialog"><h2>Desbloquear MineCAD</h2><p>Introduce la contraseña con la que se cifraron los archivos MCD.</p><label>Contraseña<input name="password" type="password" minlength="12" autocomplete="off" required></label><label class="mcd-choice"><input name="remember" type="checkbox"> Recordar este dispositivo</label><p class="mcd-note">Solo en equipos de confianza. Si no marcas esta opción, la clave se conserva únicamente en esta página.</p><p class="mcd-error" role="alert"></p><div class="mcd-actions"><button value="cancel" formnovalidate>Cancelar</button><button value="unlock">Desbloquear</button></div></form>';
  document.body.append(dialog);return dialog;
}
async function ask(message=''){
  if(!globalThis.crypto?.subtle)throw Error('Web Crypto no disponible. Usa HTTPS o localhost.');
  const d=makeDialog(),f=d.querySelector('form');
  f.elements.password.value='';f.elements.remember.checked=remembered;d.querySelector('.mcd-error').textContent=message;
  return new Promise(resolve=>{
    d.addEventListener('close',()=>{const password=f.elements.password.value;f.elements.password.value='';resolve(d.returnValue==='unlock'?{password,remember:f.elements.remember.checked}:null);},{once:true});
    d.returnValue='cancel';d.showModal();f.elements.password.focus();
  });
}
async function establish(bytes){
  const epoch=generation;
  let message='';
  if(key){
    try{const result=await MineCADCore.unpack(bytes,key,{validate:false});if(epoch!==generation)throw lockedError();confirmed=true;return result;}
    catch(e){if(e.code!=='MCD_AUTH')throw e;message='La credencial recordada no autenticó este archivo. Revisa la contraseña.';}
  }
  while(!locked&&epoch===generation){
    const input=await ask(message);
    if(!input){locked=true;render();throw lockedError();}
    if(epoch!==generation)throw lockedError();
    const candidate=await vault.importPassword(input.password);input.password='';
    let result;
    try{result=await MineCADCore.unpack(bytes,candidate,{validate:false});}
    catch(e){if(e.code!=='MCD_AUTH')throw e;message=e.message;continue;}
    if(epoch!==generation)throw lockedError();
    // The authenticated envelope is sufficient to establish this key. Never save the password.
    let saved=false;
    if(input.remember){
      try{await vault.remember(candidate);saved=true;}catch(e){try{await vault.forget()}catch{} alert('No se pudo recordar el dispositivo. Se usará solo en esta sesión. '+e.message);}
    }else{
      // A previous remembered credential must not survive opting out.
      try{await vault.forget();}catch(e){if(remembered)throw Error('No se pudo borrar la credencial anterior: '+e.message);}
    }
    if(epoch!==generation){if(saved)await vault.forget();throw lockedError();}
    key=candidate;confirmed=true;remembered=saved;render();return result;
  }
  throw lockedError();
}
export async function unlockMcd(bytes){
  const shared=sharedSession();if(shared)return shared.unlock(bytes);
  MineCADCore.inspect(bytes); // Exclude malformed headers before asking for credentials.
  await ready;
  while(pending){try{await pending}catch{} if(locked)throw lockedError();}
  if(locked)throw lockedError();
  if(confirmed&&key){
    const epoch=generation,result=await MineCADCore.unpack(bytes,key,{validate:false});
    if(epoch!==generation)throw lockedError();return result;
  }
  // All concurrent loaders share the first credential prompt, not separate dialogs.
  const task=establish(bytes);pending=task;
  try{return await task;}finally{if(pending===task)pending=null;}
}
// Used only by the owner-side publisher after a real MCD authenticated the key.
// The operation returns ciphertext, never the CryptoKey or password.
export async function sealMcdJson(value){
  const shared=sharedSession();if(shared)return shared.seal(value);
  await ready;if(locked||!confirmed||!key)throw lockedError();
  const epoch=generation,packed=await MineCADCore.pack(new TextEncoder().encode(JSON.stringify(value)),{password:key,representation:'json'});
  if(epoch!==generation)throw lockedError();
  return packed;
}
export function bindMcdCredentials(element){
  if(sharedSession()){element.hidden=true;return;}
  button=element;render();
  button.addEventListener('click',async()=>{
    await ready;
    if(locked){
      // Explicitly re-enable prompts on reload. A cancelled unlock does not storm the user.
      try{sessionStorage.removeItem(LOCK)}catch{}
      reload();return;
    }
    if(!key){alert('Al abrir un archivo MCD se solicitará la contraseña.');return;}
    if(!confirm('¿Cerrar la sesión MCD y olvidar la credencial guardada en este navegador?'))return;
    lockLocal();
    try{await vault.forget();try{channel?.postMessage('forget')}catch{} reload();}
    catch(e){alert('No se pudo confirmar el borrado de la credencial: '+e.message+'. La sesión local se bloqueará.');reload();}
  });
}
