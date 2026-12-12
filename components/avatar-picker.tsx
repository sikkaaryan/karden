"use client";

import { useEffect, useState } from "react";
import { ImagePlus, Upload } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { CHARACTER_AVATARS, CharacterAvatar } from "@/components/character-avatar";

export function AvatarPicker({ avatar, onChange, file, onFileChange }: {
  avatar: string; onChange: (value: string) => void;
  file: File | null; onFileChange: (file: File | null) => void;
}) {
  const [preview, setPreview] = useState("");
  const [uploadError, setUploadError] = useState("");
  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  function chooseFile(next: File | undefined) {
    setUploadError("");
    if (!next) { onFileChange(null); return; }
    if (!["image/jpeg", "image/png", "image/webp"].includes(next.type)) {
      onFileChange(null);
      setUploadError("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (next.size > 2 * 1024 * 1024) {
      onFileChange(null);
      setUploadError("Your photo must be 2 MB or smaller.");
      return;
    }
    onFileChange(next);
  }
  return <div>
    <p className="mb-2 text-xs text-[#c9a96e]">Choose an avatar or upload your photo</p>
    <div className="grid grid-cols-4 gap-3">
      {CHARACTER_AVATARS.map(v => <button key={v} type="button" aria-label={`Choose avatar ${v.slice(-2)}`} aria-pressed={!file && avatar===v} onClick={() => { onFileChange(null); onChange(v); setUploadError(""); }} className={`grid aspect-square place-items-center rounded-2xl border p-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c9a96e] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101d19] ${!file && avatar===v ? "border-[#c9a96e] bg-[#c9a96e]/15" : "border-white/10 bg-white/[.03]"}`}><CharacterAvatar avatar={v} name="Avatar" size={52}/></button>)}
      <label className={`relative grid aspect-square cursor-pointer place-items-center overflow-hidden rounded-2xl border p-1 focus-within:ring-2 focus-within:ring-[#c9a96e] focus-within:ring-offset-2 focus-within:ring-offset-[#101d19] ${file ? "border-[#c9a96e] bg-[#c9a96e]/15" : "border-dashed border-white/20 bg-white/[.03]"}`}>
        {preview ? <img src={preview} alt="Uploaded avatar preview" className="h-full w-full rounded-xl object-cover object-[center_38%]"/> : <span className="flex flex-col items-center gap-1 text-[#d7bd83]"><ImagePlus size={23}/><span className="text-[9px]">Upload photo</span></span>}
        <input type="file" aria-label="Upload profile photo" aria-invalid={uploadError ? true : undefined} aria-describedby={uploadError ? "avatar-upload-error" : undefined} accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e => { chooseFile(e.currentTarget.files?.[0]); e.currentTarget.value = ""; }}/>
      </label>
    </div>
    {uploadError && <p id="avatar-upload-error" role="alert" className="mt-2 text-xs text-red-300">{uploadError}</p>}
    {file && <p role="status" className="mt-2 flex items-center gap-1 text-[10px] text-[#d7bd83]"><Upload size={11}/> {file.name} · ready to upload</p>}
  </div>;
}

export async function uploadProfileAvatar(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) throw new Error("Choose a JPG, PNG or WebP image up to 2 MB.");
  const db = supabase();
  const { data: { user }, error: userError } = await db.auth.getUser();
  if (userError || !user) throw new Error("Your KARDEN session is not ready. Please refresh and try again.");
  const { error } = await db.storage.from("karden-avatars").upload(`${user.id}/avatar`, file, { upsert: true, contentType: file.type, cacheControl: "3600" });
  if (error) throw error;
  const { data } = db.storage.from("karden-avatars").getPublicUrl(`${user.id}/avatar`);
  return `${data.publicUrl}?v=${Date.now()}`;
}
