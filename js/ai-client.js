/**
 * AI 代理前端客户端
 * - token 存 sessionStorage，刷新复用、过期重签、关闭标签页自动清空
 * - 支持 OpenAI / Anthropic 两种请求格式
 * - 支持流式 (SSE) 与非流式、GET 查询
 *
 * 下面已配置当前生产 Worker 的自定义域名；若更换部署地址再修改这两行。
 */

const ISSUER_URL = 'https://auth.dpsk.miaoxintechnology.com/token';
const PROXY_BASE = 'https://api.dpsk.miaoxintechnology.com';

const STORAGE_KEY = 'ai_proxy_token';
const REFRESH_AHEAD_MS = 60_000; // 距过期不足 60 秒时主动刷新
const DEFAULT_TOKEN_TTL_SECONDS = 1800;
const TOKEN_TIMEOUT_MS = 30_000;
const RESPONSE_TIMEOUT_MS = 120_000;
const STREAM_IDLE_TIMEOUT_MS = 120_000;
// finish_reason 已到但 [DONE]/usage 尾包尚未来时，只再等一小段；不能把最终 chunk 当断流报错。
const STREAM_FINISH_GRACE_MS = 1_500;

let refreshInFlight = null;

// DSH normal retry policy defaults (packages/llm/llm/src/retry-policy.ts plus
// llm-retry/src/index.ts): retry these provider-neutral failures up to five times
// after the first request, honoring a bounded provider Retry-After.
const RETRYABLE_FAILURE_CODES = Object.freeze([
  'EMPTY_RESPONSE',
  'INVALID_TOOL_ARGUMENTS',
  'RATE_LIMIT',
  'SERVER',
  'TIMEOUT',
  'TRANSPORT',
]);

function modelRequestError(message, code, details = {}) {
  const error = new Error(message || '模型请求失败');
  error.name = 'ModelRequestError';
  error.code = code || 'UNKNOWN';
  if (Number.isFinite(details.status)) error.status = details.status;
  if (Number.isFinite(details.providerRetryAfterMs) && details.providerRetryAfterMs > 0) {
    error.providerRetryAfterMs = details.providerRetryAfterMs;
  }
  return error;
}

function providerErrorFields(raw) {
  const envelope = raw && typeof raw === 'object' ? raw : {};
  const error = envelope.error && typeof envelope.error === 'object' ? envelope.error : envelope;
  if (typeof raw === 'string') return { message: raw, type: '', code: '' };
  return {
    message: typeof error.message === 'string' ? error.message : '',
    type: typeof error.type === 'string' ? error.type : '',
    code: typeof error.code === 'string' ? error.code : '',
  };
}

