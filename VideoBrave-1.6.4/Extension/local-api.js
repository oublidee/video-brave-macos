const config = fetch('connexion.json').then(r => {
  if (!r.ok) throw Error('Charge le dossier Extension installé par Installer.command 1.6.4.');
  return r.json();
});
async function api(message) {
  const {port,token} = await config;
  let r;
  try {
    r = await fetch('http://127.0.0.1:'+port+'/video', {
      method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      credentials:'omit',redirect:'error',cache:'no-store',body:JSON.stringify(message),
      signal:AbortSignal.timeout(message.type === 'tracks' ? 80000 : message.type.startsWith('channel-') ? 90000 : 4500)
    });
  } catch {
    throw Error(message.type === 'tracks' ? 'L’analyse n’a pas abouti. Vérifie la connexion et réessaie.' :
      'Le service Vidéo Brave 1.6.4 ne répond pas. Relance Installer.command de la version 1.6.4 puis recharge l’extension.');
  }
  if (r.status === 403) throw Error('Connexion refusée. Recharge Vidéo Brave dans brave://extensions.');
  const data = await r.json();
  if (!r.ok) {
    const error = Error(data.error || 'Erreur de communication.');
    error.code = data.code;
    error.definitive = r.status >= 400 && r.status < 500;
    throw error;
  }
  if (message.type === 'status' && data.version !== chrome.runtime.getManifest().version)
    throw Error('Les versions du service et de l’extension diffèrent. Relance Installer.command 1.6.4, puis recharge la carte dans Brave.');
  return data;
}
