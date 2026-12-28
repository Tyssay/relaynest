// Adapted from cmliu/edgetunnel on 2026-12-28. See LICENSE and README.upstream.md.
import { MD5MD5, 整理成数组 } from '../core/encoding.js';
export async function resolveIdentity(env, url) {
  const 管理员密码 =
    env.ADMIN ||
    env.admin ||
    env.PASSWORD ||
    env.password ||
    env.pswd ||
    env.TOKEN ||
    env.KEY ||
    env.UUID ||
    env.uuid;
  const 加密秘钥 = env.KEY || '勿动此默认密钥，有需求请自行通过添加变量KEY进行修改';
  const userIDMD5 = await MD5MD5(管理员密码 + 加密秘钥);
  const uuidRegex = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/;
  const envUUID = env.UUID || env.uuid;
  const userID =
    envUUID && uuidRegex.test(envUUID)
      ? envUUID.toLowerCase()
      : [
          userIDMD5.slice(0, 8),
          userIDMD5.slice(8, 12),
          '4' + userIDMD5.slice(13, 16),
          '8' + userIDMD5.slice(17, 20),
          userIDMD5.slice(20),
        ].join('-');
  const hosts = env.HOST
    ? (await 整理成数组(env.HOST)).map(
        (h) =>
          h
            .toLowerCase()
            .replace(/^https?:\/\//, '')
            .split('/')[0]
            .split(':')[0],
      )
    : [url.hostname];
  const host = hosts[0];
  return { 管理员密码, 加密秘钥, userID, host, uuidRegex, envUUID };
}
