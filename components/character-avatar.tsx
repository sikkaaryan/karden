"use client";
import Image from "next/image";
import { useId } from "react";

export const DEFAULT_AVATAR="character-01";
export const CHARACTER_AVATARS=Array.from({length:12},(_,i)=>`character-${String(i+1).padStart(2,"0")}`);
const STORED_AVATARS=["ace","♠","♥","♦","♣","🦊","🐺","🦅","🐉","🦁","🦉","🦋"];
export function toStoredAvatar(avatar:string){const index=CHARACTER_AVATARS.indexOf(avatar);return index>=0?STORED_AVATARS[index]:avatar;}
export function toCharacterAvatar(avatar:string){if(avatar.startsWith("https://"))return avatar;const characterIndex=CHARACTER_AVATARS.indexOf(avatar);if(characterIndex>=0)return avatar;const storedIndex=STORED_AVATARS.indexOf(avatar);return storedIndex>=0?CHARACTER_AVATARS[storedIndex]:DEFAULT_AVATAR;}

type Look={skin:string;hair:string;shirt:string;coat:string;hairPath:string;part?:string;beard?:boolean;glasses?:boolean;turban?:boolean;earrings?:boolean;};
const looks:Look[]=[
 {skin:"#D99B72",hair:"#24201F",shirt:"#E5D6C1",coat:"#263A32",hairPath:"M13 39Q8 10 34 5Q60 0 68 27L65 43Q60 25 49 20Q33 13 21 30L18 49Z",part:"M37 9Q32 22 25 27"},
 {skin:"#F0C49B",hair:"#6D3D2A",shirt:"#F1E6D5",coat:"#7A4B3B",hairPath:"M12 42Q7 9 34 5Q65 2 69 34L65 60Q58 43 57 31Q44 17 26 26Q19 34 16 58Z",earrings:true},
 {skin:"#9B6248",hair:"#17191D",shirt:"#211F22",coat:"#783E35",hairPath:"M11 39Q8 8 36 5Q65 3 69 34L65 45Q60 23 49 19Q30 12 17 36Z",beard:true,glasses:true},
 {skin:"#E8B98D",hair:"#2B211E",shirt:"#E9D8B8",coat:"#263D32",hairPath:"M12 40Q8 8 36 5Q66 4 69 35L64 57Q60 34 54 24Q36 15 19 31Z",earrings:true,part:"M40 8Q45 20 55 25"},
 {skin:"#C78360",hair:"#292A32",shirt:"#E9E1D7",coat:"#343D50",hairPath:"M11 42Q7 8 37 5Q65 3 69 35L64 49Q58 24 48 20Q30 14 17 36Z",beard:true,turban:true},
 {skin:"#F2C9A8",hair:"#3C2A27",shirt:"#F1E4D4",coat:"#713C42",hairPath:"M12 39Q8 9 35 5Q63 3 69 34L65 61Q57 42 56 27Q39 14 22 28L16 54Z",earrings:true},
 {skin:"#A86C50",hair:"#171717",shirt:"#E5D9C7",coat:"#283A43",hairPath:"M12 39Q7 9 36 5Q65 3 69 34L65 49Q58 25 48 20Q28 13 17 36Z",glasses:true},
 {skin:"#DCA77F",hair:"#5B3828",shirt:"#EDE2D0",coat:"#55466A",hairPath:"M12 39Q8 8 36 5Q65 3 69 34L64 59Q59 39 57 27Q41 14 21 29L16 55Z",earrings:true},
 {skin:"#8F5944",hair:"#211A1A",shirt:"#D8C7AE",coat:"#354C3F",hairPath:"M10 40Q7 8 36 4Q67 2 70 35L65 51Q57 24 48 18Q28 13 16 36Z",beard:true,part:"M37 8Q34 20 25 26"},
 {skin:"#E9B58E",hair:"#25202B",shirt:"#F0E4D1",coat:"#76513E",hairPath:"M11 41Q8 8 37 5Q66 4 69 35L65 60Q58 38 55 25Q37 14 20 30L16 54Z",glasses:true,earrings:true},
 {skin:"#BD8060",hair:"#30221D",shirt:"#E6D8C4",coat:"#394A60",hairPath:"M12 39Q8 9 36 5Q65 3 69 34L64 57Q58 34 51 23Q34 14 18 33Z",turban:true,beard:true},
 {skin:"#F0C4A0",hair:"#392A2C",shirt:"#EADCC8",coat:"#4A3B65",hairPath:"M11 40Q8 8 36 5Q65 3 69 34L64 59Q57 39 55 26Q39 15 20 29L16 54Z",earrings:true,part:"M42 8Q45 20 56 26"}
];

