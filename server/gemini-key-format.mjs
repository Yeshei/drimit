// Shared by Settings and the API. Check transport-safe syntax only.
// The dot in a Gemini authorization key is part of the credential.
export function validKey(key) {
  if (typeof key !== "string" || key.length < 20 || key.length > 256) return false;
  return key.startsWith("AQ") ? /^AQ\.[A-Za-z0-9_-]+$/.test(key) : /^[A-Za-z0-9_-]+$/.test(key);
}

export const keyFormatError =
  "Salin ulang API key lengkap dari Google AI Studio. Jika diawali AQ., sertakan tanda titiknya.";
