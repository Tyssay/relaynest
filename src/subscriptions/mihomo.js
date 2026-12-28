// JSON is valid YAML. Serialize rather than interpolating user-controlled fields into YAML.
export function mihomoProfile(domain, uuid, ips) {
  const proxies = [domain, ...ips].map((server, i) => ({
    name: i === 0 ? 'RelayNest · DNS' : 'CF · ' + server,
    type: 'vless',
    server,
    port: 443,
    uuid,
    tls: true,
    servername: domain,
    network: 'ws',
    'ws-opts': { path: '/', headers: { Host: domain } },
  }));
  return JSON.stringify(
    {
      mode: 'rule',
      proxies,
      'proxy-groups': [
        {
          name: 'RelayNest',
          type: 'url-test',
          proxies: proxies.map((p) => p.name),
          url: 'https://www.gstatic.com/generate_204',
          'expected-status': 204,
          interval: 300,
          timeout: 5000,
          tolerance: 30,
          lazy: false,
        },
      ],
      rules: ['MATCH,RelayNest'],
    },
    null,
    2,
  );
}
