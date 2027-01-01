import test from "node:test";
import assert from "node:assert/strict";
import { openDeviceKey, sealDeviceKey } from "../src/lib/device-key.ts";

test("local key requires a verified PRF and can only be opened for the same account and origin", async (t) => {
  const credential = new Uint8Array([1, 2, 3]).buffer;
  let enabled = true;
  let assertions = 0;
  const credentials = {
    async create({ publicKey }) {
      assert.equal(publicKey.authenticatorSelection.userVerification, "required");
      return { rawId: credential, getClientExtensionResults: () => ({ prf: { enabled } }) };
    },
    async get({ publicKey }) {
      assertions++;
      assert.equal(publicKey.userVerification, "required");
      assert.deepEqual(publicKey.allowCredentials, [{ type: "public-key", id: credential }]);
      const first = publicKey.extensions.prf.eval.first;
      assert.equal(first.byteLength, 32);
      return {
        getClientExtensionResults: () => ({
          prf: { results: { first: new Uint8Array(32).fill(8).buffer } },
        }),
      };
    },
  };
  Object.defineProperty(navigator, "credentials", { configurable: true, value: credentials });
  globalThis.location = { origin: "https://studio.example" };
  t.after(() => {
    delete navigator.credentials;
    delete globalThis.location;
  });
  const value = "mock-key-for-test-only-1234567";
  const record = await sealDeviceKey("editor", value);
  assert.equal(assertions, 1);
  assert.deepEqual(Object.keys(record).sort(), [
    "ciphertext",
    "credential",
    "iv",
    "revision",
    "salt",
  ]);
  assert.equal(Buffer.from(record.ciphertext).includes(value), false);
  assert.equal(await openDeviceKey("editor", structuredClone(record)), value);
  const next = await sealDeviceKey("editor", value + "2", record);
  assert.notDeepEqual(next.iv, record.iv);
  assert.notEqual(next.revision, record.revision);
  assert.equal(await openDeviceKey("editor", next), value + "2");
  await assert.rejects(openDeviceKey("another", next), { name: "OperationError" });
  globalThis.location.origin = "https://other.example";
  await assert.rejects(openDeviceKey("editor", next), { name: "OperationError" });
  enabled = false;
  await assert.rejects(sealDeviceKey("editor", value), /PRF/);
});
