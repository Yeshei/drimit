import { after } from "node:test";
import { initializeApp, deleteApp } from "firebase/app";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

// Resolve only the local TS imports and substitute the Firebase bootstrap.
// No project config, production credentials or outbound services are used.
export const emulator = process.env.FIRESTORE_EMULATOR_HOST;
if (emulator && !/^127\.0\.0\.1:\d+$/.test(emulator)) throw Error("Use a loopback emulator.");
const apps = [];
export function connect(uid) {
  const app = initializeApp({ projectId: "demo-drimit" }, uid);
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", Number(emulator.split(":")[1]), {
    mockUserToken: { sub: uid },
  });
  return db;
}
after(() => Promise.all(apps.map((app) => deleteApp(app))));
export const uid = crypto.randomUUID();
export const db = emulator ? connect(uid) : null;
export const OperationType = {};
export function handleFirestoreError(error) {
  throw error;
}
