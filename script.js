const flower = document.getElementById("flower");
const message = document.getElementById("message");
const bgMusic = document.getElementById("bg-music");
const polaroid = document.getElementById("polaroid");
const photo = document.getElementById("photo");
const caption = document.getElementById("caption");
const counter = document.getElementById("counter");
const musicToggle = document.getElementById("music-toggle");

document.title = `For ${CONFIG.name} 🌸`;
bgMusic.src = CONFIG.music;
message.textContent = CONFIG.intro;
message.classList.add("show");

// Preload photos so they appear instantly
CONFIG.photos.forEach((p) => (new Image().src = p.src));

let blooming = false;
let index = 0;
let photoIndex = 0;

function showPhoto() {
  if (!CONFIG.photos.length) return;
  const p = CONFIG.photos[photoIndex % CONFIG.photos.length];
  photo.src = p.src;
  caption.textContent = p.caption || "";
  counter.textContent =
    CONFIG.photos.length > 1
      ? `👆 ${(photoIndex % CONFIG.photos.length) + 1} / ${CONFIG.photos.length}`
      : "";
  polaroid.style.setProperty("--tilt", `${Math.random() * 10 - 5}deg`);
  polaroid.classList.add("show");
  photoIndex++;
}

function nextPhoto() {
  photo.style.opacity = 0;
  setTimeout(() => {
    showPhoto();
    photo.style.opacity = 1;
  }, 250);
}

// Photos change on their own while the flower is open
let slideshow = null;
function startSlideshow() {
  stopSlideshow();
  if (CONFIG.photos.length > 1) slideshow = setInterval(nextPhoto, 3500);
}
function stopSlideshow() {
  clearInterval(slideshow);
}

// Tap the photo to skip ahead
polaroid.addEventListener("click", () => {
  nextPhoto();
  startSlideshow();
});

flower.addEventListener("click", () => {
  // Browsers block autoplay, so music starts on the first click
  if (bgMusic.paused && musicToggle.dataset.muted !== "true") {
    bgMusic.play().catch(() => {});
  }

  blooming = !blooming;
  flower.classList.toggle("bloom", blooming);

  if (blooming) {
    const text = CONFIG.messages[index % CONFIG.messages.length];
    message.textContent = text;
    message.classList.toggle("long", text.length > 60);
    message.classList.add("show");

    showPhoto();
    startSlideshow();
    index++;
    if (typeof confetti === "function") confetti({ particleCount: 100, spread: 100, origin: { y: 0.6 } });
  } else {
    message.classList.remove("show");
    polaroid.classList.remove("show");
    stopSlideshow();
  }
});

musicToggle.addEventListener("click", () => {
  if (bgMusic.paused) {
    bgMusic.play().catch(() => {});
    musicToggle.textContent = "🎵";
    musicToggle.dataset.muted = "false";
  } else {
    bgMusic.pause();
    musicToggle.textContent = "🔇";
    musicToggle.dataset.muted = "true";
  }
});
