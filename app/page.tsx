"use client";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {Crown,Gamepad2,UserRound,Users} from "lucide-react";
import {supabase} from "@/lib/supabase";
import {ClubTools} from "@/components/club-tools";
import {CharacterAvatar,DEFAULT_AVATAR,toCharacterAvatar} from "@/components/character-avatar";
import {LobbyHero3D} from "@/components/lobby-hero-3d";
type Profile={displayName?:string;avatar?:string};
export default function Home(){
 const router=useRouter();const [displayName,setDisplayName]=useState("");const [avatar,setAvatar]=useState(DEFAULT_AVATAR);const [ready,setReady]=useState(false);const [error,setError]=useState("");const [friendNotice,setFriendNotice]=useState("");
 useEffect(()=>{let active=true;void(async()=>{try{const db=supabase();const {data:{session},error:sessionError}=await db.auth.getSession();if(sessionError)throw sessionError;const referralCode=new URLSearchParams(window.location.search).get("friend")?.trim().toUpperCase()||"";if(!session?.user){router.replace(referralCode?`/welcome?friend=${encodeURIComponent(referralCode)}`:"/welcome");return;}if(referralCode&&session.user.is_anonymous){router.replace(`/welcome?friend=${encodeURIComponent(referralCode)}`);return;}if(referralCode){const {data:friendResult,error:friendError}=await db.rpc("karden_add_friend",{p_friend_code:referralCode});if(friendError)throw friendError;setFriendNotice(friendResult?.message==="Friend request already sent"?"Friend request is already pending.":friendResult?.message==="You are already friends"?"You are already friends.":"Friend request sent! You’re now connected through KARDEN.");window.history.replaceState({}, "", window.location.pathname+window.location.hash);}const {data,error}=await db.rpc("karden_my_profile");if(error)throw error;if(!active)return;const p=data as Profile|null;if(p?.displayName?.trim())setDisplayName(p.displayName);if(p?.avatar)setAvatar(p.avatar.startsWith("https://")?p.avatar:toCharacterAvatar(p.avatar));}catch(e){if(active)setError(e instanceof Error?e.message:"Could not connect to KARDEN.");}finally{if(active)setReady(true);}})();return()=>{active=false};},[router]);
 const enter=()=>router.push("/games/karden");
 return <main className="karden-lobby min-h-screen overflow-hidden text-[#f1eee6]"><div className="karden-atmosphere"/><div className="relative mx-auto max-w-xl px-4 pb-8 pt-5 safe-area lobby-shell">
 <header className="lobby-header lobby-header-refined relative z-[90] flex items-center justify-between gap-3 pb-3">
   <button type="button" onClick={() => router.push("/profile")} className="lobby-identity flex min-w-0 items-center gap-3 text-left" aria-label="Open your profile">
     <span className="lobby-identity-avatar"><CharacterAvatar avatar={avatar} name={displayName || "Player"} size={52}/></span>
     <span className="flex min-w-0 flex-col"><span className="lobby-identity-name truncate">{ready ? (displayName || "Set your name") : "Loading…"}</span><span className="lobby-identity-subtitle">KARDEN PRIVATE CLUB</span></span>
   </button>
   <Link href="/profile" className="lobby-profile-link" aria-label="Profile and settings"><UserRound size={19}/></Link>
 </header>
 <nav className="karden-nav lobby-nav-refined grid grid-cols-3" aria-label="Lobby navigation"><a className="active" href="#lobby"><Crown size={15}/>Lobby</a><a href="#games"><Gamepad2 size={15}/>Games</a><a href="#friends"><Users size={15}/>Friends</a></nav>
 <LobbyHero3D onPlay={enter}/>
 {error&&<p className="mb-3 rounded-xl bg-red-400/10 p-3 text-xs text-red-200">{error}</p>}{friendNotice&&<p role="status" className="mb-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">{friendNotice}</p>}
 <section id="games" className="space-y-3">
 <div className="lobby-section-heading"><span><Crown size={17}/> MAIN GAMES</span><small>3 GAMES</small></div><div className="lobby-game-grid lobby-main-grid"><Link href="/games/blackjack" aria-label="Play Blackjack" className="lobby-image-tile"><img src="/lobby/blackjack.WEBP" alt="Blackjack game tile" className="lobby-complete-tile-image"/></Link><Link href="/games/teen-patti" aria-label="Play Teen Patti" className="lobby-image-tile"><img src="/lobby/teenpatti.WEBP" alt="Teen Patti game tile" className="lobby-complete-tile-image"/></Link><Link href="/games/uno" aria-label="Play Classic UNO" className="lobby-image-tile"><img src="/lobby/uno.WEBP" alt="Classic UNO game tile" className="lobby-complete-tile-image"/></Link></div></section>
 <section className="lobby-mini-section mt-3"><div className="lobby-section-heading"><span><Gamepad2 size={17}/> MINI GAMES</span><small>5 GAMES</small></div><div className="lobby-mini-grid"><Link href="/games/lucky-spin" aria-label="Play Lucky Spin" className="lobby-image-tile"><img src="/lobby/lucky.WEBP" alt="Lucky Spin game tile" className="lobby-complete-tile-image"/></Link><Link href="/games/slots" aria-label="Play Slots" className="lobby-image-tile"><img src="/lobby/slot.WEBP" alt="Slots game tile" className="lobby-complete-tile-image"/></Link><Link href="/games/tic-tac-toe" aria-label="Play Tic Tac Toe" className="lobby-image-tile"><img src="/lobby/tic-tac-toe.WEBP" alt="Tic Tac Toe game tile" className="lobby-complete-tile-image"/></Link><Link href="/games/wordle" aria-label="Play Wordle" className="lobby-image-tile"><img src="/lobby/wordle.WEBP" alt="Wordle game tile" className="lobby-complete-tile-image"/></Link><Link href="/games/rock-paper-scissors" aria-label="Play Rock Paper Scissors" className="lobby-image-tile"><img src="/lobby/rock-paper-scissors.WEBP" alt="Rock Paper Scissors game tile" className="lobby-complete-tile-image"/></Link></div></section>
 
 <section id="friends" className="mt-6"><div className="mb-2 flex items-center justify-between"><div><p className="eyebrow">Your people</p><h2 className="serif text-xl">Friends & account</h2></div><Link href="/profile" className="karden-icon"><UserRound size={18}/></Link></div><div className="karden-tools"><ClubTools displayName={displayName} avatar={avatar}/></div></section>
 <footer id="leaderboard" className="mt-6 border-t border-[#c9a96e]/20 pt-4 text-center text-[9px] tracking-[.2em] text-[#c9a96e]/55">KARDEN · YOUR PRIVATE GAME CLUB · {ready?"READY":"CONNECTING"}</footer></div></main>;
}
