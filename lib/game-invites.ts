export type GameInviteResult = "shared" | "copied";

type ShareNavigator = Navigator & {
  share?: (data: { title: string; text: string; url: string }) => Promise<void>;
};

/** Share a room-specific deep link; copy it when the Web Share API is unavailable. */
export async function shareGameInvite(
  gameName: string,
  route: string,
  roomCode: string,
): Promise<GameInviteResult> {
  const code = roomCode.trim().toUpperCase();
  if (!code) throw new Error("Room code is missing.");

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
