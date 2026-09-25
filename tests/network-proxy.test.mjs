import test from 'node:test';
import assert from 'node:assert/strict';
import { proxyEnvironment } from '../scripts/network-proxy.mjs';

test('Windows proxy is inherited only when enabled and no explicit environment proxy exists', () => {
  const settings = { ProxyEnable: 1, ProxyServer: '127.0.0.1:7897' };
  const inherited = proxyEnvironment({}, settings);
  assert.equal(inherited.HTTPS_PROXY, 'http://127.0.0.1:7897/');
  assert.equal(inherited.HTTP_PROXY, inherited.HTTPS_PROXY);
  assert.match(inherited.NO_PROXY, /127\.0\.0\.1/);
  const explicit = { https_proxy: 'http://localhost:8000', NO_PROXY: 'example.com' };
  assert.equal(proxyEnvironment(explicit, settings), explicit);
  assert.deepEqual(proxyEnvironment({}, { ...settings, ProxyEnable: 0 }), {});
  assert.deepEqual(proxyEnvironment({}, undefined), {});
});

test('protocol-specific proxy settings preserve exclusions and do not use a SOCKS proxy for HTTPS', () => {
  const result = proxyEnvironment(
    { NO_PROXY: 'example.com' },
    {
      ProxyEnable: 1,
      ProxyServer: 'http=127.0.0.1:8080;https=127.0.0.1:8081;socks=127.0.0.1:1080',
    },
  );
  assert.equal(result.HTTP_PROXY, 'http://127.0.0.1:8080/');
  assert.equal(result.HTTPS_PROXY, 'http://127.0.0.1:8081/');
  assert.equal(result.NO_PROXY, 'example.com');
  assert.equal(
    proxyEnvironment({}, { ProxyEnable: 1, ProxyServer: 'socks=localhost:1080' }).HTTPS_PROXY,
    undefined,
  );
});
