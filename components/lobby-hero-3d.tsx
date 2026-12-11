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

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 90);
    camera.position.set(0, 6.4, 15.8);
    camera.lookAt(0, 2.0, -0.2);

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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.76;
    renderer.setSize(root.clientWidth, root.clientHeight);
    renderer.domElement.className = "karden-casino-canvas";
    renderer.domElement.setAttribute("aria-hidden", "true");
    root.appendChild(renderer.domElement);

    const mat = (color: string, metalness = 0, roughness = .5) => new THREE.MeshStandardMaterial({ color: Number.parseInt(color.replace("#", ""), 16), metalness, roughness });
    const gold = mat("#d8ad59", .82, .24);
    const darkGold = mat("#725025", .78, .3);
    const emerald = mat("#073b2a", .18, .42);
    const felt = mat("#075039", .04, .92);
    const black = mat("#07110d", .4, .34);
    const ivory = mat("#f3e7c9", .04, .38);

    scene.add(new THREE.HemisphereLight("#b9d8c6", "#07100b", 0.38));
    const key = new THREE.DirectionalLight("#ffe0a0", 0.95);
    key.position.set(-5, 11, 7); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); scene.add(key);
    const rim = new THREE.PointLight("#00b982", 3.2, 18, 2);
    rim.position.set(5, 4, -5); scene.add(rim);
    const warm = new THREE.PointLight("#d9953e", 4.2, 20, 2);
    warm.position.set(-5, 5, 2); scene.add(warm);
    const overhead = new THREE.PointLight("#f4d69a", 2.4, 16, 2);
    overhead.position.set(0, 8, 0); scene.add(overhead);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), black);
    floor.rotation.x = -Math.PI / 2; floor.position.y = -.18; floor.receiveShadow = true; scene.add(floor);

    // Sculpted oval casino table: dark timber plinth, brass rails and emerald felt.
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.35, .8, 96), black);
    base.scale.z = .72; base.position.y = .35; base.castShadow = true; base.receiveShadow = true; scene.add(base);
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

    // Back wall and glowing architectural arches establish a private-club room.
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(28, 15), mat("#091a13", .18, .55));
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
    // Suspended brass chandelier rings and warm bulbs.
    const chandelier = new THREE.Group(); chandelier.position.set(0, 7.2, -1.8); scene.add(chandelier);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15 + i * .34, .035, 10, 64), gold);
      ring.rotation.x = Math.PI / 2; ring.position.y = -i * .16; chandelier.add(ring);
    }
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 12), new THREE.MeshStandardMaterial({ color: "#fff1bf", emissive: "#ffb43e", emissiveIntensity: 0.85 }));
      bulb.position.set(Math.cos(a) * 1.42, -.32, Math.sin(a) * 1.42); chandelier.add(bulb);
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
        ctx.fillStyle = color; ctx.font = "bold 104px Georgia"; ctx.textAlign = "left"; ctx.fillText(rank, 40, 112);
        ctx.font = "90px Georgia"; ctx.fillText(suit, 38, 205);
        ctx.font = "270px Georgia"; ctx.textAlign = "center"; ctx.fillText(suit, 256, 505);
        ctx.save(); ctx.translate(512, 768); ctx.rotate(Math.PI); ctx.fillStyle = color; ctx.font = "bold 104px Georgia"; ctx.textAlign = "left"; ctx.fillText(rank, 40, 112); ctx.font = "90px Georgia"; ctx.fillText(suit, 38, 205); ctx.restore();
      }
      const tex = new THREE.CanvasTexture(canvas); tex.encoding = THREE.sRGBEncoding; return tex;
    }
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
    const chipColors = ["#b32635", "#f0eee4", "#146b50", "#162c65"];
    for (let stack = 0; stack < 7; stack++) {
      const group = new THREE.Group();
      const x = (stack - 3) * 1.22, z = stack % 2 ? -1.25 : 1.55;
      for (let level = 0; level < 4 + (stack % 3); level++) {
        const color = chipColors[stack % chipColors.length];
        const chip = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, .105, 40), mat(color, .42, .27));
        chip.position.y = level * .11; chip.castShadow = true; group.add(chip);
        const stripe = new THREE.Mesh(new THREE.TorusGeometry(.29, .025, 8, 40), ivory);
        stripe.rotation.x = Math.PI / 2; stripe.position.y = level * .11 + .055; group.add(stripe);
      }
      group.position.set(x, 1.18, z); scene.add(group); chipGroups.push(group);
    }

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

    let raf = 0; let alive = true; let width = 0; let height = 0;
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
      camera.aspect = width / height; camera.fov = width < 500 ? 43 : 38; camera.updateProjectionMatrix();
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
        cards.rotation.y = Math.sin(t * .32) * .12;
        cardMeshes.forEach((card, i) => { card.position.y = .32 + (i === 1 ? .18 : 0) + Math.sin(t * 1.15 + i) * .045; card.rotation.z = (i - 1) * -.22 + Math.sin(t * .45 + i) * .025; });
        chipGroups.forEach((g, i) => { g.rotation.y = Math.sin(t * .42 + i) * .055; });
        chandelier.rotation.y = Math.sin(t * .2) * .06;
        dust.rotation.y = t * .012;
        warm.intensity = 4.0 + Math.sin(t * 1.4) * 0.35;
        rim.intensity = 3.0 + Math.sin(t * 1.1 + 2) * 0.3;
        camera.position.x = Math.sin(t * .18) * .25;
        camera.lookAt(0, 2.0, -0.2);
      }
      renderer.render(scene, camera);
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
    <section id="lobby" className="karden-cinematic-hero" aria-labelledby="cinematic-hero-title">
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
