import type { Language } from './Language'

// The one look every e-mail of the house has. Colors are the ones of the site (globals.css), written
// out because mail clients read neither variables nor our fonts.
const LIGHT = { desk: '#F3EADA', page: '#FBF6EA', line: '#CDBB98', ink: '#1F1A14', soft: '#594D3F', act: '#1F5A43', onAct: '#FBF6EA' }
const DARK = { desk: '#15100B', page: '#231C15', line: '#4A3D2F', ink: '#EFE5D2', soft: '#C9BBA2', act: '#2E7257', onAct: '#FBF3E2' }

const HOUSE = 'Casa Philidor'

export interface EmailLink {
  label: string
  link: string
}

export interface HouseEmail {
  language: Language
  subject: string
  hello: string
  // What happened and what to do about it, before the button.
  body: readonly string[]
  action: EmailLink
  // Something to copy by hand, for who would rather not press the button.
  code?: { label: string; value: string }
  after?: readonly string[]
  // Why this person got it, under the page.
  why: string
  stop?: EmailLink
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const greeting = (hello: string, name: string | null): string => (name ? `${hello}, ${name}.` : `${hello},`)

function plainText({ hello, body, action, code, after = [], why, stop }: HouseEmail): string {
  const lines = [
    hello,
    ...body,
    `${action.label}: ${action.link}`,
    ...(code ? [`${code.label} ${code.value}`] : []),
    ...after,
    HOUSE,
    stop ? `${why} ${stop.label}: ${stop.link}` : why,
  ]
  return `${lines.join('\n\n')}\n`
}

// The code is in a fixed-width face: Georgia draws its digits low, hard to copy by hand.
// Tables and inline styles because Outlook on Windows ignores the rest. The <style> block only adds
// the dark colors, so a client that drops it (some phones do) still shows the whole e-mail.
function html({ language, subject, hello, body, action, code, after = [], why, stop }: HouseEmail): string {
  const paragraph = (text: string) => `<p class="ink" style="margin:0 0 18px;font-size:18px;line-height:1.5;color:${LIGHT.ink}">${escapeHtml(text)}</p>`
  const table = 'role="presentation" cellpadding="0" cellspacing="0" border="0"'
  return `<!DOCTYPE html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(subject)}</title>
<style>
@media (prefers-color-scheme: dark) {
.desk { background-color: ${DARK.desk} !important }
.page { background-color: ${DARK.page} !important; border-color: ${DARK.line} !important }
.ink { color: ${DARK.ink} !important }
.soft { color: ${DARK.soft} !important }
.act { background-color: ${DARK.act} !important; color: ${DARK.onAct} !important }
}
</style>
</head>
<body class="desk" style="margin:0;padding:0;background-color:${LIGHT.desk}">
<table ${table} width="100%" class="desk" bgcolor="${LIGHT.desk}" style="background-color:${LIGHT.desk};font-family:Georgia,'Times New Roman',serif">
<tr><td align="center" style="padding:28px 16px">
<table ${table} width="100%" style="max-width:520px">
<tr><td class="ink" align="center" style="padding:0 0 18px;font-size:22px;line-height:1.3;font-weight:bold;color:${LIGHT.ink}">${HOUSE}</td></tr>
<tr><td class="page" bgcolor="${LIGHT.page}" style="padding:28px 24px 10px;background-color:${LIGHT.page};border:1px solid ${LIGHT.line}">
${[hello, ...body].map(paragraph).join('\n')}
<table ${table} style="margin:6px 0 24px"><tr><td class="act" bgcolor="${LIGHT.act}" style="border-radius:6px;background-color:${LIGHT.act}"><a class="act" href="${escapeHtml(action.link)}" style="display:inline-block;padding:14px 24px;border-radius:6px;font-size:18px;line-height:1.3;font-weight:bold;color:${LIGHT.onAct};text-decoration:none">${escapeHtml(action.label)}</a></td></tr></table>
${code ? `<p class="soft" style="margin:0 0 4px;font-size:16px;line-height:1.5;color:${LIGHT.soft}">${escapeHtml(code.label)}</p>\n<p class="ink" style="margin:0 0 18px;font-family:'Courier New',Courier,monospace;font-size:21px;line-height:1.4;font-weight:bold;white-space:nowrap;color:${LIGHT.ink}">${escapeHtml(code.value)}</p>\n` : ''}${after.map(paragraph).join('\n')}
</td></tr>
<tr><td class="soft" align="center" style="padding:18px 8px 0;font-size:16px;line-height:1.5;color:${LIGHT.soft}">${escapeHtml(why)}${stop ? `<br><a class="soft" href="${escapeHtml(stop.link)}" style="color:${LIGHT.soft};text-decoration:underline">${escapeHtml(stop.label)}</a>` : ''}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`
}

export function houseEmail(mail: HouseEmail): { subject: string; text: string; html: string } {
  return { subject: mail.subject, text: plainText(mail), html: html(mail) }
}
