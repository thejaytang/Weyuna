// What server.js and src/ ask of Node.js, in a browser page. Only what they use.
import { Buffer } from 'buffer/';
import { sha256 } from 'js-sha256';

// The one encoding of Node.js this Buffer lacks.
const { toString } = Buffer.prototype, { from } = Buffer;
Buffer.prototype.toString = function (as, ...rest) {
  return as === 'base64url' ? toString.call(this, 'base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : toString.call(this, as, ...rest);
};
Buffer.from = (v, as, ...rest) => (as === 'base64url' ? from.call(Buffer, v.replace(/-/g, '+').replace(/_/g, '/'), 'base64') : from.call(Buffer, v, as, ...rest));

// Whose request is being worked on. Node.js carries it through promises and timers by itself; here both are told to.
let current;
const carried = (fn) => {
  if (typeof fn !== 'function') return fn;
  const mine = current;
  return function (...args) {
    const before = current;
    current = mine;
    try { return fn.apply(this, args); } finally { current = before; }
  };
};
export class AsyncLocalStorage {
  run(value, fn) {
    const before = current;
    current = value;
    try { return fn(); } finally { current = before; }
  }
  getStore() { return current; }
}
const then = Promise.prototype.then;
Promise.prototype.then = function (done, failed) { return then.call(this, carried(done), carried(failed)); };

class Timer {
  constructor(id, clear) { Object.assign(this, { id, clear }); }
  unref() { return this; }
  ref() { return this; }
}
export const setTimeout = (fn, ms, ...args) => new Timer(globalThis.setTimeout(carried(fn), Math.min(ms ?? 0, 2 ** 31 - 1), ...args), globalThis.clearTimeout.bind(globalThis));
export const setImmediate = (fn, ...args) => setTimeout(fn, 0, ...args);
export const setInterval = (fn, ms, ...args) => new Timer(globalThis.setInterval(carried(fn), ms, ...args), globalThis.clearInterval.bind(globalThis));
export const clearTimeout = (timer) => timer?.clear?.(timer.id);
export const clearInterval = clearTimeout;
export const process = { argv: [], env: {}, platform: 'browser' };
export { Buffer };

// node:crypto
export const randomBytes = (n) => Buffer.from(crypto.getRandomValues(new Uint8Array(n)));
export const randomUUID = () => {
  const b = randomBytes(16);
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  return b.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
};
const hashed = (hash) => ({ update(v) { hash.update(v); return this; }, digest: (as) => { const b = Buffer.from(hash.arrayBuffer()); return as ? b.toString(as) : b; } });
export const createHash = () => hashed(sha256.create());
export const createHmac = (_, key) => hashed(sha256.hmac.create(key));

// node:path, node:url, node:os, node:fs, node:zlib: nothing is read from or written to a disk, and nothing is compressed.
export const join = (...parts) => parts.filter(Boolean).join('/').replace(/\/+/g, '/');
export const resolve = join;
export const relative = (from, to) => to.replace(`${from}/`, '');
export const isAbsolute = (path) => path.startsWith('/');
export const extname = (path) => /\.[^./]*$/.exec(path)?.[0] ?? '';
export const dirname = (path) => path.replace(/\/[^/]*$/, '');
export const fileURLToPath = () => '/';
export const pathToFileURL = (path) => new URL(`file:///${path}`);
export const networkInterfaces = () => ({});
export const constants = {};
const noDisk = async () => { throw Object.assign(new Error('There is no disk here'), { code: 'ENOENT' }); };
export { noDisk as mkdir, noDisk as readFile, noDisk as stat, noDisk as writeFile, noDisk as copyFile, noDisk as lstat, noDisk as open, noDisk as readdir, noDisk as rename, noDisk as rm, noDisk as unlink };
export const createBrotliCompress = noDisk, connect = noDisk;
export const gzipSync = (v) => v;

// node:http: a server is its handler; `ask` is the network.
class Emitter {
  handlers = new Map();
  on(type, fn) { this.handlers.set(type, [...(this.handlers.get(type) ?? []), fn]); return this; }
  once(type, fn) { const one = (...args) => { this.off(type, one); fn(...args); }; return this.on(type, one); }
  off(type, fn) { this.handlers.set(type, (this.handlers.get(type) ?? []).filter((v) => v !== fn)); return this; }
  emit(type, ...args) { for (const fn of [...(this.handlers.get(type) ?? [])]) fn(...args); }
}
// node:stream: what a file in memory is sent with.
export const Readable = { from: (pieces) => Object.assign(new Emitter(), { pieces }) };
export function pipeline(stream, response, done) {
  for (const piece of stream.pieces) response.write(piece);
  response.end();
  stream.emit('close');
  done();
}

export const createServer = (handler) => ({ handler });

// Sends one request. `sink` hears the head once, each part, and the end. Returns what hangs up.
export function ask(server, { method = 'GET', url, headers = {}, body }, sink) {
  const request = Object.assign(new Emitter(), { method, url, headers: { host: '127.0.0.1:3000', ...headers }, socket: { remoteAddress: '127.0.0.1' } });
  const head = {};
  const response = Object.assign(new Emitter(), {
    req: request, headersSent: false, writableEnded: false, writableLength: 0, destroyed: false,
    setHeader(name, value) { head[name.toLowerCase()] = value; },
    appendHeader(name, value) { (head[name.toLowerCase()] ??= []).push(value); },
    writeHead(status, more = {}) {
      for (const [name, value] of Object.entries(more)) head[name.toLowerCase()] = String(value);
      this.headersSent = true;
      sink.head(status, head);
      return this;
    },
    write(part) {
      if (!this.headersSent) this.writeHead(200);
      sink.part(part);
      return true;
    },
    end(part) {
      if (this.writableEnded) return;
      if (!this.headersSent) this.writeHead(200);
      if (part !== undefined && part !== null) sink.part(part);
      this.writableEnded = true;
      sink.end();
      this.emit('close');
    },
    destroy() { this.destroyed = true; hangUp(); },
  });
  const hangUp = () => { request.emit('close'); response.emit('close'); };
  // The body waits until someone listens for it, as Node.js keeps it.
  const { on } = request;
  request.on = (type, fn) => {
    on.call(request, type, fn);
    if (type === 'data') queueMicrotask(() => { if (body?.length) request.emit('data', Buffer.from(body)); request.emit('end'); });
    return request;
  };
  server.handler(request, response);
  return hangUp;
}
