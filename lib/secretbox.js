// Mã hoá dữ liệu nhạy cảm trước khi lưu vào database (số tài khoản nhận tiền, khóa Shopee/Resend).
// AES-256-GCM: vừa giấu nội dung vừa phát hiện bị sửa. Khóa 32 byte lấy từ DATA_ENCRYPTION_KEY (.env).
// Ai lấy được bản sao database (file sao lưu, pg_dump...) mà không có .env thì không đọc được các giá trị này.
//
// MẤT KHÓA = MẤT DỮ LIỆU ĐÃ MÃ HOÁ. Sao lưu .env cùng với database, nhưng cất ở nơi khác.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PREFIX = 'enc:v1:';
let key = null;

function parseKey(s) {
  const b = Buffer.from(String(s || '').trim(), 'base64');
  return b.length === 32 ? b : null;
}

// Gọi một lần lúc khởi động (sau khi đọc .env). Chưa có khóa thì tạo mới và ghi thêm vào .env.
function init(envFile) {
  if (process.env.DATA_ENCRYPTION_KEY) {
    key = parseKey(process.env.DATA_ENCRYPTION_KEY);
    if (!key) throw new Error('DATA_ENCRYPTION_KEY không hợp lệ (cần 32 byte dạng base64, tạo bằng: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))").');
    return { created: false };
  }
  const k = crypto.randomBytes(32).toString('base64');
  const line = `\n# Khóa mã hoá dữ liệu nhạy cảm trong database (tự tạo ${new Date().toISOString().slice(0, 10)}).\n`
    + '# MẤT KHÓA NÀY = MẤT số tài khoản khách và khóa Shopee/Resend đã lưu. Sao lưu .env ở nơi an toàn, không đưa lên git.\n'
    + `DATA_ENCRYPTION_KEY=${k}\n`;
  fs.appendFileSync(envFile || path.join(__dirname, '..', '.env'), line, { mode: 0o600 });
  process.env.DATA_ENCRYPTION_KEY = k;
  key = parseKey(k);
  return { created: true };
}

const isSealed = (v) => typeof v === 'string' && v.startsWith(PREFIX);

// purpose: tên loại dữ liệu ('bankInfo', 'setting:shopeeSecret'...), gắn vào bản mã để không đem bản mã loại này dùng cho loại khác
function seal(plain, purpose) {
  if (!key) throw new Error('Chưa khởi tạo khóa mã hoá (secretbox.init).');
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(purpose));
  const ct = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return PREFIX + [iv, c.getAuthTag(), ct].map((b) => b.toString('base64url')).join('.');
}

// Giá trị chưa mã hoá (dữ liệu cũ) trả về nguyên vẹn.
function open(value, purpose) {
  if (!isSealed(value)) return value;
  if (!key) throw new Error('Chưa khởi tạo khóa mã hoá (secretbox.init).');
  const [iv, tag, ct] = value.slice(PREFIX.length).split('.').map((s) => Buffer.from(s, 'base64url'));
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
    d.setAAD(Buffer.from(purpose));
    d.setAuthTag(tag);
    return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
  } catch {
    throw new Error(`Không giải mã được dữ liệu "${purpose}": DATA_ENCRYPTION_KEY trong .env không khớp với khóa đã dùng để mã hoá.`);
  }
}

const ready = () => !!key;

module.exports = { init, seal, open, isSealed, ready };
