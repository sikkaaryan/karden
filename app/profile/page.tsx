"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, Spade, Trophy, Gamepad2, Medal, Users, Save, LockKeyhole, LogOut } from "lucide-react";
import { ensureGuest, supabase } from "@/lib/supabase";
import { CharacterAvatar, DEFAULT_AVATAR, toStoredAvatar, toCharacterAvatar } from "@/components/character-avatar";
import { AvatarPicker, uploadProfileAvatar } from "@/components/avatar-picker";
import { AudioToggle } from "@/components/audio-toggle";

type Profile = { displayName: string; avatar: string; gamesPlayed: number; wins: number; losses: number; draws: number };

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState(DEFAULT_AVATAR);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"create" | "signin">("create");
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function loadProfile() {
    await ensureGuest();
    const db = supabase();
    const [{ data, error }, { data: authData }] = await Promise.all([
      db.rpc("karden_my_profile"),
      db.auth.getUser(),
    ]);
    if (error) throw error;
    const p = data as Profile;
    setProfile(p);
    setName(p.displayName === "Player" ? "" : p.displayName);
    setAvatar(toCharacterAvatar(p.avatar));
    setIsSignedIn(!!authData.user && !authData.user.is_anonymous);
  }

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        await loadProfile();
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Could not load your profile.");
      }
    })();
    const { data: listener } = supabase().auth.onAuthStateChange((_event, session) => {
      if (active) setIsSignedIn(!!session?.user && !session.user.is_anonymous);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function saveProfile() {
    setBusy(true); setSaved(false); setError(""); setMessage("");
    try {
      const finalAvatar = avatarFile ? await uploadProfileAvatar(avatarFile) : avatar;
      const { data, error } = await supabase().rpc("karden_update_profile", {
        p_display_name: name.trim(),
        p_avatar: toStoredAvatar(finalAvatar),
      });
      if (error) throw error;
      setProfile(data as Profile);
      setAvatar(finalAvatar);
      setAvatarFile(null);
      setSaved(true);
      setMessage("Your profile is saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save profile.");
    } finally { setBusy(false); }
  }

  async function accessAccount() {
    setBusy(true); setError(""); setMessage("");
    try {
      const db = supabase();
      const normalizedEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || password.length < 8) {
        throw new Error("Enter a valid email and a password with at least 8 characters.");
      }
      if (authMode === "create") {
        if (!name.trim() || name.trim().length > 24) throw new Error("Choose a display name (1–24 characters) in your profile first.");
        await ensureGuest();
        const { data: result, error: invokeError } = await db.functions.invoke("karden-set-credentials", {
          body: { email: normalizedEmail, password },
        });
        if (invokeError) throw invokeError;
        if (!result?.session?.access_token || !result?.session?.refresh_token) {
          throw new Error("Account created, but KARDEN could not establish your session. Sign in with the same email and password.");
        }
        const { data: sessionData, error: sessionError } = await db.auth.setSession({
          access_token: result.session.access_token,
          refresh_token: result.session.refresh_token,
        });
        if (sessionError) throw sessionError;
        if (!sessionData.user || sessionData.user.is_anonymous) throw new Error("KARDEN could not confirm your new account session.");
        const finalAvatar = avatarFile ? await uploadProfileAvatar(avatarFile) : avatar;
        const { error: profileError } = await db.rpc("karden_update_profile", {
          p_display_name: name.trim(),
          p_avatar: toStoredAvatar(finalAvatar),
        });
        if (profileError) throw profileError;
        setAvatar(finalAvatar);
        setAvatarFile(null);
        setIsSignedIn(true);
        setMessage("Account created. Your profile and friend code are kept with this account.");
      } else {
        const { error: signInError } = await db.auth.signInWithPassword({ email: normalizedEmail, password });
        if (signInError) throw signInError;
        await loadProfile();
        setMessage("You're signed in. Your saved profile is ready.");
      }
      setPassword("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not complete account access.");
    } finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true); setError(""); setMessage("");
    try {
      const { error } = await supabase().auth.signOut();
      if (error) throw error;
      await ensureGuest();
      await loadProfile();
      setPassword("");
      setMessage("You've been signed out on this device.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign out.");
    } finally { setBusy(false); }
  }

  const rate = profile?.gamesPlayed ? Math.round(profile.wins / profile.gamesPlayed * 100) : 0;

  return (
    <main className="min-h-screen px-5 py-8 flex justify-center">
      <div className="w-full max-w-md">
        <header className="flex items-center justify-between mb-10">
          <Link href="/" className="secondary !p-2"><ArrowLeft size={18}/></Link>
          <div className="flex items-center gap-2 tracking-[.25em] text-xs"><Spade size={15} className="gold"/> KARDEN</div>
          <span className="eyebrow">Profile</span>
        </header>
        <p className="eyebrow mb-2">Your club record</p>
        <h1 className="serif text-4xl gold mb-7">Player profile</h1>
        {error && <section className="panel p-4 mb-4 text-sm text-red-200">{error}</section>}
        {!profile ? <section className="panel p-5 text-sm muted">Loading your profile…</section> : <>
          <section className="panel p-5 mb-4">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-14 h-14 rounded-full border border-[var(--line)] bg-[#1c3025] flex items-center justify-center overflow-hidden">
                {avatar.startsWith("https://") ? <Image src={avatar} alt="Your uploaded avatar" width={56} height={56} unoptimized className="w-full h-full object-cover"/> : <CharacterAvatar avatar={avatar} name={name || profile.displayName} size={56}/>}
              </div>
              <div><p className="serif text-xl">{name || profile.displayName}</p><p className="muted text-xs mt-1">Private club member</p></div>
            </div>
            <label className="label">Display name</label>
            <input className="field mb-4" maxLength={24} value={name} placeholder="Your table name" onChange={e => { setName(e.target.value); setSaved(false); }}/>
            <label className="label">Your character</label>
            <AvatarPicker avatar={avatar} onChange={value => { setAvatar(value); setAvatarFile(null); setSaved(false); }} file={avatarFile} onFileChange={file => { setAvatarFile(file); setSaved(false); }}/>
            <button onClick={() => void saveProfile()} disabled={busy || !name.trim() || name.trim().length > 24} className="primary w-full mt-4 flex items-center justify-center gap-2 disabled:opacity-40">{busy ? "Please wait…" : saved ? "Saved" : "Save profile"}<Save size={15}/></button>
          </section>

          <section className="panel relative z-30 p-5 mb-4">
            <div className="flex items-center justify-between gap-3">
              <div><p className="eyebrow">Preferences</p><p className="text-sm mt-1">Game audio</p><p className="muted text-xs mt-1">Manage sound effects and music across games.</p></div>
              <AudioToggle />
            </div>
          </section>

          <section className="panel p-5 mb-4">
            <div className="flex items-center justify-between mb-4">
              <div><p className="eyebrow">KARDEN account</p><p className="text-sm mt-1">{isSignedIn ? "Signed in" : "Guest session"}</p></div>
              {isSignedIn && <button type="button" onClick={() => void logout()} disabled={busy} className="secondary flex items-center gap-2 text-xs"><LogOut size={14}/> Log out</button>}
            </div>
            {!isSignedIn && <>
              <div className="grid grid-cols-2 gap-2 mb-3">
                <button type="button" onClick={() => setAuthMode("create")} className={`rounded-lg py-2 text-xs ${authMode === "create" ? "bg-[#c9a96e] text-black" : "bg-white/5 muted"}`}>Create account</button>
                <button type="button" onClick={() => setAuthMode("signin")} className={`rounded-lg py-2 text-xs ${authMode === "signin" ? "bg-[#c9a96e] text-black" : "bg-white/5 muted"}`}>Sign in</button>
              </div>
              <div className="space-y-2">
                <div><label className="label" htmlFor="profile-account-email">Email address</label><input id="profile-account-email" className="field w-full" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)}/></div>
                <div><label className="label" htmlFor="profile-account-password">Password</label><input id="profile-account-password" className="field w-full" type="password" autoComplete={authMode === "create" ? "new-password" : "current-password"} minLength={8} placeholder="At least 8 characters" value={password} onChange={e => setPassword(e.target.value)}/></div>
                <button type="button" disabled={busy || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || password.length < 8} onClick={() => void accessAccount()} className="primary w-full flex items-center justify-center gap-2 disabled:opacity-40"><LockKeyhole size={15}/>{busy ? "Please wait…" : authMode === "create" ? "Create account" : "Sign in"}</button>
              </div>
              <p className="muted text-[11px] leading-5 mt-2">{authMode === "create" ? "Your current guest profile, friend code and game history stay with this account." : "Sign in to restore the profile and game history linked to your account."}</p>
            </>}
          </section>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <section className="panel p-4"><div className="flex items-center gap-2 gold mb-2"><Gamepad2 size={16}/><span className="eyebrow">Games</span></div><p className="serif text-3xl">{profile.gamesPlayed}</p><p className="muted text-xs mt-1">Completed matches</p></section>
            <section className="panel p-4"><div className="flex items-center gap-2 gold mb-2"><Trophy size={16}/><span className="eyebrow">Wins</span></div><p className="serif text-3xl">{profile.wins}</p><p className="muted text-xs mt-1">{rate}% win rate</p></section>
            <section className="panel p-4"><div className="flex items-center gap-2 gold mb-2"><Medal size={16}/><span className="eyebrow">Losses</span></div><p className="serif text-3xl">{profile.losses}</p><p className="muted text-xs mt-1">Matches lost</p></section>
            <section className="panel p-4"><div className="flex items-center gap-2 gold mb-2"><Users size={16}/><span className="eyebrow">Draws</span></div><p className="serif text-3xl">{profile.draws}</p><p className="muted text-xs mt-1">Tied matches</p></section>
          </div>
        </>}
        {message && <p className="text-xs text-emerald-300 mb-3">{message}</p>}
        <Link href="/" className="primary block text-center mt-7">Back to the table</Link>
      </div>
    </main>
  );
}
