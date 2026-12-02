export type GameInviteResult = "shared" | "copied";

export function normalizeGameRoomCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

export function isValidGameRoomCode(value: string): boolean {
  return normalizeGameRoomCode(value).length === 6;
}

type ShareNavigator = Navigator & {
  share?: (data: { title: string; text: string; url: string }) => Promise<void>;
};

/** Share a room-specific deep link; copy it when the Web Share API is unavailable. */
export async function shareGameInvite(
  gameName: string,
  route: string,
  roomCode: string,
): Promise<GameInviteResult> {
  const code = normalizeGameRoomCode(roomCode);
  if (!isValidGameRoomCode(code)) throw new Error("Enter a valid 6-character room code.");

  const inviteUrl = new URL(route, window.location.origin);
  inviteUrl.searchParams.set("room", code);
  const url = inviteUrl.toString();
  const shareNavigator = navigator as ShareNavigator;

  if (typeof shareNavigator.share === "function") {
    await shareNavigator.share({
      title: `Join my KARDEN ${gameName} room`,
      text: `Join my ${gameName} room with code ${code}.`,
      url,
    });
    return "shared";
  }

  if (!navigator.clipboard?.writeText) {
    throw new Error("Sharing is unavailable in this browser.");
  }
  await navigator.clipboard.writeText(url);
  return "copied";
}