export function CharacterAvatar({avatar=DEFAULT_AVATAR,name="Player",size=44,className=""}:{avatar?:string;name?:string;size?:number;className?:string}){
 const reactId=useId().replace(/:/g,"");
 const normalizedAvatar=toCharacterAvatar(avatar);
 if(normalizedAvatar.startsWith("https://"))return <Image src={normalizedAvatar} alt={`${name} avatar`} width={size} height={size} unoptimized className={`block rounded-full object-cover ${className}`} style={{width:size,height:size,flexShrink:0}}/>;
 const parsedIndex=Number(normalizedAvatar.slice("character-".length))-1;
 const index=Number.isFinite(parsedIndex)&&parsedIndex>=0?parsedIndex:0;
 const look=looks[index%looks.length];
 const id=`karden-avatar-${reactId}`;
 return <svg role="img" aria-label={`${name} illustrated avatar`} width={size} height={size} viewBox="0 0 80 80" className={className} style={{width:size,height:size,display:"block",flexShrink:0,verticalAlign:"middle"}}>
  <defs>
   <clipPath id={`${id}-clip`}><circle cx="40" cy="40" r="38.5"/></clipPath>
   <radialGradient id={`${id}-bg`} cx="35%" cy="22%" r="85%"><stop offset="0" stopColor="#355443"/><stop offset="1" stopColor="#101D19"/></radialGradient>
   <linearGradient id={`${id}-skin`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#F8D2B0"/><stop offset=".45" stopColor={look.skin}/><stop offset="1" stopColor="#8D5542"/></linearGradient>
   <linearGradient id={`${id}-coat`} x1="0" y1="0" x2="1" y2="1"><stop stopColor={look.coat}/><stop offset="1" stopColor="#101B19"/></linearGradient>
   <filter id={`${id}-shadow`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.3"/></filter>
  </defs>
  <g clipPath={`url(#${id}-clip)`}>
   <rect width="80" height="80" fill={`url(#${id}-bg)`}/>
   <circle cx="16" cy="15" r="21" fill="#D9B778" opacity=".08"/>
   <path d="M5 83Q7 57 25 54L40 61L55 54Q74 59 76 83Z" fill={`url(#${id}-coat)`}/>
   <path d="M31 54L40 66L49 54L46 80H34Z" fill={look.shirt}/>
   <path d="M34 52H46V63Q40 69 34 63Z" fill={`url(#${id}-skin)`}/>
   <ellipse cx="17" cy="42" rx="5" ry="8" fill={`url(#${id}-skin)`}/>
   <ellipse cx="63" cy="42" rx="5" ry="8" fill={`url(#${id}-skin)`}/>
   <path d="M20 29Q20 12 40 12Q60 12 60 31L57 48Q53 59 40 60Q27 59 23 48Z" fill={`url(#${id}-skin)`}/>
   <path d="M26 38Q31 35 36 38M44 38Q49 35 54 38" fill="none" stroke="#4A3028" strokeWidth="1.6" strokeLinecap="round"/>
   <ellipse cx="32" cy="42" rx="1.7" ry="2.2" fill="#241C19"/><ellipse cx="48" cy="42" rx="1.7" ry="2.2" fill="#241C19"/>
   <circle cx="32.5" cy="41.5" r=".55" fill="#fff"/><circle cx="48.5" cy="41.5" r=".55" fill="#fff"/>
   <path d="M40 43L38 49Q40 51 42 49" fill="none" stroke="#9A5F4B" strokeWidth="1.1" strokeLinecap="round"/>
   <path d="M34 54Q40 57 46 53" fill="none" stroke="#773D39" strokeWidth="1.5" strokeLinecap="round"/>
   <path d={look.hairPath} fill={look.hair}/>
   <path d="M19 29Q23 17 35 15" fill="none" stroke="#FFFFFF" strokeOpacity=".14" strokeWidth="2" strokeLinecap="round"/>
   {look.part&&<path d={look.part} fill="none" stroke="#B58A68" strokeOpacity=".45" strokeWidth="1.2"/>}
   {look.beard&&<path d="M24 48Q27 61 40 63Q53 61 56 48Q52 53 47 52Q40 57 33 52Q28 53 24 48Z" fill={look.hair} opacity=".94"/>}
   {look.turban&&<><path d="M14 29Q17 7 40 7Q64 7 67 29Q53 22 40 23Q26 22 14 29Z" fill="#733D42"/><path d="M17 22Q39 15 63 23" fill="none" stroke="#C18B69" strokeWidth="1.3" opacity=".8"/><path d="M40 9V24" stroke="#C18B69" strokeWidth="1.2"/></>}
   {look.glasses&&<><rect x="23" y="36" width="17" height="12" rx="4" fill="#17201E" fillOpacity=".18" stroke="#1A1C1B" strokeWidth="2"/><rect x="42" y="36" width="16" height="12" rx="4" fill="#17201E" fillOpacity=".18" stroke="#1A1C1B" strokeWidth="2"/><path d="M40 40H42" stroke="#1A1C1B" strokeWidth="2"/></>}
   {look.earrings&&<><path d="M17 47Q13 54 18 57" fill="none" stroke="#D9B778" strokeWidth="1.5"/><path d="M63 47Q67 54 62 57" fill="none" stroke="#D9B778" strokeWidth="1.5"/><circle cx="18" cy="58" r="2" fill="#D9B778"/><circle cx="62" cy="58" r="2" fill="#D9B778"/></>}
   <path d="M39 68L40 72L41 68" fill="none" stroke="#D9B778" strokeWidth="1" opacity=".9"/>
  </g>
  <circle cx="40" cy="40" r="38.5" fill="none" stroke="#D9B778" strokeWidth="1.4" strokeOpacity=".85"/>
  <circle cx="40" cy="40" r="36.2" fill="none" stroke="#F6E6C6" strokeWidth=".45" strokeOpacity=".4"/>
 </svg>;
}
