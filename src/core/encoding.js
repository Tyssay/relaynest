// Adapted from cmliu/edgetunnel on 2026-12-28. See LICENSE and README.upstream.md.

/**
 * 带秘钥的 Base64 编码
 * @param {string} plaintext - 原始明文字符串
 * @param {string} secret - 秘钥字符串（如 "KEY123"）
 * @returns {string} 经过秘钥处理的 Base64 字符串
 */
function base64SecretEncode(plaintext, secret) {
  const encoder = new TextEncoder();
  const data = encoder.encode(plaintext);
  const key = encoder.encode(secret);
  const mixed = new Uint8Array(data.length);

  for (let i = 0; i < data.length; i++) {
    mixed[i] = data[i] ^ key[i % key.length];
  }

  // 将 Uint8Array 转换为可被 btoa 处理的字符串
  let binary = '';
  for (let i = 0; i < mixed.length; i++) {
    binary += String.fromCharCode(mixed[i]);
  }
  return btoa(binary);
}

/**
 * 带秘钥的 Base64 解码
 * @param {string} encoded - 经秘钥处理过的 Base64 字符串
 * @param {string} secret - 秘钥字符串（必须与编码时相同）
 * @returns {string} 解码后的原始明文字符串
 */
function base64SecretDecode(encoded, secret) {
  const binary = atob(encoded);
  const mixed = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    mixed[i] = binary.charCodeAt(i);
  }

  const encoder = new TextEncoder();
  const key = encoder.encode(secret);
  const data = new Uint8Array(mixed.length);

  for (let i = 0; i < mixed.length; i++) {
    data[i] = mixed[i] ^ key[i % key.length];
  }

  const decoder = new TextDecoder();
  return decoder.decode(data);
}

function 掩码敏感信息(文本, 前缀长度 = 3, 后缀长度 = 2) {
  if (!文本 || typeof 文本 !== 'string') return 文本;
  if (文本.length <= 前缀长度 + 后缀长度) return 文本; // 如果长度太短，直接返回

  const 前缀 = 文本.slice(0, 前缀长度);
  const 后缀 = 文本.slice(-后缀长度);
  const 星号数量 = 文本.length - 前缀长度 - 后缀长度;

  return `${前缀}${'*'.repeat(星号数量)}${后缀}`;
}

async function MD5MD5(文本) {
  const 编码器 = new TextEncoder();

  const 第一次哈希 = await crypto.subtle.digest('MD5', 编码器.encode(文本));
  const 第一次哈希数组 = Array.from(new Uint8Array(第一次哈希));
  const 第一次十六进制 = 第一次哈希数组.map((字节) => 字节.toString(16).padStart(2, '0')).join('');

  const 第二次哈希 = await crypto.subtle.digest('MD5', 编码器.encode(第一次十六进制.slice(7, 27)));
  const 第二次哈希数组 = Array.from(new Uint8Array(第二次哈希));
  const 第二次十六进制 = 第二次哈希数组.map((字节) => 字节.toString(16).padStart(2, '0')).join('');

  return 第二次十六进制.toLowerCase();
}

async function 整理成数组(内容) {
  var 替换后的内容 = 内容.replace(/[	"'\r\n]+/g, ',').replace(/,+/g, ',');
  if (替换后的内容.charAt(0) == ',') 替换后的内容 = 替换后的内容.slice(1);
  if (替换后的内容.charAt(替换后的内容.length - 1) == ',')
    替换后的内容 = 替换后的内容.slice(0, 替换后的内容.length - 1);
  const 地址数组 = 替换后的内容.split(',');
  return 地址数组;
}

export { 整理成数组, MD5MD5, 掩码敏感信息, base64SecretDecode, base64SecretEncode };
