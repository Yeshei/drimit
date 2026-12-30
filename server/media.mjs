import { RequestError } from "./intelligence.mjs";

const models = { image: "gemini-3.1-flash-image", audio: "gemini-3.1-flash-tts-preview" };

export async function generateMedia(input, key, signal, request = fetch) {
  const type = input?.type;
  const image = type === "image";
  if (
    (!image && type !== "audio") ||
    typeof input.text !== "string" ||
    !input.text.trim() ||
    input.text.length > (image ? 3000 : 500)
  ) {
    throw new RequestError(400, "Periksa teks atau arahan scene.");
  }
  const model = models[type];
  const text = image
    ? "Create a single vertical 9:16 educational illustration. No captions or lettering. Follow this art direction:\n" +
      input.text
    : "Bacakan persis teks berikut sebagai narator dokumenter bahasa Indonesia, jelas dan natural. Jangan tambahkan kata apa pun:\n" +
      input.text;
  const generationConfig = image
    ? { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "9:16", imageSize: "1K" } }
    : {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } },
      };
  const response = await request(
    "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
    {
      method: "POST",
      redirect: "error",
      signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text }] }], generationConfig }),
    },
  );
  if (!response.ok)
    throw new RequestError(
      response.status === 429 ? 429 : 502,
      response.status === 429
        ? "Kuota Gemini habis."
        : "Periksa API key, akses model dan billing Google.",
    );
  const candidate = (await response.json()).candidates?.[0];
  const data = candidate?.content?.parts?.find((p) => !p.thought && p.inlineData)?.inlineData;
  const valid = image ? /^image\/(png|jpeg|webp)$/i : /^audio\/(L16|pcm)(;|$)/i;
  if (
    candidate?.finishReason !== "STOP" ||
    !valid.test(data?.mimeType) ||
    typeof data.data !== "string" ||
    !data.data.length ||
    data.data.length > (image ? 15000000 : 1920000) ||
    (!image && /rate=/.test(data.mimeType) && !/rate=24000\b/.test(data.mimeType))
  ) {
    throw new RequestError(
      422,
      "Hasil Gemini tidak lengkap atau terlalu panjang. Periksa materi scene.",
    );
  }
  return { model, mime: data.mimeType, data: data.data };
}
