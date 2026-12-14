const form = document.querySelector('form');
const preview = document.querySelector('.preview');
const heading = document.querySelector('h1');
const submit = form.querySelector('button');
const success = document.querySelector('#success');
const error = document.querySelector('#error');
const person = document.querySelector('.person');
const affiliation = document.getElementById('affiliation');
const defaults = new Map(['firstName', 'lastName', 'affiliation'].map(key => {
  const target = document.getElementById(key);
  return [key, target.textContent];
}));
const draftKey = 'jfr-2027.registration.draft';
const isGitHubPages = location.hostname.endsWith('.github.io');
let showingBack = false;

if (isGitHubPages) {
  submit.textContent = 'Aperçu uniquement · Inscriptions indisponibles';
} else {
  submit.disabled = false;
}

function saveDraft() {
  try {
    const values = Object.fromEntries(new FormData(form));
    sessionStorage.setItem(draftKey, JSON.stringify(values));
  } catch {
    // Keep registration usable when browser storage is unavailable.
  }
}

function restoreDraft() {
  try {
    const draft = JSON.parse(sessionStorage.getItem(draftKey));
    if (!draft) return;
    for (const input of form.querySelectorAll('input[name]')) {
      const value = draft[input.name];
      if (typeof value !== 'string') continue;
      if (input.type === 'radio' || input.type === 'checkbox') {
        if (input.value === value) input.checked = true;
      } else {
        input.value = value.slice(0, input.maxLength);
      }
    }
  } catch {
    clearDraft();
  }
}

function clearDraft() {
  try {
    sessionStorage.removeItem(draftKey);
  } catch {
    // Storage may be blocked by the browser.
  }
}

