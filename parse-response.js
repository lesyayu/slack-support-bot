/**
 * n8n Code Node: Parse AI Agent response, validate URLs, build Slack Block Kit message.
 *
 * Features:
 *   - Strips leaked JSON from AI output
 *   - Validates all URLs against actual search results (prevents hallucinated links)
 *   - Builds Slack Block Kit blocks with documentation links and related issues
 *   - Business hours detection (CET timezone)
 *   - Auto-escalation for unanswered questions
 *   - Staff channel redirect support
 */

const aiOutput_raw = $('AI Agent').first().json.output || '';
const searchData = $input.first().json || {};
const triggerData = $('Slack Trigger').first().json;
const question = triggerData.text || '';
const userId = triggerData.user || '';
const channelId = triggerData.channel || '';
const messageTs = triggerData.ts || '';
const threadTs = triggerData.thread_ts || triggerData.ts || '';
const isStaffChannel = $('Channel Whitelist').first().json.isStaffChannel || false;
const isStaffRedirect = $('Channel Whitelist').first().json.isStaffRedirect || false;

// Clean up: remove any JSON blocks leaked by the AI agent
let aiOutput = aiOutput_raw.replace(/^\s*\{[\s\S]*?\}\s*/g, '').trim();
if (!aiOutput) aiOutput = '[ESCALATE] I was not able to find specific documentation about this topic.';

let autoEscalate = aiOutput.startsWith('[ESCALATE]');
if (autoEscalate) {
  aiOutput = aiOutput.replace(/^\[ESCALATE\]\s*/, '').trim();
}
if (isStaffChannel) autoEscalate = false;

// === URL VALIDATION ===
// Only allow URLs that actually came from search results — prevent hallucinated links
const validDocUrls = new Set();
(searchData.docs || []).forEach(d => { if (d.url) validDocUrls.add(d.url); });
const validIssueUrls = new Set();
(searchData.issues || []).forEach(d => { if (d.url) validIssueUrls.add(d.url); });

aiOutput = aiOutput.replace(/<(https?:\/\/[^|>]+)\|([^>]+)>/g, (match, url, title) => {
  if (validDocUrls.has(url)) return match;
  if (validIssueUrls.has(url)) return match;
  return title;
});

// Build verified doc links (top 3)
const docLinks = (searchData.docs || [])
  .filter(d => d.url && d.content && d.content.trim().length > 10)
  .slice(0, 3)
  .map(d => {
    const title = [d.section, d.subsection].filter(Boolean).join(' > ') || 'Documentation';
    return '<' + d.url + '|' + title + '>';
  });

// Build verified issue links (top 5)
const issueItems = (searchData.issues || []).filter(d => d.url).slice(0, 5).map(d => {
  const stateEmoji = d.state === 'closed' ? '\u2705' : '\ud83d\udfe1';
  return stateEmoji + ' <' + d.url + '|' + d.title + '> _(' + d.repo + '#' + d.number + ')_';
});

// Business hours check (CET)
const now = new Date();
const berlinHour = parseInt(new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin', hour: 'numeric', hour12: false
}).format(now));
const berlinWeekday = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin', weekday: 'long'
}).format(now);
const isWeekend = ['Samstag', 'Sonntag'].includes(berlinWeekday);
const isBusinessHours = !isWeekend && berlinHour >= 9 && berlinHour < 18;

const truncAnswer = aiOutput.length > 2800 ? aiOutput.substring(0, 2800) + '...' : aiOutput;
const truncQ = question.length > 500 ? question.substring(0, 500) + '...' : question;
const buttonValue = channelId + '|' + threadTs + '|' + truncQ;

// === BUILD BLOCKS ===
const STAFF_CHANNEL_ID = process.env.STAFF_CHANNEL_ID || '<STAFF_CHANNEL_ID>';
const BOT_USER_ID = process.env.BOT_USER_ID || '<BOT_USER_ID>';

if (isStaffRedirect) {
  const cleanQ = question.replace(new RegExp('<@' + BOT_USER_ID + '>', 'g'), '').trim();
  const staffBlocks = [
    { type: 'section', text: { type: 'mrkdwn', text: '*Question from <@' + userId + '> in <#' + channelId + '>:*\n> ' + cleanQ.substring(0, 300) } },
    { type: 'divider' },
    { type: 'section', text: { type: 'mrkdwn', text: truncAnswer } }
  ];
  if (docLinks.length > 0) {
    staffBlocks.push({ type: 'section', text: { type: 'mrkdwn', text: '*Documentation:*\n' + docLinks.join('\n') } });
  }
  if (issueItems.length > 0) {
    staffBlocks.push({ type: 'section', text: { type: 'mrkdwn', text: '*Related GitHub Issues:*\n' + issueItems.join('\n') } });
  }
  staffBlocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: '_AI Support Assistant_' }] });

  const confirmBlocks = [
    { type: 'section', text: { type: 'mrkdwn', text: 'Your question has been forwarded to <#' + STAFF_CHANNEL_ID + '>. You will find the answer there.' } }
  ];

  return [{ json: {
    supportBlocks: staffBlocks,
    confirmBlocks,
    supportFallbackText: truncAnswer.substring(0, 200),
    userId, channelId, messageTs, threadTs,
    fullSuggestion: aiOutput, isBusinessHours, question,
    autoEscalate: false, isStaffChannel: true, isStaffRedirect: true,
    redirectChannel: STAFF_CHANNEL_ID
  } }];
}

// === NORMAL MODE ===
const supportBlocks = [
  { type: 'section', text: { type: 'mrkdwn', text: truncAnswer } }
];

if (!autoEscalate && docLinks.length > 0) {
  supportBlocks.push({ type: 'section', text: { type: 'mrkdwn', text: '*Documentation:*\n' + docLinks.join('\n') } });
}

if (isStaffChannel && issueItems.length > 0) {
  supportBlocks.push({ type: 'section', text: { type: 'mrkdwn', text: '*Related GitHub Issues:*\n' + issueItems.join('\n') } });
}

if (isStaffChannel) {
  supportBlocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: '_AI Support Assistant_' }] });
} else if (autoEscalate) {
  const notifyText = isBusinessHours
    ? '\u2705 *Our support team has been notified and will respond shortly.*'
    : isWeekend
      ? '\u2705 *Our support team has been notified. We will get back to you on Monday during business hours (9:00-18:00 CET).*'
      : '\u2705 *Our support team has been notified. We will respond next business day during business hours (9:00-18:00 CET).*';
  supportBlocks.push({ type: 'section', text: { type: 'mrkdwn', text: notifyText } });
} else {
  if (!isBusinessHours) {
    const offlineText = isWeekend
      ? '_Our support team is offline over the weekend. We will get back to you on Monday during business hours (9:00-18:00 CET)._'
      : '_Our support team is currently offline. We will respond next business day during business hours (9:00-18:00 CET)._';
    supportBlocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: offlineText }] });
  }
  supportBlocks.push({
    type: 'actions',
    elements: [{
      type: 'button',
      text: { type: 'plain_text', text: 'Contact Support', emoji: true },
      action_id: 'ask_support_team',
      value: buttonValue
    }]
  });
}

return [{ json: {
  supportBlocks,
  supportFallbackText: truncAnswer.substring(0, 200),
  userId, channelId, messageTs, threadTs,
  fullSuggestion: aiOutput, isBusinessHours, question,
  autoEscalate, isStaffChannel, isStaffRedirect: false
} }];
