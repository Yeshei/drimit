// Only the encrypted record is persisted. The passkey PRF output never leaves this tab.
export type DeviceRecord = {
  credential: ArrayBuffer;
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  ciphertext: ArrayBuffer;
  revision: string;
};

const store = "keys";
const random = (length: number) => crypto.getRandomValues(new Uint8Array(length));
const encoder = new TextEncoder();
const context = (uid: string) =>
  encoder.encode(JSON.stringify(["drimit-gemini-v1", location.origin, uid]));

export async function supportsDeviceKeys() {
  const supported =
    window.isSecureContext &&
    !!window.crypto?.subtle &&
    !!window.PublicKeyCredential &&
    !!navigator.credentials &&
    !!window.indexedDB;
  if (!supported) return false;
  // An absent capability report is inconclusive. Always require actual PRF
  // output from the chosen authenticator before persisting a key.
  const capabilities = await PublicKeyCredential.getClientCapabilities?.().catch(() => null);
  return capabilities?.["extension:prf"] !== false;
}

// Compare revisions inside the write transaction so another tab cannot overwrite
// a newer key while a passkey prompt is open.
export async function deviceRecord(
  uid: string,
  change?: { expected?: string; next?: DeviceRecord },
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("drimit-device-keys", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<DeviceRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(store, change ? "readwrite" : "readonly");
      const data = tx.objectStore(store);
      const read = data.get(uid);
      tx.oncomplete = () => resolve(change ? change.next : read.result);
      tx.onabort = () =>
        reject(tx.error ?? new Error("Key perangkat berubah. Muat ulang halaman."));
      read.onsuccess = () => {
        if (!change) return;
        if (read.result?.revision !== change.expected) return tx.abort();
        if (change.next) data.put(change.next, uid);
        else data.delete(uid);
      };
    });
  } finally {
    db.close();
  }
}

async function passkey(uid: string, previous?: DeviceRecord) {
  const salt = previous?.salt ?? random(32);
  const extensions = { prf: { eval: { first: salt } } };
  let credential = previous?.credential;
  let output: BufferSource | undefined;
  if (!credential) {
    const created = (await navigator.credentials.create({
      publicKey: {
        rp: { name: "DRIMIT" },
        user: {
          id: await crypto.subtle.digest("SHA-256", context(uid)),
          name: "DRIMIT · Gemini",
          displayName: "DRIMIT · Gemini",
        },
        challenge: random(32),
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: { userVerification: "required", residentKey: "preferred" },
        extensions,
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;
    if (!created) throw new Error("Pembuatan passkey dibatalkan.");
    credential = created.rawId;
    const prf = created.getClientExtensionResults().prf;
    output = prf?.results?.first;
    if (!output && !prf?.enabled)
      throw new Error("Passkey ini tidak mendukung PRF. Gunakan key sesi.");
  }
  // Some authenticators can evaluate a PRF only during an assertion.
  if (!output) {
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: random(32),
        allowCredentials: [{ type: "public-key", id: credential }],
        userVerification: "required",
        extensions,
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;
    output = assertion?.getClientExtensionResults().prf?.results?.first;
  }
  if (!output || output.byteLength !== 32)
    throw new Error("Passkey tidak menyediakan PRF. Gunakan key sesi.");
  const key = await crypto.subtle.importKey("raw", output, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
  return { credential, salt, key };
}

export async function sealDeviceKey(
  uid: string,
  value: string,
  previous?: DeviceRecord,
): Promise<DeviceRecord> {
  const { credential, salt, key } = await passkey(uid, previous);
  const iv = random(12);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: context(uid) },
    key,
    encoder.encode(value),
  );
  return { credential, salt, iv, ciphertext, revision: crypto.randomUUID() };
}

export async function openDeviceKey(uid: string, record: DeviceRecord) {
  const { key } = await passkey(uid, record);
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: record.iv, additionalData: context(uid) },
    key,
    record.ciphertext,
  );
  return new TextDecoder().decode(bytes);
}
