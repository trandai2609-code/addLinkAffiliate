// Gọi API của các hãng AI bằng HTTP trực tiếp (không cần cài SDK), cùng một giao diện cho mọi hãng:
//   listModels(provider, key)                      -> [{ id, label }]
//   chat(provider, { key, model, system, prompt }) -> { text, tokensIn, tokensOut }
// Địa chỉ API cố định trong code: quản trị không nhập URL, nên key không thể bị gửi nhầm sang máy chủ lạ.
const TIMEOUT = 120_000;
const MAX_TOKENS = 16_000; // gồm cả phần "suy nghĩ" của các model suy luận

// Lỗi từ phía AI (key, hạn mức, mạng...), nội dung hiện được cho quản trị
class AiError extends Error {
  constructor(msg) { super(msg); this.status = 400; }
}

const bearer = (key) => ({ Authorization: `Bearer ${key}` });
const chatCompletions = (base) => ({
  models: async (call) => (await call(`${base}/models`)).data.map((m) => ({ id: m.id, label: m.id })),
  chat: async (call, { model, system, prompt }) => {
    const r = await call(`${base}/chat/completions`, {
      model, max_completion_tokens: MAX_TOKENS,
      messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
    });
    const c = r.choices?.[0] || {};
    if (c.message?.refusal || c.finish_reason === 'content_filter') throw new AiError('AI từ chối trả lời yêu cầu này. Thử viết lại nội dung.');
    return { text: c.message?.content, cut: c.finish_reason === 'length', tokensIn: r.usage?.prompt_tokens, tokensOut: r.usage?.completion_tokens };
  },
});

const PROVIDERS = {
  claude: {
    label: 'Claude', company: 'Anthropic', keyUrl: 'https://platform.claude.com/settings/keys', suggest: 'claude-opus-5-6',
    headers: (key) => ({ 'x-api-key': key, 'anthropic-version': '2023-06-01' }),
    models: async (call) => (await call('https://api.anthropic.com/v1/models?limit=100')).data.map((m) => ({ id: m.id, label: m.display_name || m.id })),
    chat: async (call, { model, system, prompt }) => {
      const r = await call('https://api.anthropic.com/v1/messages', { model, max_tokens: MAX_TOKENS, system, messages: [{ role: 'user', content: prompt }] });
      if (r.stop_reason === 'refusal') throw new AiError('AI từ chối trả lời yêu cầu này. Thử viết lại nội dung.');
      return {
        text: (r.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(''),
        cut: r.stop_reason === 'max_tokens', tokensIn: r.usage?.input_tokens, tokensOut: r.usage?.output_tokens,
      };
    },
  },
  grok: { label: 'Grok', company: 'xAI', keyUrl: 'https://console.x.ai', suggest: '', headers: bearer, ...chatCompletions('https://api.x.ai/v1') },
  chatgpt: { label: 'ChatGPT', company: 'OpenAI', keyUrl: 'https://platform.openai.com/api-keys', suggest: '', headers: bearer, ...chatCompletions('https://api.openai.com/v1') },
  gemini: {
    label: 'Gemini', company: 'Google', keyUrl: 'https://aistudio.google.com/apikey', suggest: '',
    headers: (key) => ({ 'x-goog-api-key': key }),
    models: async (call) => ((await call('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200')).models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => ({ id: m.name.replace(/^models\//, ''), label: m.displayName || m.name })),
    chat: async (call, { model, system, prompt }) => {
      const r = await call(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: MAX_TOKENS },
      });
      const c = r.candidates?.[0];
      if (r.promptFeedback?.blockReason || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST'].includes(c?.finishReason)) throw new AiError('AI từ chối trả lời yêu cầu này. Thử viết lại nội dung.');
      return {
        text: (c?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join(''),
        cut: c?.finishReason === 'MAX_TOKENS', tokensIn: r.usageMetadata?.promptTokenCount,
        tokensOut: (r.usageMetadata?.candidatesTokenCount || 0) + (r.usageMetadata?.thoughtsTokenCount || 0),
      };
    },
  },
};
// Model không dùng để trò chuyện (tạo ảnh, giọng nói, vector…)
const NOT_CHAT = /embed|whisper|tts|audio|realtime|transcri|dall-e|image|imagine|video|sora|moderation|babbage|davinci|instruct|codex|search|veo|imagen/i;

function caller(p, key) {
  return async (url, body) => {
    let res;
    try {
      res = await fetch(url, {
        method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(body ? TIMEOUT : 20_000),
        headers: { ...p.headers(key), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const text = await res.text();
      let data = {};
      try { data = JSON.parse(text); } catch {}
      if (res.ok) return data;
      throw new AiError(explain(p, res.status, data, key));
    } catch (e) {
      if (e instanceof AiError) throw e;
      throw new AiError(e.name === 'TimeoutError' ? `${p.label} không phản hồi kịp. Thử lại sau.` : `Không kết nối được tới ${p.label}. Kiểm tra mạng của máy chủ.`);
    }
  };
}
// Đổi lỗi của hãng sang lời dễ hiểu; không để lộ key trong thông báo
function explain(p, status, data, key) {
  const raw = data.error?.message || (typeof data.error === 'string' ? data.error : '') || data.message || '';
  const msg = String(raw).split(key).join('••••').replace(/\s+/g, ' ').slice(0, 250);
  if (status === 401 || /api key/i.test(msg)) return `API key ${p.label} không đúng hoặc đã bị thu hồi.`;
  if (/credit|billing|quota|spending/i.test(msg) || status === 402) return `Tài khoản ${p.label} hết hạn mức hoặc chưa nạp tiền. Kiểm tra mục thanh toán của ${p.company}.`;
  if (status === 429) return `${p.label} đang giới hạn số lần gọi. Đợi một lát rồi thử lại.`;
  if (status === 403) return `API key ${p.label} không có quyền dùng model này${msg ? `: ${msg}` : '.'}`;
  if (status === 404) return `${p.label} không có model này. Bấm "Tải danh sách model" để chọn lại.`;
  if (status >= 500) return `${p.label} đang gặp sự cố (mã ${status}). Thử lại sau.`;
  return `${p.label} báo lỗi (mã ${status})${msg ? `: ${msg}` : '.'}`;
}

async function listModels(provider, key) {
  const p = PROVIDERS[provider];
  const list = await p.models(caller(p, key));
  return list.filter((m) => !NOT_CHAT.test(m.id)).sort((a, b) => a.id.localeCompare(b.id));
}
async function chat(provider, { key, model, system, prompt }) {
  const p = PROVIDERS[provider];
  const r = await p.chat(caller(p, key), { model, system, prompt });
  const text = String(r.text || '').trim();
  if (!text) throw new AiError(r.cut ? `${p.label} dùng hết giới hạn độ dài mà chưa trả lời xong. Rút ngắn nội dung hoặc chọn model khác.` : `${p.label} trả về nội dung trống. Thử lại.`);
  return { text, cut: !!r.cut, tokensIn: Number(r.tokensIn) || 0, tokensOut: Number(r.tokensOut) || 0 };
}

module.exports = { PROVIDERS, listModels, chat, AiError };
