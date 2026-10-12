// Read only the fresh, container-local provider session. Never pass cookies in argv.
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const mobile = process.env.UA_LHCI_FORM_FACTOR === 'mobile';
const config = JSON.parse(readFileSync(resolve(mobile
  ? 'lighthouserc.provider.mobile.json'
  : 'lighthouserc.provider.json'), 'utf8'));
const state = JSON.parse(readFileSync(resolve('e2e/.auth/provider.json'), 'utf8'));
const cookies = (state.cookies ?? []).filter(cookie =>
  ['127.0.0.1', 'localhost'].includes(cookie.domain) &&
  (cookie.expires === -1 || cookie.expires > Date.now() / 1000));
if (!cookies.length) throw new Error('Fresh local provider cookies are required for Lighthouse');
config.ci.collect.settings.extraHeaders = {
  Cookie: cookies.map(cookie => `${cookie.name}=${cookie.value}`).join('; '),
};
module.exports = config;
