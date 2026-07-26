// Zero-dependency reverse proxy for LOCAL development / verification only.
// It implements the exact same routing rule as ./Caddyfile and ./nginx.conf,
// so you can run the whole integrated stack without installing nginx/Caddy or
// needing root for port 80.
//
//   POST /api/tasks  -> NestJS (:3000)   — the migrated endpoint
//   everything else  -> Play   (:9000)   — shell, assets, other /api/tasks verbs
//
// Run:  node proxy/dev-proxy.mjs      (listens on :8080 by default)
// In production you'd use the Caddyfile/nginx.conf instead — same rule.

import http from 'node:http';

const PLAY = { host: '127.0.0.1', port: 9000 };
const NEST = { host: '127.0.0.1', port: 3000 };
const LISTEN = Number(process.env.PROXY_PORT ?? 8080);

function upstreamFor(req) {
  const path = (req.url ?? '').split('?')[0];
  if (req.method === 'POST' && path === '/api/tasks') return NEST;
  return PLAY;
}

const server = http.createServer((req, res) => {
  const up = upstreamFor(req);
  const proxied = http.request(
    { host: up.host, port: up.port, method: req.method, path: req.url, headers: req.headers },
    (upRes) => {
      // Surface which backend served the request — handy when verifying.
      res.setHeader('x-upstream', up.port === NEST.port ? 'nest' : 'play');
      res.writeHead(upRes.statusCode ?? 502, upRes.headers);
      upRes.pipe(res);
    },
  );
  proxied.on('error', (err) => {
    res.writeHead(502, { 'content-type': 'text/plain' });
    res.end(`dev-proxy: upstream error: ${err.message}`);
  });
  req.pipe(proxied);
});

server.listen(LISTEN, () => {
  // eslint-disable-next-line no-console
  console.log(
    `[dev-proxy] :${LISTEN}  ->  POST /api/tasks = nest:${NEST.port}, else play:${PLAY.port}`,
  );
});
