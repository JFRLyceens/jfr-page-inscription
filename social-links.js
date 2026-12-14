// Empty fields are optional. A null result means the user supplied an invalid link.
function socialUrl(value = '', linkedin = false) {
  if (typeof value !== 'string' || value.length > 512) return null;
  const text = value.trim();
  if (!text) return '';
  if (/[\s\\]/.test(text)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text);
    if (url.username || url.password || !/^[^.]+(?:\.[^.]+)+$/.test(url.hostname)) return null;
    if (linkedin && !/(^|\.)linkedin\.com$/.test(url.hostname)) return null;
    return url.href.length <= 512 ? url.href : null;
  } catch {
    return null;
  }
}

if (typeof module !== 'undefined') module.exports = { socialUrl };
