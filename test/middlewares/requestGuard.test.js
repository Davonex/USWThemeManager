// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadConfig } from '../../src/config/index.js';
import { allowedHostnames, hostnameOf } from '../../src/middlewares/requestGuard.js';

describe('hostnameOf', () => {
  it('retire le port et les crochets IPv6', () => {
    assert.equal(hostnameOf('PC.local:3001'), 'pc.local');
    assert.equal(hostnameOf('[::1]:3001'), '::1');
    assert.equal(hostnameOf('127.0.0.1'), '127.0.0.1');
    assert.equal(hostnameOf(undefined), '');
  });
});

describe('allowedHostnames', () => {
  it('ce PC + ALLOWED_HOSTS', () => {
    const names = allowedHostnames(loadConfig({ ALLOWED_HOSTS: 'karaoke.lan' }));
    assert.deepEqual([...names].sort(), ['127.0.0.1', '::1', 'karaoke.lan', 'localhost']);
  });
});
