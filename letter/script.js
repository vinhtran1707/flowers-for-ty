const $ = (id) => document.getElementById(id);
const music = $("music"), cover = $("cover"), envelope = $("envelope"),
      letter = $("letter"), toggle = $("toggle");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));


// The letter is stored encrypted. The key is the part of the link after "#",
// which browsers never send to the server.
async function loadLetter() {
  if (window.CONFIG) return window.CONFIG;
  const b64 = location.hash.slice(1).replace(/-/g, "+").replace(/_/g, "/");
  const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const res = await fetch("letter.enc");
  const data = new Uint8Array(await res.arrayBuffer());
  const text = await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12) }, key, data.slice(12));
  return JSON.parse(new TextDecoder().decode(text));
}
addEventListener("hashchange", () => location.reload());

loadLetter().then(start, () => { $("lost").hidden = false; });

function start(CONFIG) {
cover.hidden = false;
$("scene").src = CONFIG.ending;
$("signature").setAttribute("aria-label", CONFIG.sender);
$("to").textContent = CONFIG.to;
$("hint").textContent = CONFIG.hint;
$("stamp").src = CONFIG.stamp;
music.src = CONFIG.music;

// ----- build the letter -----
function add(parent, tag, text, cls) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  parent.append(el);
  return el;
}
function addPhoto(parent, p) {
  const fig = add(parent, "figure");
  const img = add(fig, "img");
  img.alt = p.caption || `${CONFIG.sender} & ${CONFIG.to}`;
  img.onload = fitPhotos;
  img.src = p.src;
  if (p.caption) add(fig, "figcaption", p.caption);
}
add(letter, "p", CONFIG.greeting);
const photos = [...CONFIG.photos];
CONFIG.letter.forEach((text, i) => {
  const p = add(letter, "p");
  text.split("**").forEach((part, n) => (n % 2 ? add(p, "strong", part) : p.append(part)));
  if (photos.length && i < CONFIG.letter.length - 1) addPhoto(letter, photos.shift());
});
if (photos.length) {
  const rest = add(letter, "div", "", "rest");
  photos.forEach((p) => addPhoto(rest, p));
}

// Photo heights snap to the ruled lines so the writing stays on them
function fitPhotos() {
  const line = parseFloat(getComputedStyle(letter).lineHeight);
  if (!line) return;
  letter.querySelectorAll("figure img").forEach((img) => {
    if (!img.naturalWidth || !img.clientWidth) return;
    const ratio = img.closest(".rest") ? 1.1 : img.naturalHeight / img.naturalWidth;
    img.style.height = Math.round((img.offsetWidth * ratio) / line) * line + "px";
  });
}
addEventListener("resize", fitPhotos);

// ----- music -----
// Phones block sound until a tap, so opening the envelope starts the song.
let wanted = false;
const play = () => music.play().catch(() => setMusic(false));
function setMusic(on) {
  wanted = on;
  toggle.setAttribute("aria-pressed", on);
  on ? play() : music.pause();
}
toggle.addEventListener("click", () => setMusic(!wanted));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) music.pause();
  else if (wanted) play();
});

// ----- open the envelope -----
envelope.addEventListener("click", async () => {
  if (cover.classList.contains("turn")) return;
  setMusic(true);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  cover.classList.add("turn");
  if (!calm) {
    await wait(750);
    cover.classList.add("unflap");
    await wait(450);
    cover.classList.add("rise");
    await wait(900);
    cover.classList.add("gone");
    await wait(350);
  }
  cover.hidden = true;
  letter.hidden = toggle.hidden = $("ending").hidden = false;
  scrollTo(0, 0);
  fitPhotos();
  watchEnding();
  letter.focus({ preventScroll: true });
});

// ----- signature, written in light when she reaches the end -----
const STROKES = [
  "M128 62C122 110 112 160 100 196C94 214 70 210 78 196C88 180 130 206 168 200C232 188 256 130 226 86C204 54 140 40 92 62C70 72 62 92 78 98",
  "M250 168C262 150 270 140 276 138C272 156 262 184 270 194C278 202 292 184 302 160C306 150 310 142 312 138C310 158 304 180 300 198C308 170 326 140 342 140C356 142 344 176 344 190C346 204 362 194 374 170C392 130 416 70 412 48C406 34 390 70 384 110C380 140 376 174 372 198C382 166 402 138 418 142C432 148 416 178 420 192C426 206 452 190 480 164C500 146 540 130 566 138",
  "M283 100C290 96 294 103 287 107C282 109 279 103 284 101C288 99 290 102 287 104",
  "M548 226C430 214 230 222 84 250C200 238 330 236 420 246",
];
const PAUSE = 45; // pen-up gap, in path units
function samplePen() {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const pts = [];
  let t = 0, w = 3;
  STROKES.forEach((d) => {
    path.setAttribute("d", d);
    const len = path.getTotalLength();
    let prev = null;
    for (let l = 0; l <= len; l += 1) {
      const { x, y } = path.getPointAtLength(l);
      const down = prev ? Math.max(0, y - prev.y) : 0;
      const taper = Math.min(1, l / 14 + 0.3, (len - l) / 40 + 0.25);
      w += ((2.4 + 5 * down) * taper - w) * 0.12;
      pts.push({ x, y, w, t: t + l, start: !prev });
      prev = { x, y };
    }
    t += len + PAUSE;
  });
  return { pts, total: t - PAUSE };
}
const pen = samplePen();
const canvas = $("signature"), ctx = canvas.getContext("2d");
let frame = 0, signed = false;
function drawSignature(upto) {
  const dpr = Math.min(devicePixelRatio || 1, 2.5);
  const W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const k = W / 620;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.lineCap = "round";
  let tip = null;
  const pass = (grow, color) => {
    ctx.strokeStyle = color;
    for (let i = 1; i < pen.pts.length; i++) {
      const a = pen.pts[i - 1], b = pen.pts[i];
      if (b.t > upto) break;
      tip = b;
      if (b.start) continue;
      ctx.lineWidth = b.w + grow;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  };
  pass(11, "rgba(255,176,72,.035)");
  pass(5, "rgba(255,190,96,.09)");
  pass(0, "#ffe9bd");
  if (tip && upto < pen.total) {
    const g = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, 24);
    g.addColorStop(0, "rgba(255,255,255,.95)");
    g.addColorStop(0.25, "rgba(255,214,140,.6)");
    g.addColorStop(1, "rgba(255,170,70,0)");
    ctx.fillStyle = g;
    ctx.fillRect(tip.x - 24, tip.y - 24, 48, 48);
  }
}
function sign() {
  cancelAnimationFrame(frame);
  signed = false;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { signed = true; return drawSignature(pen.total); }
  const began = performance.now(), time = 4200;
  const step = (now) => {
    const x = Math.max(0, Math.min(1, (now - began) / time));
    drawSignature(pen.total * (x - Math.sin(2 * Math.PI * x) * 0.06));
    if (x < 1) frame = requestAnimationFrame(step);
    else { signed = true; drawSignature(pen.total); }
  };
  frame = requestAnimationFrame(step);
}
function watchEnding() {
  const io = new IntersectionObserver((e) => {
    if (e[0].isIntersecting) { io.disconnect(); setTimeout(sign, 500); }
  }, { threshold: 0.7 });
  io.observe($("ending"));
}
addEventListener("resize", () => signed && drawSignature(pen.total));
}
