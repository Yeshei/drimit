"use client";

import { getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";

const app =
  getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const code = error instanceof Error && "code" in error ? String(error.code) : "unknown";
  console.error("Firestore", operationType, path?.split("/")[0], code);
  throw new Error("Operasi Firestore gagal. Periksa koneksi dan akun, lalu coba lagi.");
}

export interface SignInResult {
  user: User | null;
  needsStandaloneWindow: boolean;
  standaloneUrl: string;
  errorMessage?: string;
}

export async function signInWithGooglePopup(): Promise<SignInResult> {
  const standaloneUrlObj = new URL(window.location.href);
  if (standaloneUrlObj.hostname === "127.0.0.1") {
    standaloneUrlObj.hostname = "localhost";
    window.location.replace(standaloneUrlObj.toString());
    return {
      user: null,
      needsStandaloneWindow: false,
      standaloneUrl: standaloneUrlObj.toString(),
    };
  }

  const standaloneUrl = standaloneUrlObj.toString();
  const isEmbedded = window.self !== window.top;

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    const cred = await signInWithPopup(auth, provider);
    return {
      user: cred.user,
      needsStandaloneWindow: false,
      standaloneUrl,
    };
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: string }).code)
        : "";
    const popupFallbackCodes = new Set([
      "auth/popup-blocked",
      "auth/popup-closed-by-user",
      "auth/cancelled-popup-request",
      "auth/unauthorized-domain",
    ]);

    if (isEmbedded || popupFallbackCodes.has(code)) {
      return {
        user: null,
        needsStandaloneWindow: true,
        standaloneUrl,
        errorMessage:
          code === "auth/unauthorized-domain"
            ? "Domain sedang propagasi di Firebase Auth (tunggu ~60 detik lalu muat ulang) atau buka di tab browser penuh."
            : "Popup login diblokir oleh preview. Buka DRIMIT di tab browser penuh untuk masuk dengan Google.",
      };
    }

    return {
      user: null,
      needsStandaloneWindow: false,
      standaloneUrl,
      errorMessage:
        err instanceof Error ? err.message : "Gagal masuk dengan Google.",
    };
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}