function parseRetryAfterMs(headers) {
  if (!headers || typeof headers.get !== 'function') return undefined;
  const milliseconds = Number.parseFloat(headers.get('retry-after-ms') ?? '');
  if (Number.isFinite(milliseconds)) return milliseconds > 0 ? milliseconds : undefined;
  const retryAfter = headers.get('retry-after');
  if (retryAfter === null || retryAfter === undefined || String(retryAfter).trim() === '') return undefined;
  const text = String(retryAfter).trim();
  const seconds = /^\d+(?:\.\d+)?$/.test(text) ? Number(text) * 1000 : Date.parse(text) - Date.now();
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

function isQuotaExceededText(detail) {
  return /\binsufficient[\s_-]+(?:quota|balance|credits?)\b/i.test(detail)
    || /\b(?:quota|usage[\s_-]+limit)[\s_-]+(?:exceeded|exhausted|reached)\b/i.test(detail)
    || /\bexceed(?:ed|s)?[\s_-]+(?:(?:your|the)[\s_-]+)?(?:current[\s_-]+)?quota\b/i.test(detail)
    || /\b(?:balance|credits?)[\s_-]+(?:exhausted|depleted)\b/i.test(detail)
    || /\bout[\s_-]+of[\s_-]+(?:credits?|budget)\b/i.test(detail);
}

function classifyProviderError(raw, status, headers, displayMessage) {
  const fields = providerErrorFields(raw);
  const detail = [fields.type, fields.code, fields.message].join(' ');
  let code;
  if (status === 401 || status === 403 || ['authentication_error', 'permission_error'].includes(fields.type)) code = 'AUTH';
  else if (isQuotaExceededText(detail) || status === 402) code = 'QUOTA';
  else if (status === 429 || fields.type === 'rate_limit_error') code = 'RATE_LIMIT';
  else if (/context[\s_-](?:length|window)[\s_-](?:exceed|overflow)|maximum context length|context length exceeded/i.test(detail)) code = 'CONTEXT_WINDOW_EXCEEDED';
  else if (status === 400 || status === 413 || fields.type === 'invalid_request_error') code = 'INVALID_REQUEST';
  else if ((typeof status === 'number' && status >= 500) || ['api_error', 'overloaded_error'].includes(fields.type)) code = 'SERVER';
  else code = typeof status === 'number' ? `HTTP_${status}` : 'SERVER';
  return modelRequestError(displayMessage || fields.message || '模型请求失败', code, {
    status,
    providerRetryAfterMs: parseRetryAfterMs(headers),
  });
}

// ==================== Token 管理 ====================

function getJwtExpMs(token) {
  try {
    if (typeof token !== 'string') return 0;
    const payloadB64 = token.split('.')[1];
    if (!payloadB64) return 0;
    const b64 = payloadB64.replace(/-/g, '+').replace(/_/g, '/');
    const pad = '='.repeat((4 - (b64.length % 4)) % 4);
    const binary = atob(b64 + pad);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof payload?.exp !== 'number' || !Number.isFinite(payload.exp)) return 0;
    return payload.exp * 1000;
  } catch {
    return 0;
  }
}

function readCachedToken() {
  let raw;
  try {
    raw = sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // 存储被禁用时仍可向签发端申请内存态 token
  }
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch {
    removeStoredToken();
    return null;
  }
}

function removeStoredToken() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // 隐私模式/存储被禁用：忽略
  }
}

function storeToken(token, expiresAt) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ token, expiresAt }));
  } catch {
    // 存储满/隐私模式：忽略，token 仍由本次调用返回
  }
}

async function issueToken() {
  // 签发接口是共享的：这里只给这一次签发设置等待上限，超时后清掉 refreshInFlight，
  // 下一次重试会重新签发，不会沿用已经卡死的请求。
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timedOut = false;
  const timer = controller ? setTimeout(() => { timedOut = true; controller.abort(); }, TOKEN_TIMEOUT_MS) : null;
  let res;
  try {
    res = await fetch(ISSUER_URL, { method: 'POST', ...(controller ? { signal: controller.signal } : {}) });
  } catch (error) {
    if (timedOut) throw modelRequestError('Token 签发超时，请稍后重试。', 'TIMEOUT');
    throw error;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
  if (!res.ok) throw new Error(`Token 签发失败: HTTP ${res.status}`);

  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error('Token 签发响应不是有效 JSON');
  }

  const token = data?.token;
  if (typeof token !== 'string' || token.length === 0) {
    throw new Error('签发响应缺少 token');
  }

  // 优先使用 JWT 自身的 exp；只有缺少可解析 exp 时才退回签发响应的 ttl。
  const jwtExpiresAt = getJwtExpMs(token);
  const ttl = Number(data.ttl);
  const ttlMs = Number.isFinite(ttl) && ttl > 0
    ? ttl * 1000
    : DEFAULT_TOKEN_TTL_SECONDS * 1000;
  const expiresAt = jwtExpiresAt || (Date.now() + ttlMs);

  storeToken(token, expiresAt);
  return token;
}

