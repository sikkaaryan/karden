from pathlib import Path
parts=sorted(Path(__file__).with_name("blackjack-video-parts").glob("part-*.bin"))
Path(__file__).with_name("blackjack-2-player-test.mp4").write_bytes(b"".join(p.read_bytes() for p in parts))
print("Rebuilt recording from",len(parts),"parts")
