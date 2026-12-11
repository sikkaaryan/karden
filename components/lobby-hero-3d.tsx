"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { ArrowRight } from "lucide-react";

type SceneProps = { onPlay: () => void; onReady?: () => void; onError?: () => void };

export function LobbyHero3D({ onPlay, onReady, onError }: SceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const readyCallback = useRef(onReady);
  const errorCallback = useRef(onError);
  readyCallback.current = onReady;
  errorCallback.current = onError;

  useEffect(() => {
    const root = host.current;
    if (!root) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#06130e");
    scene.fog = new THREE.FogExp2("#06130e", 0.014);

    // Portrait-first framing keeps the full table, cards, banquette and palms in view.
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 110);
    camera.position.set(0, 8.1, 16.2);
    camera.lookAt(0, 2.35, -1.05);

    let renderer: THREE.WebGLRenderer;
    try {
      // Let Three.js negotiate WebGL2 first and fall back to WebGL1 where supported.
      const canvas = document.createElement("canvas");
      renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: true, powerPreference: "high-performance" });
    } catch (error) {
      console.error("KARDEN 3D initialisation failed:", error);
      errorCallback.current?.();
      return;
    }
    try {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setSize(root.clientWidth, root.clientHeight);
    renderer.domElement.className = "karden-casino-canvas";
    renderer.domElement.setAttribute("aria-hidden", "true");
    root.appendChild(renderer.domElement);

    const mat = (color: string, metalness = 0, roughness = .5) => new THREE.MeshStandardMaterial({ color: Number.parseInt(color.replace("#", ""), 16), metalness, roughness });
    const gold = mat("#d8ad59", .82, .24);
    const darkGold = mat("#725025", .78, .3);
    const emerald = mat("#073b2a", .18, .42);
    const felt = mat("#075039", .04, .92);
    const ivory = mat("#f3e7c9", .04, .38);

    // Procedural PBR surface maps: fine grain keeps the room from reading as flat primitives.
    function surfaceTexture(base: string, grain: string, mode: "felt" | "wood" | "leather") {
      const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 512;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = base; ctx.fillRect(0, 0, 512, 512);
      if (mode === "wood") {
        for (let y = 0; y < 512; y += 4) {
          ctx.strokeStyle = y % 12 === 0 ? "#d5a85b22" : "#00000018";
          ctx.lineWidth = y % 12 === 0 ? 2 : 1;
          ctx.beginPath(); ctx.moveTo(0, y);
          for (let x = 0; x <= 512; x += 32) ctx.lineTo(x, y + Math.sin(x * .035 + y) * 2.5);
          ctx.stroke();
        }
      } else {
        for (let i = 0; i < 18000; i++) {
          const x = Math.random() * 512, y = Math.random() * 512;
          ctx.fillStyle = i % 2 ? grain + "20" : "#ffffff0a";
          ctx.fillRect(x, y, mode === "felt" ? 1.4 : 2, mode === "felt" ? 1.4 : 2);
        }
        if (mode === "leather") {
          for (let y = 12; y < 512; y += 24) for (let x = 12; x < 512; x += 24) {
            ctx.strokeStyle = "#d9b87918"; ctx.lineWidth = 1; ctx.strokeRect(x, y, 1, 1);
          }
        }
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(mode === "wood" ? 2 : 1, mode === "wood" ? 1 : 1);
      texture.anisotropy = 4;
      texture.encoding = THREE.sRGBEncoding;
      return texture;
    }
    const feltMap = surfaceTexture("#075039", "#7bb89a", "felt");
    const woodMap = surfaceTexture("#24150d", "#c28b43", "wood");
    const leatherMap = surfaceTexture("#160f0b", "#a8753e", "leather");
    felt.map = feltMap;
    const timber = new THREE.MeshStandardMaterial({ color: "#6f4522", map: woodMap, metalness: .32, roughness: .3 });
    const leather = new THREE.MeshStandardMaterial({ color: "#24150f", map: leatherMap, metalness: .08, roughness: .34 });
    const velvet = new THREE.MeshStandardMaterial({ color: "#08251b", map: surfaceTexture("#08251b", "#4a755c", "leather"), roughness: .92 });

    scene.add(new THREE.HemisphereLight("#b9d8c6", "#07100b", 0.38));
    const key = new THREE.DirectionalLight("#ffe0a0", 0.95);
    key.position.set(-5, 11, 7); key.intensity = 1.35; key.castShadow = true; key.shadow.mapSize.set(1536, 1536); scene.add(key);
    const rim = new THREE.PointLight("#00d99a", 4.1, 22, 1.7);
    rim.position.set(5, 4, -5); scene.add(rim);
    const warm = new THREE.PointLight("#f0ad4e", 5.0, 22, 1.7);
    warm.position.set(-5, 5, 2); scene.add(warm);
    const overhead = new THREE.PointLight("#ffe4ad", 4.0, 20, 1.7);
    overhead.position.set(0, 8, 0); scene.add(overhead);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshPhysicalMaterial({ color: "#17170f", map: surfaceTexture("#17170f", "#b48b4c", "wood"), roughness: .2, metalness: .34, clearcoat: .8, clearcoatRoughness: .16 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -.18; floor.receiveShadow = true; scene.add(floor);

    // Sculpted oval casino table: dark timber plinth, brass rails and emerald felt.
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.35, .8, 96), timber);
    base.scale.z = .72; base.position.y = .35; base.castShadow = true; base.receiveShadow = true; scene.add(base);
    const upholsteredRail = new THREE.Mesh(new THREE.TorusGeometry(4.67, .17, 16, 96), leather);
    upholsteredRail.rotation.x = Math.PI / 2; upholsteredRail.scale.set(1, .72, 1); upholsteredRail.position.y = 1.01; upholsteredRail.castShadow = true; scene.add(upholsteredRail);
    const railPiping = new THREE.Mesh(new THREE.TorusGeometry(4.72, .022, 8, 96), gold);
    railPiping.rotation.x = Math.PI / 2; railPiping.scale.set(1, .72, 1); railPiping.position.y = 1.12; scene.add(railPiping);
    const brassBand = new THREE.Mesh(new THREE.CylinderGeometry(4.96, 4.72, .16, 96), gold);
    brassBand.scale.z = .72; brassBand.position.y = .78; brassBand.castShadow = true; scene.add(brassBand);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(4.78, 4.78, .25, 96), emerald);
    top.scale.z = .72; top.position.y = .94; top.castShadow = true; top.receiveShadow = true; scene.add(top);
    const feltTop = new THREE.Mesh(new THREE.CylinderGeometry(4.55, 4.55, .06, 96), felt);
    feltTop.scale.z = .72; feltTop.position.y = 1.095; feltTop.receiveShadow = true; scene.add(feltTop);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(4.7, .095, 12, 96), gold);
    rail.rotation.x = Math.PI / 2; rail.scale.set(1, .72, 1); rail.position.y = 1.13; rail.castShadow = true; scene.add(rail);
    const innerRail = new THREE.Mesh(new THREE.TorusGeometry(4.42, .025, 8, 96), darkGold);
    innerRail.rotation.x = Math.PI / 2; innerRail.scale.set(1, .72, 1); innerRail.position.y = 1.14; scene.add(innerRail);
    const feltInlay = new THREE.Mesh(new THREE.TorusGeometry(3.95, .018, 8, 96), gold);
    feltInlay.rotation.x = Math.PI / 2; feltInlay.scale.set(1, .72, 1); feltInlay.position.y = 1.13; scene.add(feltInlay);
    const centerMedallion = new THREE.Mesh(new THREE.CylinderGeometry(.46, .46, .018, 48), darkGold);
    centerMedallion.position.set(0, 1.14, 1.85); centerMedallion.scale.z = .72; scene.add(centerMedallion);
    const centerMark = new THREE.Mesh(new THREE.TorusGeometry(.32, .018, 8, 48), gold);
    centerMark.rotation.x = Math.PI / 2; centerMark.scale.set(1, .72, 1); centerMark.position.set(0, 1.155, 1.85); scene.add(centerMark);
    const medallionCanvas = document.createElement("canvas"); medallionCanvas.width = 256; medallionCanvas.height = 256;
    const medallionCtx = medallionCanvas.getContext("2d")!;
    medallionCtx.fillStyle = "#1a1209"; medallionCtx.beginPath(); medallionCtx.arc(128,128,120,0,Math.PI*2); medallionCtx.fill();
    medallionCtx.strokeStyle = "#e0b765"; medallionCtx.lineWidth = 8; medallionCtx.stroke();
    medallionCtx.fillStyle = "#e8c778"; medallionCtx.font = "bold 94px Georgia"; medallionCtx.textAlign = "center"; medallionCtx.textBaseline = "middle"; medallionCtx.fillText("♠",128,116);
    medallionCtx.font = "bold 28px Georgia"; medallionCtx.fillText("KARDEN",128,196);
    const medallionTexture = new THREE.CanvasTexture(medallionCanvas); medallionTexture.encoding = THREE.sRGBEncoding;
    const medallionFace = new THREE.Mesh(new THREE.CircleGeometry(.43,48),new THREE.MeshStandardMaterial({map:medallionTexture,roughness:.3,metalness:.25}));
    medallionFace.rotation.x = -Math.PI/2; medallionFace.position.set(0,1.154,1.85); scene.add(medallionFace);

    // Back wall and glowing architectural arches establish a private-club room.
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(28, 15), velvet);
    wall.position.set(0, 5.3, -7.5); wall.receiveShadow = true; scene.add(wall);

    // Give the club a real architectural silhouette instead of a flat green backdrop.
    const panelMat = mat("#10291f", .22, .42);
    const trimMat = mat("#9a743d", .72, .3);
    const darkPanelMat = mat("#06130e", .28, .48);
    for (let side = -1; side <= 1; side++) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(3.65, 5.4, .16), panelMat);
      panel.position.set(side * 4.55, 4.45, -7.28); panel.castShadow = true; scene.add(panel);
      const inset = new THREE.Mesh(new THREE.BoxGeometry(3.28, 4.95, .045), darkPanelMat);
      inset.position.set(side * 4.55, 4.45, -7.17); scene.add(inset);
      const verticalTrim = new THREE.Mesh(new THREE.BoxGeometry(.045, 5.25, .07), trimMat);
      for (const offset of [-1.78, 1.78]) {
        verticalTrim.position.set(side * 4.55 + offset, 4.45, -7.08); scene.add(verticalTrim);
      }
      const horizontalTrim = new THREE.Mesh(new THREE.BoxGeometry(3.55, .045, .07), trimMat);
      for (const y of [1.85, 7.05]) {
        horizontalTrim.position.set(side * 4.55, y, -7.08); scene.add(horizontalTrim);
      }
    }
    // Fluted columns frame the card-club stage and create depth on narrow screens.
    for (const x of [-7.2, 7.2]) {
      const column = new THREE.Mesh(new THREE.CylinderGeometry(.28, .34, 7.2, 20), darkGold);
      column.position.set(x, 3.65, -6.95); column.castShadow = true; scene.add(column);
      for (const y of [.35, 6.95]) {
        const capital = new THREE.Mesh(new THREE.CylinderGeometry(.48, .42, .22, 24), gold);
        capital.position.set(x, y, -6.95); scene.add(capital);
      }
      const sconce = new THREE.Group(); sconce.position.set(x * .72, 4.9, -6.85); scene.add(sconce);
      const backplate = new THREE.Mesh(new THREE.BoxGeometry(.42, .78, .12), darkGold); sconce.add(backplate);
      const shade = new THREE.Mesh(new THREE.SphereGeometry(.19, 16, 12), new THREE.MeshStandardMaterial({color:"#f4d7a0",emissive:"#d9953e",emissiveIntensity:.45,roughness:.35}));
      shade.position.z = .12; sconce.add(shade);
      const sconceLight = new THREE.PointLight("#d9a85e", .65, 4, 2); sconceLight.position.set(0, 0, .3); sconce.add(sconceLight);
    }
    for (let i = 0; i < 3; i++) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(3.2 + i * .55, .045, 10, 80, Math.PI), i === 1 ? gold : darkGold);
      arch.position.set(0, 3.2, -7.25 + i * .04); arch.rotation.z = Math.PI; arch.scale.y = 1.35; scene.add(arch);
    }
    // The focal wall carries a custom crowned-spade club crest.
    const crestCanvas = document.createElement("canvas"); crestCanvas.width = 512; crestCanvas.height = 512;
    const crestCtx = crestCanvas.getContext("2d")!;
    crestCtx.clearRect(0, 0, 512, 512);
    crestCtx.strokeStyle = "#d9ad5e"; crestCtx.lineWidth = 12;
    crestCtx.beginPath(); crestCtx.moveTo(256, 120); crestCtx.bezierCurveTo(185, 42, 92, 142, 160, 232); crestCtx.bezierCurveTo(191, 272, 229, 264, 256, 236); crestCtx.bezierCurveTo(283, 264, 321, 272, 352, 232); crestCtx.bezierCurveTo(420, 142, 327, 42, 256, 120); crestCtx.stroke();
    crestCtx.beginPath(); crestCtx.moveTo(256, 235); crestCtx.lineTo(220, 315); crestCtx.lineTo(292, 315); crestCtx.closePath(); crestCtx.fillStyle = "#d9ad5e"; crestCtx.fill();
    crestCtx.fillStyle = "#f0d28e"; crestCtx.font = "bold 112px Georgia"; crestCtx.textAlign = "center"; crestCtx.fillText("K", 256, 220);
    crestCtx.font = "bold 64px Georgia"; crestCtx.fillText("♛", 256, 85);
    const crestTexture = new THREE.CanvasTexture(crestCanvas); crestTexture.encoding = THREE.sRGBEncoding;
    const crest = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), new THREE.MeshBasicMaterial({ map: crestTexture, transparent: true, depthWrite: false }));
    crest.position.set(0, 5.2, -7.02); scene.add(crest);

    // Sculpted gold laurel branches around the crowned spade crest.
    const laurel = new THREE.Group(); laurel.position.set(0, 4.95, -6.94); scene.add(laurel);
    const laurelMat = new THREE.MeshStandardMaterial({ color: "#c99a4b", metalness: .82, roughness: .24, emissive: "#5b3510", emissiveIntensity: .12, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const branchPoints: THREE.Vector3[] = [];
      for (let i = 0; i <= 18; i++) {
        const u = i / 18;
        branchPoints.push(new THREE.Vector3(side * (.58 + .95 * Math.sin(u * Math.PI * .72)), -1.05 + u * 2.25, 0));
      }
      const branch = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(branchPoints), 36, .025, 8, false), laurelMat);
      laurel.add(branch);
      for (let i = 0; i < 9; i++) {
        const u = i / 9;
        const point = branchPoints[Math.round(u * 18)];
        const leafShape = new THREE.Shape();
        leafShape.moveTo(0, 0); leafShape.quadraticCurveTo(side * .22, .14, side * .4, .02); leafShape.quadraticCurveTo(side * .2, -.1, 0, 0);
        const leaf = new THREE.Mesh(new THREE.ShapeGeometry(leafShape, 8), laurelMat);
        leaf.position.set(point.x, point.y, .015);
        leaf.rotation.z = side * (i % 2 ? -.62 : .62);
        leaf.scale.set(.72, .72, .72);
        laurel.add(leaf);
      }
    }

    // Art-Deco arch and pilasters frame the club crest like a real members' lounge.
    const outerArch = new THREE.Mesh(new THREE.TorusGeometry(3.05, .085, 14, 72, Math.PI), gold);
    outerArch.position.set(0, 3.65, -7.06); scene.add(outerArch);
    const innerArch = new THREE.Mesh(new THREE.TorusGeometry(2.78, .035, 10, 72, Math.PI), darkGold);
    innerArch.position.set(0, 3.65, -7.04); scene.add(innerArch);
    for (const x of [-3.05, 3.05]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(.22, 3.5, .24), timber);
      pilaster.position.set(x, 1.95, -7.02); pilaster.castShadow = true; scene.add(pilaster);
      const pilasterEdge = new THREE.Mesh(new THREE.BoxGeometry(.035, 3.45, .05), gold);
      pilasterEdge.position.set(x + (x < 0 ? .12 : -.12), 1.95, -6.88); scene.add(pilasterEdge);
      for (const y of [.28, 3.65]) {
        const capital = new THREE.Mesh(new THREE.BoxGeometry(.42, .13, .32), gold);
        capital.position.set(x, y, -6.98); scene.add(capital);
      }
    }

    // Keep the central crest unobstructed: low side lounge chairs frame the room instead of a blocking sofa.
    for (const side of [-1, 1]) {
      const chair = new THREE.Group(); chair.position.set(side * 4.15, .9, -4.05); chair.rotation.y = side * -.12; scene.add(chair);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.55, .28, 1.12), leather); seat.position.y = .58; seat.castShadow = true; chair.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.55, .82, .24), leather); back.position.set(0, 1.08, -.43); back.castShadow = true; chair.add(back);
      const seatTrim = new THREE.Mesh(new THREE.BoxGeometry(1.58, .035, 1.14), gold); seatTrim.position.y = .42; chair.add(seatTrim);
      for (const x of [-.72, .72]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(.2, .62, .9), leather); arm.position.set(x, .82, -.02); chair.add(arm);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(.23, .045, .92), gold); cap.position.set(x, 1.14, -.02); chair.add(cap);
        for (const z of [-.38, .38]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(.045, .055, .48, 10), darkGold); leg.position.set(x, .24, z); chair.add(leg);
        }
      }
      for (let tuft = 0; tuft < 3; tuft++) {
        const stud = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), gold);
        stud.position.set((tuft - 1) * .42, 1.08, -.29); chair.add(stud);
      }
    }

    // Tall palms in hammered brass planters soften the architecture at both edges.
    const leafMat = new THREE.MeshStandardMaterial({ color: "#1b6546", roughness: .72, side: THREE.DoubleSide });
    const palmFronds: Array<{ mesh: THREE.Mesh; base: number; phase: number }> = [];
    for (const side of [-1, 1]) {
      const plant = new THREE.Group(); plant.position.set(side * 6.2, 0, -3.35); scene.add(plant);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(.52, .38, .72, 32), gold); pot.position.y = .36; pot.castShadow = true; plant.add(pot);
      const potBand = new THREE.Mesh(new THREE.TorusGeometry(.49, .035, 8, 32), darkGold); potBand.rotation.x = Math.PI / 2; potBand.position.y = .64; plant.add(potBand);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.11, .18, 3.25, 16), timber); trunk.position.y = 2.25; trunk.castShadow = true; plant.add(trunk);
      for (let leaf = 0; leaf < 11; leaf++) {
        const angle = leaf / 11 * Math.PI * 2;
        const length = 1.65 + (leaf % 3) * .18;
        const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.quadraticCurveTo(length * .42, .42, length, .02); shape.quadraticCurveTo(length * .45, -.2, 0, 0);
        const geometry = new THREE.ShapeGeometry(shape, 12);
        const frond = new THREE.Mesh(geometry, leafMat);
        frond.position.set(0, 3.65 + Math.sin(leaf * .7) * .18, 0);
        frond.rotation.set(-.2 + (leaf % 2) * .3, angle, Math.cos(angle) * .55);
        frond.scale.set(1, .82, 1); plant.add(frond);
        palmFronds.push({ mesh: frond, base: frond.rotation.z, phase: leaf * .72 + (side > 0 ? 1.4 : 0) });
      }
    }

    // A cut-crystal chandelier replaces the plain floating rings.
    const chandelier = new THREE.Group(); chandelier.position.set(0, 7.2, -1.8); scene.add(chandelier);
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.02 + i * .28, i === 0 ? .055 : .032, 12, 72), gold);
      ring.rotation.x = Math.PI / 2; ring.position.y = -i * .145; chandelier.add(ring);
    }
    // Fine radial arms and crystal drops make the fixture read as a grand chandelier.
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(.018, .026, .9, 8), gold);
      arm.position.set(Math.cos(angle) * .88, -.08, Math.sin(angle) * .88);
      arm.rotation.z = Math.cos(angle) * .8; arm.rotation.x = Math.sin(angle) * .8; chandelier.add(arm);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(.12, .075, .09, 16), darkGold);
      cup.position.set(Math.cos(angle) * 1.42, -.23, Math.sin(angle) * 1.42); chandelier.add(cup);
    }
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 12), new THREE.MeshStandardMaterial({ color: "#fff1bf", emissive: "#ffb43e", emissiveIntensity: 0.85 }));
      bulb.position.set(Math.cos(a) * 1.42, -.32, Math.sin(a) * 1.42); chandelier.add(bulb);
    }
    const crystalMat = new THREE.MeshPhysicalMaterial({ color: "#fff0cf", metalness: .15, roughness: .12, transmission: .35, transparent: true, opacity: .72, clearcoat: 1 });
    const chandelierCrystals: THREE.Mesh[] = [];
    for (let i = 0; i < 32; i++) {
      const a = i / 32 * Math.PI * 2;
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.105, 0), crystalMat);
      crystal.position.set(Math.cos(a) * 1.62, -.42 - (i % 3) * .09, Math.sin(a) * 1.62);
      crystal.scale.y = 1.8; chandelier.add(crystal); chandelierCrystals.push(crystal);
      const filament = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .28, 6), gold);
      filament.position.set(Math.cos(a) * 1.62, -.24, Math.sin(a) * 1.62); chandelier.add(filament);
    }

    // High-detail procedural playing cards with rounded-looking layered edges and printed faces.
    function cardTexture(rank: string, suit: string, color: string, back = false) {
      const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 768;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = back ? "#082a20" : "#f6ecd4"; ctx.fillRect(0, 0, 512, 768);
      if (back) {
        ctx.strokeStyle = "#d5ad61"; ctx.lineWidth = 15; ctx.strokeRect(28, 28, 456, 712);
        ctx.strokeStyle = "#f0d69a"; ctx.lineWidth = 3; ctx.strokeRect(49, 49, 414, 670);
        for (let y = 75; y < 700; y += 38) for (let x = 75; x < 460; x += 38) {
          ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.strokeStyle = "#c79a4d88"; ctx.lineWidth = 3; ctx.strokeRect(-10, -10, 20, 20); ctx.restore();
        }
        ctx.fillStyle = "#e5c57c"; ctx.font = "bold 100px Georgia"; ctx.textAlign = "center"; ctx.fillText("K", 256, 415);
      } else {
        ctx.strokeStyle = "#c49a55"; ctx.lineWidth = 7; ctx.strokeRect(18, 18, 476, 732);
        ctx.strokeStyle = "#d9c28f"; ctx.lineWidth = 2; ctx.strokeRect(32, 32, 448, 704);
        ctx.fillStyle = color; ctx.font = "bold 104px Georgia"; ctx.textAlign = "left"; ctx.fillText(rank, 40, 112);
        ctx.font = "90px Georgia"; ctx.fillText(suit, 38, 205);
        if (rank === "K" || rank === "Q") {
          ctx.save(); ctx.translate(256, 395);
          ctx.fillStyle = "#d5aa61"; ctx.strokeStyle = "#9c7138"; ctx.lineWidth = 8;
          ctx.beginPath(); ctx.moveTo(-112, 158); ctx.lineTo(-85, -42); ctx.lineTo(0, -112); ctx.lineTo(85, -42); ctx.lineTo(112, 158); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#f4e4c3"; ctx.beginPath(); ctx.ellipse(0, -25, 48, 61, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-56, -94); ctx.lineTo(-38, -160); ctx.lineTo(-8, -115); ctx.lineTo(20, -166); ctx.lineTo(47, -95); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = "#f5dfaa"; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-72, 20); ctx.lineTo(72, 20); ctx.stroke();
          ctx.fillStyle = "#f4e4c3"; ctx.font = "bold 38px Georgia"; ctx.textAlign = "center"; ctx.fillText(rank === "K" ? "KING" : "QUEEN", 0, 115);
          ctx.restore();
        } else {
          ctx.font = "270px Georgia"; ctx.textAlign = "center"; ctx.fillText(suit, 256, 505);
        }
        ctx.save(); ctx.translate(512, 768); ctx.rotate(Math.PI); ctx.fillStyle = color; ctx.font = "bold 104px Georgia"; ctx.textAlign = "left"; ctx.fillText(rank, 40, 112); ctx.font = "90px Georgia"; ctx.fillText(suit, 38, 205); ctx.restore();
      }
      const tex = new THREE.CanvasTexture(canvas); tex.encoding = THREE.sRGBEncoding; return tex;
    }
    const chipColors = ["#b32635", "#f0eee4", "#146b50", "#162c65"];
    function chipFaceTexture(color: string, value: string) {
      const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 256;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(128, 128, 120, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#f1d79c"; ctx.lineWidth = 8; ctx.stroke();
      ctx.strokeStyle = "#fff2d2aa"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(128, 128, 96, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#fff1cf"; ctx.font = "bold 45px Georgia"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(value, 128, 130);
      ctx.font = "20px Georgia"; ctx.fillText("KARDEN", 128, 178);
      const texture = new THREE.CanvasTexture(canvas); texture.encoding = THREE.sRGBEncoding; return texture;
    }
    const chipFaceTextures = chipColors.map((color, index) => chipFaceTexture(color, ["25","100","500","1K"][index]));
    const cards = new THREE.Group(); cards.position.set(0, 1.23, -.2); scene.add(cards);
    const cardSpecs = [{r:"A",s:"♠",c:"#102a25"},{r:"K",s:"♥",c:"#a51d2a"},{r:"Q",s:"♣",c:"#102a25"}];
    const cardMeshes: THREE.Group[] = [];
    cardSpecs.forEach((spec, i) => {
      const group = new THREE.Group();
      const edge = new THREE.Mesh(new THREE.BoxGeometry(1.18, .035, 1.7), darkGold);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.62), new THREE.MeshStandardMaterial({ map: cardTexture(spec.r, spec.s, spec.c), roughness: .7 }));
      face.position.z = .022;
      const back = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.62), new THREE.MeshStandardMaterial({ map: cardTexture("", "", "", true), roughness: .65 }));
      back.position.z = -.022; back.rotation.y = Math.PI;
      group.add(edge, face, back);
      group.position.set((i - 1) * 1.05, .32 + (i === 1 ? .18 : 0), 0);
      group.rotation.set(-.12, (i - 1) * -.16, (i - 1) * -.22);
      group.scale.setScalar(i === 1 ? 1.06 : .94);
      group.traverse((object) => { if (object instanceof THREE.Mesh) { object.castShadow = true; object.receiveShadow = true; } });
      cards.add(group); cardMeshes.push(group);
    });

    // Poker chips: individually stacked, striped, metallic and softly reflective.
    const chipGroups: THREE.Group[] = [];
    for (let stack = 0; stack < 7; stack++) {
      const group = new THREE.Group();
      const x = (stack - 3) * 1.22, z = stack % 2 ? -1.25 : 1.55;
      for (let level = 0; level < 4 + (stack % 3); level++) {
        const color = chipColors[stack % chipColors.length];
        const chip = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, .105, 40), mat(color, .42, .27));
        chip.position.y = level * .11; chip.castShadow = true; group.add(chip);
        const faceIndex = stack % chipFaceTextures.length;
        const chipFace = new THREE.Mesh(new THREE.CircleGeometry(.31, 40), new THREE.MeshStandardMaterial({ map: chipFaceTextures[faceIndex], roughness: .38, metalness: .12 }));
        chipFace.rotation.x = -Math.PI / 2; chipFace.position.y = level * .11 + .053; group.add(chipFace);
        const stripe = new THREE.Mesh(new THREE.TorusGeometry(.29, .025, 8, 40), ivory);
        stripe.rotation.x = Math.PI / 2; stripe.position.y = level * .11 + .055; group.add(stripe);
        for (let dash = 0; dash < 8; dash++) {
          const angle = dash / 8 * Math.PI * 2;
          const mark = new THREE.Mesh(new THREE.BoxGeometry(.12, .025, .035), ivory);
          mark.position.set(Math.cos(angle) * .345, level * .11 + .054, Math.sin(angle) * .345);
          mark.rotation.y = -angle; group.add(mark);
        }
      }
      group.position.set(x, 1.18, z); scene.add(group); chipGroups.push(group);
    }

    // A cut-glass tumbler, amber drink and ice cubes make the table feel inhabited.
    const glass = new THREE.Group(); glass.position.set(-3.45, 1.17, .45); scene.add(glass);
    const glassMat = new THREE.MeshPhysicalMaterial({ color: "#e9f0e9", metalness: 0, roughness: .08, transmission: .72, transparent: true, opacity: .3, thickness: .25, clearcoat: 1 });
    const tumbler = new THREE.Mesh(new THREE.CylinderGeometry(.38, .32, .68, 40, 1, true), glassMat); tumbler.position.y = .34; glass.add(tumbler);
    const drink = new THREE.Mesh(new THREE.CylinderGeometry(.315, .29, .19, 36), new THREE.MeshPhysicalMaterial({ color: "#a95b16", roughness: .16, metalness: .12, transparent: true, opacity: .85 }));
    drink.position.y = .18; glass.add(drink);
    for (const [x, y, z] of [[-.09,.37,.02],[.1,.4,-.06]] as const) {
      const ice = new THREE.Mesh(new THREE.BoxGeometry(.16,.14,.16), new THREE.MeshPhysicalMaterial({color:"#fff",roughness:.08,transmission:.8,transparent:true,opacity:.5}));
      ice.position.set(x,y,z); ice.rotation.set(.25,.45,.2); glass.add(ice);
    }
    const coaster = new THREE.Mesh(new THREE.CylinderGeometry(.46,.46,.035,40), leather); coaster.position.y = .02; glass.add(coaster);
    const coasterRing = new THREE.Mesh(new THREE.TorusGeometry(.39,.018,8,40), gold); coasterRing.rotation.x = Math.PI/2; coasterRing.position.y = .045; glass.add(coasterRing);

    // A neatly stacked premium card deck with a gold KARDEN back.
    const deck = new THREE.Group(); deck.position.set(3.42, 1.2, .25); deck.rotation.y = -.12; scene.add(deck);
    const deckBody = new THREE.Mesh(new THREE.BoxGeometry(1.62,.22,1.04), ivory); deckBody.castShadow = true; deck.add(deckBody);
    for (let layer = 0; layer < 4; layer++) {
      const edgeLine = new THREE.Mesh(new THREE.BoxGeometry(1.64,.012,1.06), gold); edgeLine.position.y = -.09 + layer * .045; deck.add(edgeLine);
    }
    const deckTop = new THREE.Mesh(new THREE.PlaneGeometry(1.38,.84), new THREE.MeshStandardMaterial({map:cardTexture("","","",true),roughness:.38,metalness:.12}));
    deckTop.rotation.x = -Math.PI/2; deckTop.position.y = .116; deck.add(deckTop);

    // Floating gold dust / bokeh points.
    const particleCount = 180;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i*3] = (Math.random() - .5) * 15;
      positions[i*3+1] = Math.random() * 8 + .8;
      positions[i*3+2] = (Math.random() - .5) * 12 - 2;
    }
    const dustGeometry = new THREE.BufferGeometry(); dustGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ color: "#e7bf71", size: .035, transparent: true, opacity: .72, sizeAttenuation: true }));
    scene.add(dust);

    let raf = 0; let alive = true; let width = 0; let height = 0; let renderedFrames = 0;
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      if (alive) {
        console.error("KARDEN 3D WebGL context was lost.");
        errorCallback.current?.();
      }
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost, false);
    const resize = () => {
      if (!root || !alive) return;
      width = Math.max(1, root.clientWidth); height = Math.max(1, root.clientHeight);
      camera.aspect = width / height;
      camera.fov = width < 500 ? 39 : 38;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    const observer = new ResizeObserver(resize); observer.observe(root); resize();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const clock = new THREE.Clock();
    const animate = () => {
      if (!alive) return;
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      if (!reduced) {
        // Cards visibly hover and fan gently; the deck and chips have independent idle motion.
        cards.rotation.y = Math.sin(t * .62) * .2;
        cardMeshes.forEach((card, i) => {
          card.position.y = .32 + (i === 1 ? .18 : 0) + Math.sin(t * 1.65 + i) * .095;
          card.rotation.z = (i - 1) * -.22 + Math.sin(t * .72 + i) * .055;
          card.rotation.x = -.12 + Math.sin(t * .58 + i * .8) * .035;
        });
        chipGroups.forEach((g, i) => {
          g.rotation.y = Math.sin(t * .75 + i) * .09;
          g.position.y = 1.18 + Math.sin(t * .9 + i * .9) * .035;
        });
        // Palms sway in a slow room-wide breeze.
        palmFronds.forEach(({ mesh, base, phase }) => {
          mesh.rotation.z = base + Math.sin(t * .72 + phase) * .075;
          mesh.rotation.x = -.2 + Math.sin(t * .55 + phase) * .035;
        });
        chandelier.rotation.z = Math.sin(t * .48) * .035;
        chandelier.rotation.y = Math.sin(t * .32) * .1;
        chandelierCrystals.forEach((crystal, i) => {
          crystal.rotation.y = t * .42 + i * .2;
          const shimmer = 1 + Math.sin(t * 2.1 + i * .7) * .1;
          crystal.scale.set(.105 * shimmer, .189 * shimmer, .105 * shimmer);
        });
        dust.rotation.y = t * .035;
        dust.position.y = Math.sin(t * .35) * .12;
        warm.intensity = 4.0 + Math.sin(t * 1.4) * .55;
        rim.intensity = 3.0 + Math.sin(t * 1.1 + 2) * .45;
        camera.position.x = Math.sin(t * .28) * .38;
        camera.position.y = 8.1 + Math.sin(t * .22) * .1;
        camera.lookAt(0, 2.35, -1.05);
      } else {
        // Honour Reduce Motion with restrained ambient movement instead of a frozen scene.
        cards.rotation.y = Math.sin(t * .18) * .045;
        cardMeshes.forEach((card, i) => { card.position.y = .32 + (i === 1 ? .18 : 0) + Math.sin(t * .32 + i) * .018; });
        palmFronds.forEach(({ mesh, base, phase }) => { mesh.rotation.z = base + Math.sin(t * .22 + phase) * .018; });
        chandelier.rotation.y = Math.sin(t * .12) * .025;
        chandelierCrystals.forEach((crystal, i) => { crystal.rotation.y = Math.sin(t * .18 + i) * .025; });
        dust.rotation.y = t * .006;
        warm.intensity = 4.0 + Math.sin(t * .35) * .08;
      }
      renderer.render(scene, camera);
      root.dataset.sceneFrames = String(++renderedFrames);
    };
    renderer.render(scene, camera);
    readyCallback.current?.();
    animate();

    return () => {
      alive = false; cancelAnimationFrame(raf); observer.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost, false);
      scene.traverse((object) => { if (object instanceof THREE.Mesh) { object.geometry.dispose(); const materials = Array.isArray(object.material) ? object.material : [object.material]; materials.forEach((material) => { const texturedMaterial = material as THREE.Material & { map?: THREE.Texture }; texturedMaterial.map?.dispose(); material.dispose(); }); } });
      renderer.dispose(); renderer.domElement.remove();
    };
    } catch (error) {
      console.error("KARDEN 3D scene setup failed:", error);
      renderer.dispose();
      renderer.domElement.remove();
      errorCallback.current?.();
    }
  }, []);

  return (
    <section id="lobby" className="karden-cinematic-hero karden-feature" aria-labelledby="cinematic-hero-title">
      <div className="karden-casino-scene" ref={host} aria-hidden="true">

      </div>
      <div className="karden-cinematic-vignette" />
      <div className="karden-cinematic-content">
        <p className="karden-cinematic-overline">THE PRIVATE CARD CLUB</p>
        <h1 id="cinematic-hero-title">KARDEN</h1>
        <p className="karden-cinematic-tagline">PLAY YOUR GAME. OWN THE TABLE.</p>
        <button type="button" onClick={onPlay} className="karden-cinematic-cta">PLAY NOW <ArrowRight size={18} aria-hidden="true" /></button>
      </div>
    </section>
  );
}
