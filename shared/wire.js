// Everything sent over the Wi-Fi is encrypted with the pairing code.
const text = new TextEncoder();

async function keyFrom(code) {
  const base = await crypto.subtle.importKey('raw', text.encode(code.toUpperCase().replace(/[^A-Z0-9]/g, '')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: text.encode('tessera-sync'), iterations: 100000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function seal(value, code) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(code), text.encode(JSON.stringify(value))));
  const out = new Uint8Array(12 + body.length);
  out.set(iv);
  out.set(body, 12);
  return out;
}

// Throws if the code is wrong.
export async function unseal(bytes, code) {
  const all = new Uint8Array(bytes);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, await keyFrom(code), all.slice(12));
  return JSON.parse(new TextDecoder().decode(plain));
}
