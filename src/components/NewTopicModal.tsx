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
      setErrorMsg(
        "Tuliskan judul topik minimal 5 karakter agar Agent Riset punya konteks jelas."
      );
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
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal membuat proyek baru."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-obsidian/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-topic-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-xl aw-card p-7 sm:p-8">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-cloud">
          <div>
            <span className="aw-badge-ember inline-block mb-2">
              Pipeline 9:16
            </span>
            <h2
              id="new-topic-modal-title"
              className="text-[28px] sm:text-[32px] font-semibold leading-[1.2] text-obsidian"
            >
              Mulai topik baru
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Tutup dialog topik baru"
            className="aw-btn-neutral w-11 h-11 flex items-center justify-center shrink-0"
          >
            <IconClose />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="pt-6 space-y-5">
          <div>
            <label
              htmlFor="topic-title-input"
              className="block text-[13px] font-medium text-graphite mb-2"
            >
              Judul topik &quot;How the World Works&quot;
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
              className="aw-input w-full min-h-[46px] px-4 py-2.5 placeholder:text-fog"
            />
            <p className="text-[12px] text-steel mt-2">
              Agent 2 (Tech Researcher) dan Agent 3 (Scriptwriter ID) akan otomatis menyusun riset & storyboard, lalu berhenti di Gate 1 untuk review kamu.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="topic-category-select"
                className="block text-[13px] font-medium text-graphite mb-2"
              >
                Kategori rekayasa
              </label>
              <select
                id="topic-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as TopicCategory)}
                className="aw-input w-full min-h-[46px] px-3.5"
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
                className="block text-[13px] font-medium text-graphite mb-2"
              >
                Preset 3D cutaway
              </label>
              <select
                id="topic-style-select"
                value={styleBibleId}
                onChange={(e) => setStyleBibleId(e.target.value)}
                className="aw-input w-full min-h-[46px] px-3.5"
              >
                {styleBibles.map((sb) => (
                  <option key={sb.id} value={sb.id}>
                    {sb.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="aw-subtle-panel p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[12px] text-steel">Format target Fase 1</p>
              <p className="text-[14px] font-medium text-obsidian">
                Vertical Short 9:16 (TikTok, Reels, YouTube Shorts)
              </p>
            </div>
            <span className="aw-badge-outline">1080x1920 · ID</span>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="bg-graphite text-snow rounded-[14px] px-4 py-3 text-[13px] font-medium"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="aw-btn-neutral min-h-[44px] px-5"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="aw-btn-primary min-h-[44px] px-6"
            >
              {submitting
                ? "Menjalankan Riset & Script..."
                : "Jalankan Agent 2 & 3"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
