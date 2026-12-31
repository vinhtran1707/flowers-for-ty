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
  "M88 96C92 70 122 58 132 84C144 118 148 164 158 200C174 150 200 86 236 58C252 46 268 54 260 68",
  "M226 168C238 150 246 140 252 138C248 156 238 184 246 194C254 202 268 184 278 160C282 150 286 142 288 138C286 158 280 180 276 198C284 170 302 140 318 140C332 142 320 176 320 190C322 204 338 194 350 170C368 130 392 70 388 48C382 34 366 70 360 110C356 140 352 174 348 198C358 166 378 138 394 142C408 148 392 178 396 192C402 206 424 190 446 166",
  "M259 104C266 100 270 107 263 111C258 113 255 107 260 105C264 103 266 106 263 108",
  "M516 92C512 68 548 62 590 68C640 76 690 72 736 50",
  "M632 72C626 112 616 158 600 190C590 208 564 206 568 188",
  "M650 172C660 156 667 142 671 132C676 146 690 146 698 140C692 160 684 186 692 194C700 201 714 184 724 168C734 148 756 134 772 144C750 134 724 160 726 182C730 204 758 192 774 146C770 164 764 188 772 195C780 201 794 182 804 160C808 150 812 142 814 138C812 158 806 180 802 198C810 170 828 140 844 140C858 142 846 176 846 190C848 206 874 190 896 166C916 146 948 134 976 144",
  "M930 232C740 214 400 224 90 256C300 240 520 238 690 252",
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
      w += ((3.4 + 6 * down) * taper - w) * 0.12;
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
  const k = W / 1000;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.setTransform(k, 0, 0, k, 0, -8 * k);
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
  pass(15, "rgba(255,176,72,.035)");
  pass(7, "rgba(255,190,96,.09)");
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
  const began = performance.now(), time = 5200;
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