async function getToken() {
  const cached = readCachedToken();

  // 每次以 JWT payload.exp 为准，不信任可被同源脚本改写的 cached.expiresAt。
  if (typeof cached?.token === 'string') {
    const expiresAt = getJwtExpMs(cached.token);
    if (expiresAt - REFRESH_AHEAD_MS > Date.now()) {
      return cached.token;
    }
    removeStoredToken();
  }

  // 合并并发签发请求，避免多个首屏请求各自申请 token。
  if (!refreshInFlight) {
    refreshInFlight = issueToken().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

// getToken() 的 refreshInFlight 是全模块共用的：一个 TTS 或另一个请求可能也在等这次签发。
// 所以停止生成不能直接把签发请求 abort 掉；这里只让当前调用者撤回等待，后台签发照常结束，
// 下一个请求还能接着用。signal 触发后立刻 reject，页面不用等 token 到手才发现已经停了。
function awaitToken(signal) {
  if (!signal) return getToken();
  if (signal.aborted) return Promise.reject(modelRequestError('请求已取消', 'ABORTED'));
  return new Promise((resolve, reject) => {
    let settled = false;
    function finish(callback, value) {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      callback(value);
    }
    function onAbort() {
      finish(reject, modelRequestError('请求已取消', 'ABORTED'));
    }
    signal.addEventListener('abort', onAbort, { once: true });
    getToken().then(
      (token) => finish(resolve, token),
      (error) => finish(reject, error),
    );
  });
}

function clearToken() {
  removeStoredToken();
}

// ==================== 请求基础封装 ====================

function isRawRequestBody(body) {
  if (typeof body === 'string' || body === null || typeof body !== 'object') return false;
  if (typeof FormData !== 'undefined' && body instanceof FormData) return true;
  if (typeof Blob !== 'undefined' && body instanceof Blob) return true;
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return true;
  if (typeof ArrayBuffer !== 'undefined' && (body instanceof ArrayBuffer || ArrayBuffer.isView(body))) return true;
  if (typeof ReadableStream !== 'undefined' && body instanceof ReadableStream) return true;
  return false;
}

async function proxyRequest(path, { method = 'POST', body = null, extraHeaders = {}, signal = null } = {}) {
  // token 和 fetch 是两段等待。awaitToken 管前一段；拿完 token 若 signal 已 abort，
  // fetch 会自己拒绝，最终都归成 ABORTED；调用方的重试表白名单里没有它。
  const token = await awaitToken(signal);
  const headers = new Headers(extraHeaders);
  // 放在 extraHeaders 之后设置，调用方不能用额外的同名头覆盖 JWT。
  headers.set('Authorization', `Bearer ${token}`);

  const canHaveBody = method !== 'GET' && method !== 'HEAD';
  const rawBody = isRawRequestBody(body);
  const init = { method, headers };
  // 响应头最多等两分钟；超时只中止本次请求并归为可重试的 TIMEOUT。
  // controller 要一直连到外部 signal：拿到响应头之后用户点停止仍能中断正在读取的 body。
  let requestController = null;
  let headerTimedOut = false;
  let headerTimer = null;
  if (typeof AbortController === 'function') {
    requestController = new AbortController();
    if (signal) {
      if (signal.aborted) requestController.abort();
      else signal.addEventListener('abort', () => requestController.abort(), { once: true });
    }
    headerTimer = setTimeout(function () {
      headerTimedOut = true;
      requestController.abort();
    }, RESPONSE_TIMEOUT_MS);
    init.signal = requestController.signal;
  } else if (signal) {
    init.signal = signal;
  }
  if (canHaveBody && body !== null) {
    init.body = rawBody || typeof body === 'string' ? body : JSON.stringify(body);
  }
  // FormData/Blob/流等由 fetch 决定 Content-Type；FormData 必须保留自动生成的 boundary。
  if (canHaveBody && !rawBody && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res;
  try {
    res = await fetch(`${PROXY_BASE}${path}`, init);
  } catch (fetchError) {
    if (headerTimedOut) throw modelRequestError('模型请求等待响应超时，请稍后重试。', 'TIMEOUT');
    const aborted = fetchError && fetchError.name === 'AbortError';
    const timedOut = fetchError && fetchError.name === 'TimeoutError';
    throw modelRequestError(fetchError && fetchError.message ? fetchError.message : '模型请求网络连接失败',
      aborted ? 'ABORTED' : timedOut ? 'TIMEOUT' : 'TRANSPORT');
  } finally {
    if (headerTimer !== null) clearTimeout(headerTimer);
  }

  if (!res.ok) {
    if (res.status === 401) clearToken();
    throw await parseError(res);
  }
  return res;
}

async function parseError(res) {
  let raw = null;
  try {
    raw = await res.json();
  } catch {
    raw = null;
  }
  const fields = providerErrorFields(raw);
  const message = `HTTP ${res.status}${fields.message ? `: ${fields.message}` : ''}`;
  return classifyProviderError(raw, res.status, res.headers, message);
}

// ==================== SSE 流式解析 ====================

async function parseSSE(body, onChunk, options = {}) {
  if (!body || typeof body.getReader !== 'function') {
    throw new Error('流式响应缺少可读 body');
  }

  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let completed = false;
  const idleTimeoutMs = Number(options.idleTimeoutMs) > 0 ? Number(options.idleTimeoutMs) : 0;
  const finishGraceMs = Number(options.finishGraceMs) > 0 ? Number(options.finishGraceMs) : 0;
  let terminalDeadline = 0;

  async function readWithTimeout(timeoutMs) {
    let timer = null;
    try {
      return await Promise.race([
        reader.read(),
        new Promise(function (_, reject) {
          timer = setTimeout(function () {
            reject(modelRequestError('模型在 ' + Math.max(1, Math.round(timeoutMs / 1000)) + ' 秒内没有返回新数据，已超时。', 'TIMEOUT'));
          }, timeoutMs);
        }),
      ]);
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  async function handleLine(rawLine) {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (!line.startsWith('data:')) return false;

    const payload = line.slice(5).trim();
    if (!payload) return false;
    if (payload === '[DONE]') return true;

    let chunk;
    try {
      chunk = JSON.parse(payload);
    } catch {
      return false; // 非 JSON 的 data 行按协议无关内容忽略
    }
    // 不吞掉 onChunk/onDelta 抛出的异常。
    await onChunk(chunk);
    return false;
  }

  try {
    while (true) {
      const terminal = typeof options.isTerminal === 'function' && options.isTerminal() === true;
      if (terminal && !terminalDeadline) terminalDeadline = Date.now() + finishGraceMs;
      // 这是“收到 finish_reason 后总共再等多久”的绝对期限，不是每次 read 重置的 idle：
      // 即使代理仍不断发心跳/注释行但不发 [DONE]，满宽限期也必须收尾，不能被心跳续命。
      const readTimeoutMs = terminal ? Math.max(0, terminalDeadline - Date.now()) : idleTimeoutMs;
      if (terminal && readTimeoutMs === 0) {
        try {
          await reader.cancel();
        } catch {
          // 流已经关闭时 cancel 会拒绝，不影响已经把正文收完的结果。
        }
        completed = true;
        break;
      }
      let read;
      try {
        read = readTimeoutMs > 0 ? await readWithTimeout(readTimeoutMs) : await reader.read();
      } catch (readError) {
        // 已收到 finish_reason，只差可选的 usage/[DONE] 尾包；宽限期到就按正常结束收尾。
        if (terminal && readError && readError.code === 'TIMEOUT') {
          try {
            await reader.cancel();
          } catch {
            // 流已经关闭时 cancel 会拒绝，不影响已经把正文收完的结果。
          }
          completed = true;
          break;
        }
        // DOMException 的 code 是数字（AbortError 一般是 20）。早先写成 `readError.code` 会把
        // 用户点停止抛出的浏览器异常原样漏出去；只认字符串业务码或我们挂的 stale 标记，
        // 剩下的 AbortError/TimeoutError 统一压成下面两个模型错误码。
        if (readError && ((typeof readError.code === 'string' && readError.code) || readError.aiStaleRequest)) throw readError;
        const aborted = readError && readError.name === 'AbortError';
        const timedOut = readError && readError.name === 'TimeoutError';
        throw modelRequestError(readError && readError.message ? readError.message : '流式响应连接中断',
          aborted ? 'ABORTED' : timedOut ? 'TIMEOUT' : 'TRANSPORT');
      }
      const { done, value } = read;
      if (done) {
        // 刷新 TextDecoder 并处理没有尾随换行符的最后一行。
        buffer += decoder.decode();
        if (buffer) await handleLine(buffer);
        completed = true;
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (await handleLine(line)) {
          completed = true;
          try {
            await reader.cancel();
          } catch {
            // 服务端可能已经关闭流
          }
          return;
        }
      }
    }
  } finally {
    if (!completed) {
      try {
        await reader.cancel();
      } catch {
        // 已关闭的流无需再次取消
      }
    }
    try {
      reader.releaseLock();
    } catch {
      // 忽略释放时的竞态
    }
  }
}

function streamErrorMessage(error, fallback) {
  if (typeof error === 'string' && error) return error;
  if (error && typeof error.message === 'string' && error.message) return error.message;
  return fallback;
}

// ==================== OpenAI 格式 ====================

function openAIBody(messages, options, stream) {
  const { model = 'deepseek-flash', stream: _ignoredStream, ...params } = options;
  return {
    ...params,
    model,
    messages,
    ...(stream ? { stream: true } : {}),
  };
}

export async function openAIChat(messages, options = {}) {
  const res = await proxyRequest('/openai/v1/chat/completions', {
    method: 'POST',
    body: openAIBody(messages, options, false),
  });
  return res.json();
}

export async function chatOpenAI(messages, model = 'deepseek-flash', options = {}) {
  const data = await openAIChat(messages, {
    ...options,
    model: options.model ?? model,
  });
  return data.choices?.[0]?.message?.content ?? '';
}

export async function openAIChatStream(messages, options = {}, handlers = {}) {
  // signal 放在 handlers 而不是 options：options 会被 openAIBody 展开进请求体，
  // AbortSignal 不能 JSON 序列化；混进 options 既会脏请求体，改名或复制 options 时也容易丢。
  const signal = handlers.signal || null;
  const res = await proxyRequest('/openai/v1/chat/completions', {
    method: 'POST',
    body: openAIBody(messages, options, true),
    signal,
  });

  let text = '';
  let reasoningContent = '';
  let id = '';
  let model = options.model ?? 'deepseek-flash';
  let created;
  let systemFingerprint;
  let finishReason = null;
  let usage;
  const toolCalls = new Map();

  await parseSSE(res.body, (chunk) => {
    if (chunk?.error) {
      throw classifyProviderError(chunk.error, undefined, undefined, streamErrorMessage(chunk.error, 'OpenAI 流式响应返回错误'));
    }
    handlers.onEvent?.(chunk);

    if (typeof chunk?.id === 'string') id = chunk.id;
    if (typeof chunk?.model === 'string') model = chunk.model;
    if (typeof chunk?.created === 'number') created = chunk.created;
    if (typeof chunk?.system_fingerprint === 'string') {
      systemFingerprint = chunk.system_fingerprint;
    }
    if (chunk?.usage) usage = chunk.usage;

    const choice = chunk?.choices?.[0];
    if (!choice) return;
    if (choice.finish_reason) finishReason = choice.finish_reason;
    const delta = choice.delta ?? {};

    if (typeof delta.content === 'string' && delta.content) {
      text += delta.content;
      handlers.onTextDelta?.(delta.content, chunk);
    }
    if (typeof delta.reasoning_content === 'string' && delta.reasoning_content) {
      reasoningContent += delta.reasoning_content;
      handlers.onReasoningDelta?.(delta.reasoning_content, chunk);
    }
    if (Array.isArray(delta.tool_calls)) {
      for (const part of delta.tool_calls) {
        const index = Number.isInteger(part?.index) ? part.index : 0;
        let toolCall = toolCalls.get(index);
        if (!toolCall) {
          toolCall = { id: '', type: 'function', function: { name: '', arguments: '' } };
          toolCalls.set(index, toolCall);
        }
        if (part.id) toolCall.id = part.id;
        if (part.type) toolCall.type = part.type;
        if (part.function?.name) toolCall.function.name += part.function.name;
        if (part.function?.arguments) {
          toolCall.function.arguments += part.function.arguments;
        }
        handlers.onToolCallDelta?.(part, chunk);
      }
    }
  }, {
    idleTimeoutMs: handlers.idleTimeoutMs ?? STREAM_IDLE_TIMEOUT_MS,
    finishGraceMs: handlers.finishGraceMs ?? STREAM_FINISH_GRACE_MS,
    isTerminal: function () { return finishReason !== null; },
  });

  for (const toolCall of toolCalls.values()) {
    try {
      const parsedArguments = JSON.parse(toolCall.function.arguments || '{}');
      if (!parsedArguments || typeof parsedArguments !== 'object' || Array.isArray(parsedArguments)) {
        throw new Error('tool arguments must be a JSON object');
      }
    } catch {
      throw modelRequestError('模型返回了无效的工具调用参数。', 'INVALID_TOOL_ARGUMENTS');
    }
  }
  if (!text.trim() && toolCalls.size === 0) {
    throw modelRequestError('模型没有返回正文内容。', 'EMPTY_RESPONSE');
  }

  const message = {
    role: 'assistant',
    content: text || (toolCalls.size > 0 ? null : ''),
  };
  if (reasoningContent) message.reasoning_content = reasoningContent;
  if (toolCalls.size > 0) {
    message.tool_calls = [...toolCalls.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, toolCall]) => toolCall);
  }

  const result = {
    id,
    object: 'chat.completion',
    created,
    model,
    choices: [{ index: 0, message, finish_reason: finishReason }],
  };
  if (usage) result.usage = usage;
  if (systemFingerprint) result.system_fingerprint = systemFingerprint;
  return result;
}

export async function chatOpenAIStream(messages, model = 'deepseek-flash', onDelta) {
  return openAIChatStream(
    messages,
    { model },
    { onTextDelta: onDelta },
  );
}

export async function listOpenAIModels() {
  const res = await proxyRequest('/openai/v1/models', { method: 'GET' });
  const data = await res.json();
  return (data.data || []).map((model) => model.id);
}

// ==================== Anthropic 格式 ====================

const ANTHROPIC_VERSION = '2023-06-01';

function anthropicBody(messages, opts, stream) {
  const {
    model = 'deepseek-flash',
    system,
    maxTokens,
    max_tokens,
    thinking,
    stream: _ignoredStream,
    ...params
  } = opts;
  const body = {
    ...params,
    model,
    max_tokens: max_tokens ?? maxTokens ?? 1024,
    messages,
  };
  if (system !== undefined) body.system = system;
  body.thinking = thinking === undefined ? { type: 'disabled' } : thinking;
  if (stream) body.stream = true;
  return body;
}

function anthropicText(data) {
  return (data.content || [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('');
}

function hasAnthropicNonThinkingContent(data) {
  return (data.content || []).some(
    (block) => block.type !== 'thinking' && block.type !== 'redacted_thinking',
  );
}

export async function anthropicMessage(messages, opts = {}) {
  const res = await proxyRequest('/anthropic/v1/messages', {
    method: 'POST',
    body: anthropicBody(messages, opts, false),
    extraHeaders: { 'anthropic-version': ANTHROPIC_VERSION },
  });
  return res.json();
}

export async function chatAnthropic(messages, opts = {}) {
  const data = await anthropicMessage(messages, opts);
  const text = anthropicText(data);
  if (!text && data.stop_reason === 'max_tokens' && !hasAnthropicNonThinkingContent(data)) {
    throw new Error('Anthropic 响应在生成可见文本前达到 max_tokens 上限（可能只产生了思考内容）；请增大 maxTokens 或设置 thinking: { type: "disabled" }。');
  }
  return text;
}

export async function anthropicMessageStream(messages, opts = {}, handlers = {}) {
  const res = await proxyRequest('/anthropic/v1/messages', {
    method: 'POST',
    body: anthropicBody(messages, opts, true),
    extraHeaders: { 'anthropic-version': ANTHROPIC_VERSION },
  });

  const blocks = new Map();
  const partialJson = new Map();
  const finalized = new Set();
  let message = { role: 'assistant', content: [] };
  let usage;
  let sawMessageStop = false;

  function ensureBlock(index, type) {
    let block = blocks.get(index);
    if (!block) {
      if (type === 'thinking') {
        block = { type: 'thinking', thinking: '' };
      } else if (type === 'tool_use') {
        block = { type: 'tool_use', id: '', name: '', input: {} };
      } else {
        block = { type: 'text', text: '' };
      }
      blocks.set(index, block);
      if (block.type === 'tool_use' || block.type === 'server_tool_use') {
        if (!partialJson.has(index)) partialJson.set(index, '');
      }
    }
    return block;
  }

  function finalizeBlock(index) {
    if (finalized.has(index)) return;
    const block = blocks.get(index);
    if (!block) return;
    if (block.type === 'tool_use' || block.type === 'server_tool_use') {
      const rawJson = partialJson.get(index) ?? '';
      if (rawJson) {
        try {
          block.input = JSON.parse(rawJson);
        } catch (error) {
          throw new Error(`Anthropic 工具调用参数不是有效 JSON（${block.name || 'unknown'}）：${error.message}`);
        }
      } else if (block.input === undefined || block.input === null) {
        block.input = {};
      }
    }
    finalized.add(index);
    handlers.onContentBlockStop?.(block, index);
  }

  await parseSSE(res.body, (chunk) => {
    // DeepSeek 的 Anthropic SSE 可能发送无名错误帧：只有 error 字段，没有 type。
    if (chunk?.type === 'error' || chunk?.error) {
      throw classifyProviderError(chunk.error || chunk, undefined, undefined, streamErrorMessage(chunk.error, 'Anthropic 流式响应返回错误'));
    }
    handlers.onEvent?.(chunk);

    if (chunk?.type === 'message_start') {
      if (chunk.message && typeof chunk.message === 'object') {
        const { content, usage: startedUsage, ...meta } = chunk.message;
        message = { ...message, ...meta };
        if (startedUsage) usage = { ...(usage ?? {}), ...startedUsage };
        if (Array.isArray(content)) {
          content.forEach((block, index) => blocks.set(index, { ...block }));
        }
      }
      return;
    }

    if (chunk?.type === 'content_block_start') {
      const index = Number.isInteger(chunk.index) ? chunk.index : blocks.size;
      const initial = chunk.content_block ?? { type: 'text', text: '' };
      let block = blocks.get(index);
      if (!block) {
        block = { ...initial };
        blocks.set(index, block);
      } else {
        Object.assign(block, initial);
      }
      if (block.type === 'text' && typeof block.text !== 'string') block.text = '';
      if (block.type === 'thinking' && typeof block.thinking !== 'string') block.thinking = '';
      if (block.type === 'tool_use' || block.type === 'server_tool_use') {
        if (!partialJson.has(index)) partialJson.set(index, '');
        if (block.input === undefined || block.input === null) block.input = {};
      }
      handlers.onContentBlockStart?.(block, chunk);
      return;
    }

    if (chunk?.type === 'content_block_delta') {
      const index = Number.isInteger(chunk.index) ? chunk.index : 0;
      const delta = chunk.delta ?? {};
      const kind = delta.type;
      const fallbackType = (
        kind === 'thinking_delta' || kind === 'signature_delta'
          ? 'thinking'
          : kind === 'input_json_delta'
            ? 'tool_use'
            : 'text'
      );
      const block = ensureBlock(index, fallbackType);

      if (kind === 'text_delta') {
        const text = typeof delta.text === 'string' ? delta.text : '';
        if (text) {
          block.text = (block.text ?? '') + text;
          handlers.onTextDelta?.(text, chunk);
        }
      } else if (kind === 'thinking_delta') {
        const thinking = typeof delta.thinking === 'string' ? delta.thinking : '';
        if (thinking) {
          block.thinking = (block.thinking ?? '') + thinking;
          handlers.onThinkingDelta?.(thinking, chunk);
        }
      } else if (kind === 'input_json_delta') {
        const partial = typeof delta.partial_json === 'string' ? delta.partial_json : '';
        if (partial) {
          partialJson.set(index, (partialJson.get(index) ?? '') + partial);
          handlers.onToolInputDelta?.(partial, chunk);
        }
      } else if (kind === 'signature_delta') {
        if (typeof delta.signature === 'string') {
          block.signature = (block.signature ?? '') + delta.signature;
        }
      }
      handlers.onContentBlockDelta?.(delta, chunk);
      return;
    }

    if (chunk?.type === 'content_block_stop') {
      const index = Number.isInteger(chunk.index) ? chunk.index : 0;
      finalizeBlock(index);
      return;
    }

    if (chunk?.type === 'message_delta') {
      if (chunk.delta?.stop_reason !== undefined) message.stop_reason = chunk.delta.stop_reason;
      if (chunk.delta?.stop_sequence !== undefined) message.stop_sequence = chunk.delta.stop_sequence;
      if (chunk.usage) usage = { ...(usage ?? {}), ...chunk.usage };
      return;
    }

    if (chunk?.type === 'message_stop') {
      sawMessageStop = true;
      return;
    }
  }, {
    idleTimeoutMs: handlers.idleTimeoutMs ?? STREAM_IDLE_TIMEOUT_MS,
    finishGraceMs: handlers.finishGraceMs ?? STREAM_FINISH_GRACE_MS,
    isTerminal: function () { return sawMessageStop; },
  });

  const orderedIndexes = [...blocks.keys()].sort((a, b) => a - b);
  for (const index of orderedIndexes) finalizeBlock(index);
  if (!sawMessageStop) {
    throw new Error('Anthropic 流在收到 message_stop 前结束，响应可能不完整。');
  }
  message.content = orderedIndexes.map((index) => blocks.get(index));
  if (!message.type) message.type = 'message';
  if (!message.role) message.role = 'assistant';
  if (!message.model) message.model = opts.model ?? 'deepseek-flash';
  if (usage) message.usage = usage;
  return message;
}

export async function chatAnthropicStream(messages, opts = {}, onDelta) {
  const result = await anthropicMessageStream(messages, opts, { onTextDelta: onDelta });
  const text = anthropicText(result);
  if (
    !text
    && result.stop_reason === 'max_tokens'
    && !hasAnthropicNonThinkingContent(result)
  ) {
    throw new Error('Anthropic 流在生成可见文本前达到 max_tokens 上限（可能只产生了思考内容）；请增大 maxTokens 或设置 thinking: { type: "disabled" }。');
  }
  return result;
}

export async function listAnthropicModels() {
  const res = await proxyRequest('/anthropic/v1/models', {
    method: 'GET',
    extraHeaders: { 'anthropic-version': ANTHROPIC_VERSION },
  });
  const data = await res.json();
  return (data.data || []).map((model) => model.id);
}

// ==================== DeepSeek Tools API (/v1/tools/*) ====================

export async function deepseekToolRequest(tool, { method = 'POST', body = null, extraHeaders = {}, signal = null } = {}) {
  if (typeof tool !== 'string' || !tool.trim()) {
    throw new TypeError('DeepSeek tool name/path must be a non-empty string');
  }
  return proxyRequest(`/tools/${tool.replace(/^\/+/, '')}`, {
    method,
    body,
    extraHeaders,
    signal,
  });
}

function unwrapToolJson(data) {
  if (data?.error) {
    const msg = typeof data.error === 'string' ? data.error : data.error.message;
    throw new Error(msg || JSON.stringify(data.error));
  }
  return data;
}

export async function deepseekSearch(params) {
  const res = await deepseekToolRequest('search', { body: params });
  return unwrapToolJson(await res.json());
}

export async function deepseekFetch(params) {
  const res = await deepseekToolRequest('fetch', { body: params });
  return unwrapToolJson(await res.json());
}

export async function deepseekOCR(file, { purpose = 'text_recognition', filename, extraHeaders = {} } = {}) {
  const form = new FormData();
  form.append('purpose', purpose);
  if (filename) form.append('file', file, filename);
  else form.append('file', file);
  const res = await deepseekToolRequest('ocr', { body: form, extraHeaders });
  return unwrapToolJson(await res.json());
}

export async function deepseekASR(file, { filename, extraHeaders = {} } = {}) {
  const form = new FormData();
  if (filename) form.append('file', file, filename);
  else form.append('file', file);
  const res = await deepseekToolRequest('asr', { body: form, extraHeaders });
  return unwrapToolJson(await res.json());
}

// TTS 返回音频二进制流，保留原始 Response，调用方按需使用 blob()/arrayBuffer()/body。
export async function deepseekTTS(params, { signal = null, extraHeaders = {} } = {}) {
  return deepseekToolRequest('tts', { body: params, signal, extraHeaders });
}

export { getToken, clearToken, proxyRequest, parseSSE, RETRYABLE_FAILURE_CODES, modelRequestError, parseRetryAfterMs, classifyProviderError };
