const video = document.querySelector("video");
const start = document.querySelector("#start");
const list = document.querySelector(".chapter-list ol");
const buttons = [...list.querySelectorAll("button")];
const errorMessage = document.querySelector(".failure");

const caption = document.querySelector("#caption");
const summary = caption.textContent;
const track = video.textTracks[0];
if (track) {
  track.mode = "hidden";
  track.addEventListener("cuechange", () => {
    const cue = track.activeCues?.[0];
    caption.textContent = cue?.text || summary;
    caption.classList.toggle("playing", Boolean(cue));
  });
}

let current = -1;
function syncChapter() {
  const index = buttons.findLastIndex(button => Number(button.dataset.start) <= video.currentTime + .001);
  if (index < 0 || index === current) return;
  if (current >= 0) buttons[current].removeAttribute("aria-current");
  current = index;
  const active = buttons[current];
  active.setAttribute("aria-current", "time");
  const row = active.getBoundingClientRect();
  const bounds = list.getBoundingClientRect();
  if (row.top < bounds.top || row.bottom > bounds.bottom) {
    list.scrollTop += row.top - bounds.top - 8;
  }
}

async function playAt(seconds) {
  errorMessage.hidden = true;
  try {
    // A direct chapter selection may precede the initial metadata request.
    video.currentTime = seconds;
    await video.play();
  } catch (error) {
    if (error.name !== "AbortError") errorMessage.hidden = false;
  }
}

for (const button of buttons) {
  button.addEventListener("click", () => {
    if (video.getBoundingClientRect().top < 0) {
      video.scrollIntoView({ block: "center", behavior: "instant" });
    }
    playAt(Number(button.dataset.start));
  });
}
start.hidden = false;
start.addEventListener("click", () => playAt(0));
video.addEventListener("play", () => {
  const moveFocus = document.activeElement === start;
  start.hidden = true;
  if (moveFocus) video.focus({ preventScroll: true });
});
video.addEventListener("error", () => { errorMessage.hidden = false; });
video.addEventListener("timeupdate", syncChapter);
video.addEventListener("seeked", syncChapter);
syncChapter();
