"use client";

import Image from "next/image";

export const DEFAULT_AVATAR = "character-01";
export const CHARACTER_AVATARS = Array.from(
  { length: 12 },
  (_, index) => `character-${String(index + 1).padStart(2, "0")}`,
);

const STORED_AVATARS = ["ace", "♠", "♥", "♦", "♣", "🦊", "🐺", "🦅", "🐉", "🦁", "🦉", "🦋"];

export function toStoredAvatar(avatar: string) {
  const index = CHARACTER_AVATARS.indexOf(avatar);
  return index >= 0 ? STORED_AVATARS[index] : avatar;
}

export function toCharacterAvatar(avatar: string) {
  if (avatar.startsWith("https://")) return avatar;
  const characterIndex = CHARACTER_AVATARS.indexOf(avatar);
  if (characterIndex >= 0) return avatar;
  const storedIndex = STORED_AVATARS.indexOf(avatar);
  return storedIndex >= 0 ? CHARACTER_AVATARS[storedIndex] : DEFAULT_AVATAR;
}

export function CharacterAvatar({
  avatar = DEFAULT_AVATAR,
  name = "Player",
  size = 44,
  className = "",
}: {
  avatar?: string;
  name?: string;
  size?: number;
  className?: string;
}) {
  const normalizedAvatar = toCharacterAvatar(avatar);
  const src = normalizedAvatar.startsWith("https://")
    ? normalizedAvatar
    : `/avatars/${normalizedAvatar}.webp`;

  return (
    <Image
      src={src}
      alt={`${name} avatar`}
      width={size}
      height={size}
      unoptimized
      className={`block rounded-full object-cover ${className}`}
      style={{ width: size, height: size, flexShrink: 0, display: "block" }}
    />
  );
}
