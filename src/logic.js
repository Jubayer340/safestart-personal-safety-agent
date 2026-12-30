'use strict';

const SECRET_PATTERNS = [
  /seed phrase/i, /private key/i, /recovery phrase/i, /mnemonic/i,
  /otp/i, /verification code/i, /password/i
];

const SCAM_SIGNALS = [
  { id: 'secret_request', weight: 45, test: t => SECRET_PATTERNS.some(p => p.test(t)) && /(send|share|enter|give|paste|type)/i.test(t), reason: 'Asks you to send or enter a secret' },
  { id: 'urgency', weight: 18, test: t => /(urgent|immediately|act now|expires? (in|soon)|last chance|within \d+ (minutes|hours))/i.test(t), reason: 'Creates urgent pressure' },
  { id: 'guaranteed_return', weight: 22, test: t => /(guaranteed|100%|double your|risk[- ]free).{0,40}(profit|return|money|crypto|usdt|btc)/i.test(t), reason: 'Promises guaranteed profit' },
  { id: 'free_money', weight: 16, test: t => /(free (usdt|btc|eth|crypto|money|airdrop)|claim your (prize|reward|airdrop))/i.test(t), reason: 'Offers free money or an unexpected prize' },
  { id: 'wallet_connect_pressure', weight: 18, test: t => /(connect|link|verify|validate|sync) your wallet/i.test(t), reason: 'Pushes wallet connection or validation' },
  { id: 'suspicious_link', weight: 14, test: t => /https?:\/\/[^\s]*(bit\.ly|tinyurl|t\.co|cutt\.ly|rb\.gy)/i.test(t), reason: 'Uses a shortened link that hides the destination' },
  { id: 'lookalike_domain', weight: 20, test: t => /(binance|coinbase|metamask|trustwallet|phantom|opensea|uniswap)[-_.](support|verify|secure|login|claim|bonus)/i.test(t), reason: 'Looks like a brand impersonation domain' },
  { id: 'payment_first', weight: 24, test: t => /(pay|send|deposit).{0,30}(fee|gas|unlock|release|activate).{0,30}(first|before|to claim|to withdraw)/i.test(t), reason: 'Asks for payment before a reward or withdrawal' },
  { id: 'support_impersonation', weight: 18, test: t => /(official support|support team|admin).{0,50}(dm|message|contact).{0,30}(first|you)/i.test(t), reason: 'Claims support contacted you first' }
];

function checkScam(input) {
  const text = String(input || '').trim();
  if (!text) return { score: 0, level: 'unknown', reasons: ['No text or link provided'], advice: ['Paste the full message or link to check it'] };
  let risk = 0;
  const reasons = [];
  for (const s of SCAM_SIGNALS) {
    if (s.test(text)) { risk += s.weight; reasons.push(s.reason); }
  }
  const urls = text.match(/https?:\/\/[^\s)]+/gi) || [];
  for (const u of urls) {
    try {
      const host = new URL(u).hostname.toLowerCase();
      if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) { risk += 20; reasons.push('Link uses a raw IP address instead of a normal domain'); }
      if ((host.match(/-/g) || []).length >= 3) { risk += 8; reasons.push('Domain has many hyphens, a common impersonation pattern'); }
    } catch { risk += 10; reasons.push('Link could not be parsed safely'); }
  }
  risk = Math.min(100, risk);
  const score = 100 - risk;
  const level = risk >= 55 ? 'high' : risk >= 25 ? 'medium' : 'low';
  const advice = level === 'high'
    ? ['Do not connect a wallet', 'Do not send money or secrets', 'Open the official site yourself instead of using this link', 'Report and block the sender']
    : level === 'medium'
      ? ['Slow down and verify through the official site or app', 'Never share a seed phrase, private key, password or OTP', 'Check the exact domain letter by letter']
      : ['No strong scam signal found, but this is not a guarantee', 'Still verify the official domain before signing anything'];
  return { score, risk, level, reasons: reasons.length ? reasons : ['No known scam pattern matched'], advice, urls };
}

function parseMemoryCommand(text) {
  const t = String(text || '').trim();
  let m = t.match(/^remember (?:that )?my ([a-z ]+?) is (.+)$/i);
  if (m) return { type: 'remember', key: normalizeKey(m[1]), value: m[2].trim() };
  m = t.match(/^remember (.+)$/i);
  if (m) return { type: 'note', value: m[1].trim() };
  m = t.match(/^what is my ([a-z ]+?)\??$/i);
  if (m) return { type: 'recall', key: normalizeKey(m[1]) };
  m = t.match(/^forget my ([a-z ]+)$/i);
  if (m) return { type: 'forget', key: normalizeKey(m[1]) };
  if (/^forget everything$/i.test(t)) return { type: 'forget_all' };
  return null;
}

function normalizeKey(k) {
  return String(k).trim().toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
}

function parseReminder(text, now = new Date()) {
  const t = String(text || '').trim();
  let m = t.match(/^remind me to (.+?) in (\d+) (minute|minutes|hour|hours|day|days)$/i);
  if (m) {
    const n = Number(m[2]);
    const unitMs = m[3].startsWith('minute') ? 60000 : m[3].startsWith('hour') ? 3600000 : 86400000;
    return { title: m[1].trim(), dueAt: new Date(now.getTime() + n * unitMs).toISOString() };
  }
  m = t.match(/^remind me to (.+?) tomorrow$/i);
  if (m) return { title: m[1].trim(), dueAt: new Date(now.getTime() + 86400000).toISOString() };
  m = t.match(/^add task (.+)$/i);
  if (m) return { title: m[1].trim(), dueAt: null };
  return null;
}

function safetyAnswer(text) {
  const t = String(text || '').toLowerCase();
  if (/(seed|private key|recovery phrase|mnemonic)/.test(t)) return 'Never type or send your seed phrase or private key. No real support team, airdrop, wallet validation or SafeStart agent will ever need it. Keep it offline and only restore it inside the official wallet app you installed yourself.';
  if (/(approve|approval|allowance|contract)/.test(t)) return 'Before approving a contract, check the exact site domain, the contract address from official docs, what token and amount can be spent, and whether unlimited approval is requested. Prefer a limited amount and revoke old approvals from the official explorer or wallet settings.';
  if (/(nft|mint)/.test(t)) return 'For an NFT mint, open the official collection link yourself, verify the contract address, mint price, supply and marketplace page, and be careful with free mint messages that push wallet connection. A copied image and name do not prove a collection is real.';
  if (/(airdrop|claim|free)/.test(t)) return 'For an airdrop claim, go from the official project site or verified announcement, never from a random DM. Real claims should not ask for your seed phrase or a payment to unlock a reward. Use a separate wallet when possible.';
  if (/(password|otp|2fa|authenticator)/.test(t)) return 'Use a unique password, keep authenticator backup codes offline, and never share an OTP. A code proves it is you, so anyone asking for it is trying to become you.';
  if (/(github|repo|notification|issue)/.test(t)) return 'I can read your GitHub profile, notifications and assigned issues through the Sprites GitHub connector when it is connected and granted to this Sprite. Open the GitHub safety panel to see the live connector status.';
  return null;
}

function dueReminders(tasks, now = new Date()) {
  return tasks.filter(x => !x.done && x.dueAt && new Date(x.dueAt) <= now);
}

module.exports = { checkScam, parseMemoryCommand, parseReminder, safetyAnswer, dueReminders, normalizeKey };
