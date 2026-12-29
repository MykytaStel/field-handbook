/* Zero-dependency AES-256-GCM + PBKDF2 backup encryption via native Web Crypto API */
const BackupCrypto = (() => {
  const ITERATIONS = 150000;

  function toBase64(bytes) {
    let bin = "";
    const arr = new Uint8Array(bytes);
    for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    return btoa(bin);
  }

  function fromBase64(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveKey(password, salt) {
    const enc = new TextEncoder();
    const keyMat = await crypto.subtle.importKey(
      "raw",
      enc.encode(password),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
      keyMat,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptJson(obj, password) {
    if (!crypto.subtle) {
      throw new Error("Web Crypto API доступний лише по HTTPS або localhost");
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt);
    const plaintext = new TextEncoder().encode(JSON.stringify(obj));
    const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
    return {
      format: "field-handbook-encrypted-v1",
      alg: "AES-256-GCM",
      kdf: "PBKDF2-SHA256",
      iter: ITERATIONS,
      salt: toBase64(salt),
      iv: toBase64(iv),
      data: toBase64(cipher)
    };
  }

  async function decryptJson(envelope, password) {
    if (!crypto.subtle) {
      throw new Error("Web Crypto API доступний лише по HTTPS або localhost");
    }
    const salt = fromBase64(envelope.salt);
    const iv = fromBase64(envelope.iv);
    const cipher = fromBase64(envelope.data);
    const key = await deriveKey(password, salt);
    const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher);
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }

  return { encryptJson, decryptJson };
})();
