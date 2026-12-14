const networkIcons = {
  'linkedin.com': ['linkedin', '#0a66c2'],
  'bsky.app': ['bluesky', '#087ef5'],
  'x.com': ['x-twitter'], 'twitter.com': ['twitter', '#168bd2'],
  'facebook.com': ['facebook', '#1877f2'], 'fb.com': ['facebook', '#1877f2'],
  'instagram.com': ['instagram', '#cc2366'], 'threads.net': ['threads'], 'threads.com': ['threads'],
  'github.com': ['github'], 'gitlab.com': ['gitlab', '#e24329'],
  'youtube.com': ['youtube', '#e00'], 'youtu.be': ['youtube', '#e00'],
  'scholar.google.com': ['google-scholar', '#4285f4'], 'orcid.org': ['orcid', '#83ae17'],
  'researchgate.net': ['researchgate', '#008d80'], 'mastodon.social': ['mastodon', '#6364ff'],
  'tiktok.com': ['tiktok'], 't.me': ['telegram', '#258cca'], 'telegram.me': ['telegram', '#258cca'],
  'line.me': ['line', '#06b855'], 'discord.gg': ['discord', '#5865f2'], 'discord.com': ['discord', '#5865f2'],
  'whatsapp.com': ['whatsapp', '#139847'], 'wa.me': ['whatsapp', '#139847'],
  'medium.com': ['medium'], 'reddit.com': ['reddit', '#ff4500'], 'twitch.tv': ['twitch', '#9146ff'],
  'pinterest.com': ['pinterest', '#bd081c'], 'weixin.qq.com': ['weixin', '#09b83e'],
  'vimeo.com': ['vimeo', '#168ac5'], 'snapchat.com': ['snapchat']
};

function networkIcon(host) {
  const domain = Object.keys(networkIcons).find(key => host === key || host.endsWith('.' + key));
  return networkIcons[domain] || ['link', '#1857a4'];
}

function drawQRCode(link, content, icon, color = '#101527') {
  // The encoder reads one byte per character. Preserve UTF-8 in names and affiliations.
  const bytes = new TextEncoder().encode(content);
  const site = icon === 'sciencescope';
  // H protects the wide wordmark, Q the social icons. M/L keep vCards less dense.
  const correction = site ? 2 : icon !== 'address-card' ? 3 : bytes.length <= 2331 ? 0 : 1;
  // Start links at version 4 so every icon has enough space.
  const qr = new QRCode(bytes.length <= (site ? 34 : 46) ? 4 : 0, correction);
  qr.addData(String.fromCharCode(...bytes));
  qr.make();
  const size = qr.getModuleCount();
  link.dataset.modules = size;
  // Match the printed area of each code, including its clear border.
  const margin = size * 4 / 33;
  const side = size + 2 * margin;
  const end = size - 7;
  // Reserve whole modules around the center before drawing the dots.
  const logoWidth = site ? 15 : Math.round(size * .1) * 2 + 1;
  const logoHeight = site ? 7 : logoWidth;
  const left = (size - logoWidth) / 2;
  const top = (size - logoHeight) / 2;
  let dots = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if ((y < 7 && (x < 7 || x >= end)) || (y >= end && x < 7)) continue;
      if (x >= left && x < left + logoWidth && y >= top && y < top + logoHeight) continue;
      if (qr.isDark(y, x)) dots += 'M' + x + ' ' + y + 'h.001';
    }
  }
  const corner = (x, y) => `
    <g transform="translate(${x} ${y})">
      <rect x=".5" y=".5" width="6" height="6" rx=".7" fill="none" stroke="currentColor"/>
      <rect x="2" y="2" width="3" height="3" rx=".85" fill="currentColor"/>
    </g>`;
  let logo;
  if (site) {
    // Inset the white panel so neighboring round dots never touch its edges.
    logo = `<rect x=".5" y=".5" width="14" height="6" rx="1" fill="white"/>
      <image href="assets/logo_sciencescope.svg" x="1.5" y=".8" width="12" height="5.4"/>`;
  } else {
    const [viewBox, path] = badgeIcons[icon];
    logo = `<svg x=".75" y=".75" width="${logoWidth - 1.5}" height="${logoHeight - 1.5}" viewBox="${viewBox}">
      <path fill="${color}" d="${path}"/>
    </svg>`;
  }
  const svg = link.querySelector('svg');
  svg.setAttribute('color', 'black');
  svg.setAttribute('viewBox', `${-margin} ${-margin} ${side} ${side}`);
  svg.innerHTML = `
    <rect class="qr-background" x="${-margin}" y="${-margin}" width="${side}" height="${side}" rx="${margin * .85}" fill="white"/>
    ${corner(0, 0)}${corner(end, 0)}${corner(0, end)}
    <path transform="translate(.5 .5)" stroke="currentColor" stroke-width="1.12" stroke-linecap="round" d="${dots}"/>
    <g transform="translate(${left} ${top})">${logo}</g>`;
}

// RFC 6350 folds at 75 bytes without splitting a UTF-8 character.
function foldVCardLine(line) {
  const encoder = new TextEncoder();
  let length = 0;
  let folded = '';
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (length + bytes > 75) {
      folded += '\r\n ';
      length = 1;
    }
    folded += char;
    length += bytes;
  }
  return folded;
}

function buildVCard(fields, urls) {
  const escapeText = value => value.trim().replace(/[\\,;]/g, '\\$&').replace(/\r?\n/g, '\\n');
  const first = escapeText(fields.firstName.value);
  const last = escapeText(fields.lastName.value);
  const lines = ['BEGIN:VCARD', 'VERSION:4.0', 'FN:' + [first, last].filter(Boolean).join(' '),
    'N:' + last + ';' + first + ';;;'];
  for (const [key, name] of [['ORG','affiliation'], ['TITLE','title']]) {
    const value = escapeText(fields[name].value);
    if (value) lines.push(key + ':' + value);
  }
  if (fields.vcardEmail.checked && fields.email.value.trim()) {
    lines.push('EMAIL:' + escapeText(fields.email.value));
  }
  if (fields.vcardLinks.checked) {
    for (const url of urls) if (url) lines.push('URL:' + url);
  }
  lines.push('END:VCARD', '');
  return lines.map(foldVCardLine).join('\r\n');
}
