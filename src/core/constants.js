// Adapted from cmliu/edgetunnel on 2026-12-28. See LICENSE and README.upstream.md.

const Version = '2026-12-15 15:09:14';
const EDT_版本号 = Number(String(Version).replace(/\D+/g, ''));

const WS早期数据最大字节 = 8 * 1024,
  WS早期数据最大头长度 = Math.ceil((WS早期数据最大字节 * 4) / 3) + 4;
const 上行合包目标字节 = 20 * 1024,
  上行队列最大字节 = 16 * 1024 * 1024,
  上行队列最大条目 = 4096;
const 下行Grain包字节 = 32 * 1024,
  下行Grain尾部阈值 = 512,
  下行Grain低水位字节 = Math.max(4096, 下行Grain尾部阈值 * 12),
  下行Grain最大等待轮次 = 4;

const upstream = Object.freeze({ proxyKey: 'PROXYIP', owner: 'cmliu' });
const 汇聚订阅_UA = 'v2rayN/edge' + 'tunnel (https://github.com/' + upstream.owner + '/edge' + 'tunnel)';

export {
  下行Grain包字节,
  WS早期数据最大头长度,
  WS早期数据最大字节,
  上行队列最大字节,
  上行队列最大条目,
  upstream,
  上行合包目标字节,
  下行Grain尾部阈值,
  下行Grain最大等待轮次,
  下行Grain低水位字节,
  汇聚订阅_UA,
  EDT_版本号,
};
