/* Le catalogue peut être long. Le filtrage conserve les cases déjà cochées. */
const languageNames = new Intl.DisplayNames(['fr'], {type:'language', fallback:'none'});
function trackLanguage(code) {
  const clean = code.replace(/-orig$/i, '').replaceAll('_', '-');
  if (clean === 'und') return 'Langue non précisée';
  try {
    const name = languageNames.of(clean);
    return name ? name.charAt(0).toLocaleUpperCase('fr') + name.slice(1) : code;
  } catch { return code; }
}
function trackLabel(track) {
  const translation = track.origin === 'auto' && / from /i.test(track.name || '') &&
    /^([a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2}|-\d{3})?)-(.+)$/.exec(track.lang);
  const name = trackLanguage(translation ? translation[1] : track.lang);
  const items = [name];
  if (translation) items.push('depuis ' + trackLanguage(translation[2]));
  if (track.role === 'description') items.push('audiodescription');
  if (track.role === 'commentary') items.push('commentaire');
  if (track.original) items.push('version originale');
  if (track.origin) {
    if (name === track.lang && track.name && track.name !== name) items.push(track.name);
    items.push(track.origin === 'auto' ? 'automatique' : 'publication');
    if (track.lang.endsWith('-orig')) items.push('langue d’origine');
  }
  return items.join(' · ');
}
function createTrackPanel(inspect, changed) {
  const byId = id => document.getElementById(id);
  const button = byId('analyze-tracks'), note = byId('tracks-note');
  const options = byId('tracks-options'), filter = byId('sub-filter');
  const generic = 'Audio de la plateforme, sans sous-titres ajoutés.';
  let source = '', generation = 0, loading = false, data = null, visibleSubs = 60;
  let audio = new Set(), subs = new Set();
  const normalized = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function choice() {
    if (!data || (!audio.size && !subs.size)) return null;
    return {audio:[...audio], subs:[...subs], defaultAudio:byId('audio-default').value,
            defaultSub:byId('sub-default').value, mediaId:data.mediaId};
  }
  function defaults(select, rows, selected, fallback) {
    const last = select.value;
    const available = rows.filter(track => selected.has(track.key));
    select.replaceChildren(...available.map(track => new Option(track.label, track.key)));
    if (!available.length) select.add(new Option(fallback, ''));
    if (selected.has(last)) select.value = last;
    select.disabled = available.length < 2;
  }
  function summary() {
    defaults(byId('audio-default'), data.audio, audio, 'Audio de la plateforme');
    defaults(byId('sub-default'), data.subs, subs, 'Aucun');
    const parts = [audio.size ? audio.size + ' audio' : 'Audio auto', subs.size + ' ST'];
    byId('tracks-badge').textContent = choice() ? parts.join(' · ') : 'Automatique';
    byId('reset-tracks').disabled = !choice();
  }
  function list(id, rows, selected, empty) {
    const box = byId(id);
    box.replaceChildren();
    if (!rows.length) { box.textContent = empty; return; }
    for (const track of rows) {
      const label = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.value = track.key;
      check.checked = selected.has(track.key);
      check.addEventListener('change', () => {
        if (check.checked && selected.size >= 32) {
          check.checked = false;
          note.textContent = 'Tu peux intégrer jusqu’à 32 pistes de chaque type.';
          return;
        }
        if (check.checked) selected.add(track.key); else selected.delete(track.key);
        summary();
      });
      label.append(check, document.createTextNode(track.label));
      box.append(label);
    }
  }
  function drawSubs() {
    const query = normalized(filter.value.trim());
    const origin = byId('sub-origin').value;
    const rows = data.subs.filter(t => (!origin || t.origin === origin) && t.search.includes(query));
    list('sub-list', rows.slice(0,visibleSubs), subs, data.subs.length ? 'Aucune langue ne correspond à la recherche.'
                                               : 'Aucune piste de sous-titres disponible.');
    byId('more-subs').hidden = rows.length <= visibleSubs;
    byId('more-subs').textContent = 'Afficher la suite (' + Math.min(rows.length, visibleSubs) + ' sur ' + rows.length + ')';
    byId('sub-origin').disabled = !data.subs.length;
    filter.disabled = !data.subs.length;
  }
  function drawChoices() {
    if (data) {
      list('audio-list', data.audio, audio, 'Aucune piste audio annoncée.');
      drawSubs(); summary();
    }
  }
  function clearChoice() {
    audio = new Set(); subs = new Set(); filter.value = ''; byId('sub-origin').value=''; visibleSubs=60;
    drawChoices();
  }
  function setSource(url) {
    if (url === source && generation) return;
    generation++;
    source = url || ''; data = null; loading = false; clearChoice();
    button.textContent = 'Analyser les pistes';
    button.disabled = true;
    options.hidden = true; options.inert = false;
    byId('tracks-badge').textContent = 'Automatique';
    if (!source) note.textContent = 'Ouvre une vidéo YouTube ou une publication TikTok.';
    else if (source.includes('tiktok.com/') && source.endsWith('/live'))
      note.textContent = 'Le LIVE TikTok capture le son de l’onglet. Les légendes visibles font partie de l’image.';
    else if (!videoURL(source))
      note.textContent = 'Le lecteur TikTok fournit un flux unique. Ouvre la publication pour rechercher d’autres pistes.';
    else { note.textContent = generic; button.disabled = false; }
  }
  button.addEventListener('click', async () => {
    const current = ++generation;
    const previous = choice();
    loading = true; options.inert = true; button.disabled = true; button.textContent = 'Analyse en cours…';
    note.textContent = 'Recherche des langues proposées par la plateforme…';
    changed();
    try {
      const found = await inspect(source);
      if (current !== generation) return;
      const collator = new Intl.Collator('fr');
      for (const track of [...found.audio,...found.subs]) {
        track.label = trackLabel(track);
        track.search = normalized([track.label,track.lang,track.name].join(' '));
      }
      const sort = (a, b) => collator.compare(a.label, b.label);
      found.audio.sort((a,b) => Number(b.key === found.preferred) - Number(a.key === found.preferred) || sort(a,b));
      found.subs.sort((a,b) => Number(a.origin === 'auto') - Number(b.origin === 'auto') || sort(a,b));
      data = found;
      let lost = false;
      if (previous && previous.mediaId === found.mediaId) {
        const keep = (rows, keys) => new Set(rows.filter(row => keys.includes(row.key)).map(row => row.key));
        audio = keep(found.audio, previous.audio); subs = keep(found.subs, previous.subs);
        lost = audio.size !== previous.audio.length || subs.size !== previous.subs.length;
        drawChoices();
        if (audio.has(previous.defaultAudio)) byId('audio-default').value = previous.defaultAudio;
        if (subs.has(previous.defaultSub)) byId('sub-default').value = previous.defaultSub;
      } else {
        clearChoice();
        lost = Boolean(previous);
      }
      options.hidden = false;
      note.textContent = found.live
        ? 'Direct YouTube. Seules les pistes disponibles pendant l’enregistrement sont proposées. Réanalyse la rediffusion pour ses légendes.'
        : 'Coche les pistes à intégrer. Laisse l’audio décoché pour garder la langue proposée par la plateforme.';
      if (lost) note.textContent += ' La liste a changé. Vérifie les pistes encore sélectionnées.';
      button.textContent = 'Actualiser les pistes';
    } catch (e) {
      if (current !== generation) return;
      note.textContent = e.message;
      button.textContent = 'Réessayer l’analyse';
    } finally {
      if (current === generation) { loading = false; options.inert = false; button.disabled = false; changed(); }
    }
  });
  function filterSubs() { visibleSubs = 60; if (data) drawSubs(); }
  filter.addEventListener('input', filterSubs);
  byId('sub-origin').addEventListener('change', filterSubs);
  byId('more-subs').addEventListener('click', () => { visibleSubs += 60; drawSubs(); });
  byId('reset-tracks').addEventListener('click', clearChoice);
  return {setSource, choice, get loading() { return loading; }, get live() { return data?.live; }};
}
