// Gửi một email qua SMTP (vd. Gmail: smtp.gmail.com, cổng 465 SSL hoặc 587 STARTTLS).
// Không dùng thư viện ngoài: net/tls của Node, đăng nhập AUTH PLAIN/LOGIN, nội dung MIME text + html (UTF-8).
const net = require('net');
const tls = require('tls');
const crypto = require('crypto');
const os = require('os');

class SmtpError extends Error {
  constructor(msg, code, stage) { super(msg); this.code = code; this.stage = stage; }
}

// Đọc từng câu trả lời của máy chủ (có thể nhiều dòng "250-...", kết thúc bằng "250 ...")
function reader(sock) {
  let buf = '';
  let lines = [];
  let waiting = null;
  let failed = null;
  const onData = (d) => {
    buf += d.toString('utf8');
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, '');
      buf = buf.slice(i + 1);
      lines.push(line);
      if (/^\d{3}(?: |$)/.test(line)) {
        const reply = { code: Number(line.slice(0, 3)), text: lines.map((l) => l.slice(4)).join('\n') };
        lines = [];
        if (waiting) { const w = waiting; waiting = null; w.resolve(reply); }
        else queue.push(reply);
      }
    }
  };
  const queue = [];
  const onErr = (e) => { failed = e; if (waiting) { const w = waiting; waiting = null; w.reject(e); } };
  const onEnd = () => onErr(new SmtpError('Máy chủ SMTP đóng kết nối.', 'CLOSED'));
  sock.on('data', onData); sock.on('error', onErr); sock.on('end', onEnd);
  return {
    next: () => {
      if (queue.length) return Promise.resolve(queue.shift());
      if (failed) return Promise.reject(failed);
      return new Promise((resolve, reject) => { waiting = { resolve, reject }; });
    },
    detach: () => { sock.off('data', onData); sock.off('error', onErr); sock.off('end', onEnd); },
  };
}

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const wrap = (s) => s.replace(/.{1,76}/g, '$&\r\n');
const encWord = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const addrOf = (s) => { const m = String(s).match(/<([^<>]+)>\s*$/); return (m ? m[1] : s).trim(); };
function fromHeader(s) {
  const m = String(s).match(/^\s*"?([^"<]*?)"?\s*<([^<>]+)>\s*$/);
  return m && m[1] ? `${encWord(m[1])} <${m[2]}>` : `<${addrOf(s)}>`;
}

function buildMessage({ from, to, subject, text, html }) {
  const domain = addrOf(from).split('@')[1] || 'localhost';
  const boundary = 'b_' + crypto.randomBytes(12).toString('hex');
  const head = [
    `From: ${fromHeader(from)}`,
    `To: <${to}>`,
    `Subject: ${encWord(subject || '')}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
  ];
  const part = (type, body) => `Content-Type: ${type}; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(b64(body))}`;
  let body;
  if (html) {
    head.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
    body = `--${boundary}\r\n${part('text/plain', text || '')}\r\n--${boundary}\r\n${part('text/html', html)}\r\n--${boundary}--\r\n`;
  } else {
    head.push('Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64');
    body = wrap(b64(text || ''));
  }
  // Dòng bắt đầu bằng "." phải nhân đôi (base64 không có, nhưng giữ cho chắc)
  return (head.join('\r\n') + '\r\n\r\n' + body).replace(/\r\n\./g, '\r\n..');
}

function connect({ host, port, secure, timeout }) {
  return new Promise((resolve, reject) => {
    const opts = { host, port, servername: host };
    const sock = secure ? tls.connect(opts) : net.connect(opts);
    sock.setTimeout(timeout, () => sock.destroy(new SmtpError('Hết thời gian chờ máy chủ SMTP.', 'ETIMEDOUT')));
    sock.once(secure ? 'secureConnect' : 'connect', () => { sock.off('error', reject); resolve(sock); });
    sock.once('error', reject);
  });
}

function upgrade(sock, host) {
  return new Promise((resolve, reject) => {
    const t = tls.connect({ socket: sock, servername: host }, () => { t.off('error', reject); resolve(t); });
    t.once('error', reject);
    t.setTimeout(sock.timeout || 20_000, () => t.destroy(new SmtpError('Hết thời gian chờ máy chủ SMTP.', 'ETIMEDOUT')));
  });
}

// opts: { host, port, user, pass, from, to, subject, text, html, timeout }
async function send(opts) {
  const { host, user, pass, to } = opts;
  const port = Number(opts.port) || 465;
  const timeout = opts.timeout || 20_000;
  const from = opts.from || user;
  let sock = await connect({ host, port, secure: port === 465, timeout });
  let rd = reader(sock);
  let stage = 'connect';
  const expect = async (ok) => {
    const r = await rd.next();
    if (!ok.includes(r.code)) throw new SmtpError(r.text, r.code, stage);
    return r;
  };
  const cmd = (line, ok, label) => { stage = label || line.split(' ')[0]; sock.write(line + '\r\n'); return expect(ok); };
  try {
    await expect([220]);
    const me = (os.hostname() || 'localhost').replace(/[^A-Za-z0-9.-]/g, '') || 'localhost';
    let ehlo = await cmd(`EHLO ${me}`, [250]);
    if (port !== 465) {
      if (!/^STARTTLS/im.test(ehlo.text)) throw new SmtpError('Máy chủ không hỗ trợ STARTTLS, không gửi mật khẩu qua kết nối không mã hoá.', 0, 'STARTTLS');
      await cmd('STARTTLS', [220]);
      rd.detach();
      sock = await upgrade(sock, host);
      rd = reader(sock);
      ehlo = await cmd(`EHLO ${me}`, [250]);
    }
    if (user) {
      const auth = (ehlo.text.match(/^AUTH[ =](.*)$/im) || [])[1] || '';
      if (/\bPLAIN\b/i.test(auth) || !/\bLOGIN\b/i.test(auth)) {
        await cmd('AUTH PLAIN ' + Buffer.from(`\0${user}\0${pass}`, 'utf8').toString('base64'), [235], 'AUTH');
      } else {
        await cmd('AUTH LOGIN', [334], 'AUTH');
        await cmd(b64(user), [334], 'AUTH');
        await cmd(b64(pass), [235], 'AUTH');
      }
    }
    await cmd(`MAIL FROM:<${addrOf(from)}>`, [250], 'MAIL');
    await cmd(`RCPT TO:<${to}>`, [250, 251], 'RCPT');
    await cmd('DATA', [354]);
    stage = 'DATA';
    sock.write(buildMessage({ ...opts, from }) + '\r\n.\r\n');
    const done = await expect([250]);
    sock.write('QUIT\r\n');
    return { id: (done.text.match(/\S+$/) || [''])[0] };
  } finally {
    rd.detach();
    sock.on('error', () => {});
    sock.end();
    setTimeout(() => sock.destroy(), 1000).unref();
  }
}

module.exports = { send, buildMessage, SmtpError };
