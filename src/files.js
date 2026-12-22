// Attachment bytes, kept outside the state file so a photo is not rewritten on every save nor sent in every snapshot.
// A file is named only by its attachment's server-made ID, never by anything a request carries.
import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, open, readFile, readdir, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';

export const FILE_ID = /^[0-9a-f-]{36}$/;
export const MAX_FILE = 10 * 1024 * 1024;

// Shown in the page: the browser draws these and nothing else; every other file is a download.
export const INLINE = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'audio/webm', 'audio/ogg', 'audio/mp4',
  'audio/mpeg', 'audio/wav', 'video/mp4', 'video/webm', 'video/ogg']);
// Kept under their own name as downloads; markup and script never are (a browser would render or run them).
const download = (type) => (/^application\/[a-z0-9.+-]+$/.test(type) && !/[/+]xml$|xhtml|javascript|ecmascript/.test(type))
  || /^text\/(plain|csv|markdown)$/.test(type);

// The type is read from the first bytes. A media container (also used for HEIC photos and other things) is audio or video
// only when the sender said so, and the claim decides which of the two.
export function typeOf(bytes, claimed = '') {
  const hex = bytes.subarray(0, 16).toString('hex'), ascii = bytes.subarray(0, 16).toString('latin1');
  const media = /^(audio|video)\//.test(claimed) && claimed.split('/')[0];
  if (hex.startsWith('89504e470d0a1a0a')) return 'image/png';
  if (hex.startsWith('ffd8ff')) return 'image/jpeg';
  if (ascii.startsWith('GIF87a') || ascii.startsWith('GIF89a')) return 'image/gif';
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return 'image/webp';
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WAVE') return 'audio/wav';
  if (media && hex.startsWith('1a45dfa3')) return `${media}/webm`;
  if (media && ascii.startsWith('OggS')) return `${media}/ogg`;
  if (media && ascii.slice(4, 8) === 'ftyp') return `${media}/mp4`;
  if (media && (ascii.startsWith('ID3') || /^fff[23b]/.test(hex))) return 'audio/mpeg';
  if (ascii.startsWith('%PDF-')) return 'application/pdf';
  return download(claimed) ? claimed : 'application/octet-stream';
}

function checked(id) {
  if (typeof id !== 'string' || !FILE_ID.test(id)) throw new Error('Not a file ID');
  return id;
}

const missing = (error) => { if (error.code !== 'ENOENT') throw error; };
// A store in memory hands its bytes out in the pieces a file on disk is read in.
function* pieces(bytes, start, end, step = 65_536) {
  for (let at = start; at <= end; at += step) yield bytes.subarray(at, Math.min(at + step, end + 1));
}

// On disk beside the state file, or in memory for a store without one (tests and walk-throughs).
export class Files {
  constructor(dir) {
    this.dir = dir;
    this.memory = dir ? null : new Map();
    // Each stream sending a file right now, and the ID of its file.
    this.readers = new Map();
  }

  path(id, suffix = '') {
    return join(this.dir, checked(id) + suffix);
  }

  async put(id, bytes) {
    if (this.memory) return void this.memory.set(checked(id), Buffer.from(bytes));
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    // Whatever already has the temporary name goes first, and the write only ever makes a new file ('wx'): a link left
    // there in a copied data folder would otherwise be followed, and the bytes written wherever it points.
    await rm(this.path(id, '.tmp'), { force: true, recursive: true });
    await writeFile(this.path(id, '.tmp'), bytes, { mode: 0o600, flag: 'wx' });
    await rename(this.path(id, '.tmp'), this.path(id));
  }

  async get(id) {
    if (typeof id !== 'string' || !FILE_ID.test(id)) return null;
    if (this.memory) return this.memory.get(id) ?? null;
    return await readFile(this.path(id)).catch(missing) ?? null;
  }

  // A second file with the same bytes, copied by the system without passing through this process's memory; false when
  // there is no plain file to copy. A link is not copied through (it is looked at first), and the copy only ever makes a
  // new file, removed again if the copying fails.
  async copy(from, to) {
    if (this.memory) {
      const bytes = this.memory.get(from);
      if (bytes) this.memory.set(checked(to), bytes);
      return !!bytes;
    }
    if (await this.size(from) === null) return false;
    return copyFile(this.path(from), this.path(to), constants.COPYFILE_EXCL).then(() => true, (error) => missing(error) ?? false);
  }

  // The size of a plain file, or null. Nothing is opened, and a link is looked at, not followed.
  async size(id) {
    if (typeof id !== 'string' || !FILE_ID.test(id)) return null;
    if (this.memory) return this.memory.get(id)?.length ?? null;
    const found = await lstat(this.path(id)).catch(missing);
    return found?.isFile() ? found.size : null;
  }

  // A stream of the bytes from `start` to `end` of a file that is `size` long, or null when no such file is there now.
  // The open itself refuses a link (O_NOFOLLOW), so nothing can be put in the file's place between a check and the open;
  // a platform without that flag gets an lstat first. What was opened must be a plain file of that size that still has
  // its name (one removed while it was being opened has none). The stream closes the file however the reading ends.
  async read(id, size, start, end) {
    if (typeof id !== 'string' || !FILE_ID.test(id)) return null;
    if (this.memory) {
      const bytes = this.memory.get(id);
      return bytes?.length === size ? this.sending(id, Readable.from(pieces(bytes, start, end), { objectMode: false })) : null;
    }
    if (!constants.O_NOFOLLOW && await this.size(id) === null) return null;
    const handle = await open(this.path(id), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)).catch((error) => {
      if (!['ENOENT', 'ELOOP', 'EMLINK'].includes(error.code)) throw error;
    });
    if (!handle) return null;
    let stream;
    try {
      const found = await handle.stat();
      if (found.isFile() && found.nlink && found.size === size) stream = handle.createReadStream({ start, end });
    } finally {
      if (!stream) await handle.close();
    }
    return stream ? this.sending(id, stream) : null;
  }

  sending(id, stream) {
    this.readers.set(stream, id);
    return stream.once('close', () => this.readers.delete(stream));
  }

  // A file being sent stops being sent: what is removed is not served a moment longer, and no open descriptor keeps its
  // bytes on disk after its name is gone.
  stopSending(id) {
    for (const [stream, sent] of this.readers) if (id === undefined || sent === id) stream.destroy();
  }

  async remove(id) {
    if (typeof id !== 'string' || !FILE_ID.test(id)) return;
    if (this.memory) this.memory.delete(id);
    else await unlink(this.path(id)).catch(missing);
    this.stopSending(id);
  }

  // Removes every file not in `keep`, any write a crash left half done, and anything that is not a plain file: a link or a
  // folder under a kept ID, in a data folder copied from elsewhere, would be read as that file. A link is removed, never followed.
  async sweep(keep) {
    if (this.memory) {
      for (const id of this.memory.keys()) if (!keep.has(id)) this.memory.delete(id);
      return;
    }
    const names = await readdir(this.dir).catch((error) => { if (error.code === 'ENOENT') return []; throw error; });
    for (const name of names) {
      const path = join(this.dir, name);
      if (!keep.has(name) || !(await lstat(path)).isFile()) await rm(path, { force: true, recursive: true });
    }
  }

  async clear() {
    if (this.memory) this.memory.clear();
    else await rm(this.dir, { recursive: true, force: true });
    this.stopSending();
  }
}
