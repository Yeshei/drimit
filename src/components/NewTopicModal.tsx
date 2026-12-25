"use client";

import React, { useEffect, useState } from "react";
import { IconClose } from "./SlushArtwork";
import { CATEGORY_LABELS, type TopicCategory } from "@/types/studio";

interface StyleOption {
  id: string;
  name: string;
  isDefault: boolean;
}

interface NewTopicModalProps {
  open: boolean;
  onClose: () => void;
  styleBibles: StyleOption[];
  onSubmit: (payload: {
    title: string;
    category: TopicCategory;
    styleBibleId: string;
    formatType: "short_9_16";
  }) => Promise<void>;
}

export function NewTopicModal({
  open,
  onClose,
  styleBibles,
  onSubmit,
}: NewTopicModalProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<TopicCategory>("mekanik");
  const defaultStyleId =
    styleBibles.find((s) => s.isDefault)?.id || styleBibles[0]?.id || "";
  const [styleBibleId, setStyleBibleId] = useState(defaultStyleId);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!styleBibleId && defaultStyleId) {
      setStyleBibleId(defaultStyleId);
    }
  }, [defaultStyleId, styleBibleId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (title.trim().length < 5) {
      setErrorMsg("Tuliskan judul topik minimal 5 karakter agar Agent Riset punya konteks jelas.");
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        category,
        styleBibleId: styleBibleId || defaultStyleId,
        formatType: "short_9_16",
      });
      setTitle("");
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal membuat proyek baru.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-carbon/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-topic-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-paper-white border border-carbon rounded-[30px] overflow-hidden">
        <div className="bg-sky-wash border-b border-carbon px-6 py-5 flex items-start justify-between gap-4">
          <div>
            <p className="font-pill-label text-[11px] mb-1">
              PIPELINE 6 AGENT · FORMAT 9:16
            </p>
            <h2
              id="new-topic-modal-title"
              className="font-sculptural text-[36px] sm:text-[44px] text-carbon"
            >
              MULAI TOPIK BARU
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Tutup dialog topik baru"
            className="slush-pill w-11 h-11 bg-paper-white flex items-center justify-center shrink-0 hover:bg-soft-mist"
          >
            <IconClose />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label
              htmlFor="topic-title-input"
              className="block font-pill-label text-[12px] mb-2"
            >
              JUDUL TOPIK &quot;HOW THE WORLD WORKS&quot;
            </label>
            <input
              id="topic-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Cara Kerja Sistem Rem Hidrolik pada Kereta Cepat"
              required
              minLength={5}
              maxLength={160}
              className="w-full min-h-[46px] px-4 py-2.5 bg-paper-white border border-carbon rounded-[16px] text-[15px] text-carbon placeholder:text-carbon/50"
            />
            <p className="text-[12px] text-carbon/75 mt-1.5">
              Agent 2 (Tech Researcher) dan Agent 3 (Scriptwriter ID) akan otomatis berjalan lalu berhenti di Gate 1 untuk review kamu.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="topic-category-select"
                className="block font-pill-label text-[12px] mb-2"
              >
                KATEGORI REKAYASA
              </label>
              <select
                id="topic-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as TopicCategory)}
                className="w-full min-h-[46px] px-4 bg-paper-white border border-carbon rounded-[16px] text-[14px] font-medium text-carbon"
              >
                {(Object.keys(CATEGORY_LABELS) as TopicCategory[]).map((key) => (
                  <option key={key} value={key}>
                    {CATEGORY_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="topic-style-select"
                className="block font-pill-label text-[12px] mb-2"
              >
                PRESET 3D CUTAWAY
              </label>
              <select
                id="topic-style-select"
                value={styleBibleId}
                onChange={(e) => setStyleBibleId(e.target.value)}
                className="w-full min-h-[46px] px-4 bg-paper-white border border-carbon rounded-[16px] text-[14px] font-medium text-carbon"
              >
                {styleBibles.map((sb) => (
                  <option key={sb.id} value={sb.id}>
                    {sb.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-lavender border border-carbon rounded-[20px] p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-pill-label text-[11px]">FORMAT TARGET FASE 1</p>
              <p className="text-[13px] font-bold">
                Vertical Short 9:16 (TikTok, Instagram Reels, YouTube Shorts)
              </p>
            </div>
            <span className="slush-pill bg-paper-white px-3 py-1 font-pill-label text-[11px]">
              1080x1920 · ID
            </span>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="bg-ember text-carbon border border-carbon rounded-[16px] px-4 py-3 text-[13px] font-bold"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="slush-cta-ghost min-h-[44px] px-5 font-pill-label text-[12px]"
            >
              BATAL
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="slush-cta-black min-h-[44px] px-6 font-pill-label text-[12px]"
            >
              {submitting
                ? "MENJALANKAN RISET & SCRIPT..."
                : "JALANKAN AGENT 2 & 3"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