// Render at 4× the target resolution before downsampling for the screen.
// The original SVG remains the fallback.
function renderScreenLogo(source) {
  const canvas = document.createElement('canvas');
  const buffer = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const detail = buffer.getContext('2d', { willReadFrequently: true });
  if (!context || !detail) return;
  canvas.className = 'screen-logo';
  canvas.role = 'img';
  canvas.setAttribute('aria-label', source.alt);

  function draw() {
    const box = (canvas.isConnected ? canvas : source).getBoundingClientRect();
    const width = Math.round(box.width * window.devicePixelRatio);
    const height = Math.round(box.height * window.devicePixelRatio);
    if (!width || !height) return;
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    buffer.width = width * 4;
    buffer.height = height * 4;
    detail.drawImage(source, 0, 0, buffer.width, buffer.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(buffer, 0, 0, width, height);
  }

  draw();
  source.before(canvas);
  new ResizeObserver(draw).observe(canvas);
  window.addEventListener('resize', draw);
}

const logo = document.querySelector('.brand img');
if (logo.naturalWidth) renderScreenLogo(logo);
else logo.addEventListener('load', () => renderScreenLogo(logo), { once: true });

// Fit the name and affiliation independently within the badge preview.
function fit(block, initial, limit) {
  let size = initial;
  const maxHeight = parseFloat(getComputedStyle(document.querySelector('.holder')).fontSize) * limit;
  block.style.fontSize = size + 'em';
  while (block.scrollHeight > Math.ceil(maxHeight) && size > 1) {
    size -= 0.25;
    block.style.fontSize = size + 'em';
  }
}

function updateSocialLink(name) {
  const input = form.elements[name];
  const link = document.getElementById(name);
  const url = socialUrl(input.value, name === 'linkedin');
  const message = name === 'linkedin'
    ? 'Saisissez un lien vers votre profil LinkedIn.'
    : 'Saisissez un lien valide vers votre profil.';
  input.setCustomValidity(url === null ? message : '');
  link.hidden = !url;
  if (!url) {
    link.removeAttribute('href');
    link.querySelector('svg').replaceChildren();
  } else if (link.href !== url) {
    link.href = url;
    link.setAttribute('aria-label', 'Agrandir le QR code de ' + link.hostname);
    drawQRCode(link, url, ...networkIcon(link.hostname));
  }
  return url;
}

function updateContact(urls) {
  const link = document.getElementById('contact');
  const backLink = document.getElementById('contact-back');
  const fields = form.elements;
  document.getElementById('vcard-options').hidden = !fields.vcard.checked;
  if (!fields.vcard.checked) fields.vcardEmail.checked = false;
  const summary = document.getElementById('vcard-summary');
  summary.hidden = !fields.vcard.checked;
  const included = ['nom', 'affiliation', 'fonction'];
  if (fields.vcardLinks.checked) included.push('liens');
  if (fields.vcardEmail.checked) included.push('e-mail');
  summary.textContent = included.join(', ').replace(/^./, char => char.toUpperCase()) + ' visibles au scan.';
  link.hidden = !fields.vcard.checked || !(fields.firstName.value.trim() || fields.lastName.value.trim());
  backLink.hidden = link.hidden;
  if (link.hidden) {
    link.removeAttribute('href');
    link.querySelector('svg').replaceChildren();
    backLink.removeAttribute('href');
    backLink.querySelector('svg').replaceChildren();
    return;
  }
  const card = buildVCard(fields, urls);
  const href = 'data:text/vcard;charset=utf-8,' + encodeURIComponent(card);
  link.href = href;
  drawQRCode(link, card, 'address-card', '#1857a4');
  backLink.href = href;
  drawQRCode(backLink, card, 'address-card', '#1857a4');
}

function updatePass() {
  const urls = [updateSocialLink('linkedin'), updateSocialLink('social')];
  updateContact(urls);
  for (const [name, placeholder] of defaults) {
    document.getElementById(name).textContent = form.elements[name].value.trim() || placeholder;
  }
  const role = form.elements.role.value;
  document.getElementById('badge-role').textContent = role || 'Participant';
  preview.dataset.role = role;
  if (!form.elements.vcard.checked) showingBack = false;
  preview.dataset.vcard = String(form.elements.vcard.checked && showingBack);
  document.querySelector('.badge-front').inert = showingBack;
  document.querySelector('.badge-back').inert = !showingBack;
  // Give every footer code the same size, based on the densest visible one.
  const links = preview.querySelectorAll('.social-links a:not([hidden])');
  const modules = Math.max(0, ...Array.from(links, link => Number(link.dataset.modules)));
  preview.style.setProperty('--qr-modules', modules);
  fit(person, 8.6, links.length ? 10 : 11.6);
  fit(affiliation, 4.15, links.length ? 8 : 10.5);
}

const site = document.querySelector('.sciencescope-qr');
drawQRCode(site, site.href, 'sciencescope');

const dialog = document.getElementById('qr-dialog');
preview.addEventListener('click', event => {
  const link = event.target.closest('.card a');
  if (!link) {
    if (event.target.closest('.card') && form.elements.vcard.checked) {
      showingBack = !showingBack;
      updatePass();
    }
    return;
  }
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const action = dialog.querySelector('a');
  action.href = link.href;
  action.target = link.target;
  action.rel = link.rel;
  if (link.download) action.download = link.download;
  else action.removeAttribute('download');
  action.textContent = link.download ? 'Télécharger la fiche contact' : 'Ouvrir le lien';
  dialog.querySelector('h2').textContent = link.download ? 'Fiche contact' : link.hostname.replace(/^www\./, '');
  dialog.querySelector('.large-code').replaceChildren(link.querySelector('svg').cloneNode(true));
  dialog.showModal();
});
dialog.querySelector('button').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  dialog.querySelector('a').removeAttribute('href');
  dialog.querySelector('.large-code').replaceChildren();
});
restoreDraft();
showingBack = form.elements.vcard.checked;
updatePass();
document.fonts.ready.then(updatePass);
window.addEventListener('resize', updatePass);
window.addEventListener('pageshow', updatePass);
form.addEventListener('input', event => {
  if (event.target === form.elements.vcard) showingBack = event.target.checked;
  event.target.setCustomValidity('');
  error.hidden = true;
  updatePass();
  saveDraft();
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (isGitHubPages || submit.disabled) return;
  for (const input of form.querySelectorAll('input[required]')) {
    if (!input.value.trim()) {
      input.setCustomValidity('Veuillez remplir ce champ.');
      input.reportValidity();
      return;
    }
  }
  error.hidden = true;
  const data = Object.fromEntries(new FormData(form));
  for (const element of form.elements) element.disabled = true;
  try {
    const response = await fetch('/api/inscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const result = await response.json();
    if (!response.ok || !result.id) {
      if (result.error) {
        error.textContent = result.error;
        error.hidden = false;
        return;
      }
      throw new Error();
    }
    clearDraft();
    form.hidden = true;
    heading.textContent = 'Inscription confirmée';
    document.getElementById('receipt').textContent = 'Merci ' + data.firstName.trim() +
      ' ! Votre inscription aux Journées Francophones de la Recherche a bien été enregistrée.';
    document.getElementById('status').textContent = 'Badge confirmé';
    success.hidden = false;
    heading.tabIndex = -1;
    heading.focus();
    window.scrollTo(0, 0);
  } catch {
    error.textContent = 'Enregistrement impossible. Vérifiez la connexion au serveur et réessayez.';
    if (location.protocol === 'file:') error.textContent = 'Pour enregistrer votre inscription, ouvrez la page depuis le serveur local.';
    error.hidden = false;
  } finally {
    for (const element of form.elements) element.disabled = false;
  }
});

document.getElementById('restart').addEventListener('click', () => {
  clearDraft();
  form.reset();
  form.hidden = false;
  success.hidden = true;
  heading.textContent = 'Inscription';
  document.getElementById('status').textContent = 'Aperçu en direct';
  updatePass();
  form.elements.firstName.focus();
});
