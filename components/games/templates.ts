/** Starter games for the editor. Each is a whole HTML file; `ufe.score(n)` saves a score. */
export const TEMPLATES: { id: string; name: string; title: string; description: string; hue: number; code: string }[] = [
  {
    id: "target",
    name: "Бай онох (жишээ)",
    title: "Бай онох",
    description: "20 секундэд аль болох олон бай дар.",
    hue: 340,
    code: `<!DOCTYPE html>
<html lang="mn">
<head>
<style>
  body { margin: 0; height: 100vh; font-family: system-ui, sans-serif; background: #0f172a; color: #fff; overflow: hidden; user-select: none; }
  #hud { position: fixed; top: 12px; left: 16px; right: 16px; display: flex; justify-content: space-between; font-weight: 600; }
  .target { position: absolute; width: 56px; height: 56px; border-radius: 50%; cursor: pointer;
    background: radial-gradient(circle, #fff 0 18%, #ef4444 19% 38%, #fff 39% 58%, #ef4444 59%); }
  #start { position: fixed; inset: 0; display: grid; place-content: center; text-align: center; gap: 12px; }
  button { font: inherit; font-size: 18px; padding: 12px 28px; border: 0; border-radius: 12px; background: #3b82f6; color: #fff; cursor: pointer; }
</style>
</head>
<body>
  <div id="hud"><span id="score">Оноо: 0</span><span id="time">20</span></div>
  <div id="start"><h1>Бай онох</h1><p>Улаан бай гарч ирэхээр нь дар!</p><button id="go">Эхлэх</button></div>

<script>
  let score = 0, timeLeft = 20, timer;

  function spawn() {
    const t = document.createElement("div");
    t.className = "target";
    t.style.left = Math.random() * (innerWidth - 60) + "px";
    t.style.top = 40 + Math.random() * (innerHeight - 100) + "px";
    t.onclick = () => { score += 10; t.remove(); update(); spawn(); };
    document.body.appendChild(t);
  }

  function update() {
    document.getElementById("score").textContent = "Оноо: " + score;
    document.getElementById("time").textContent = timeLeft;
  }

  document.getElementById("go").onclick = () => {
    score = 0; timeLeft = 20; update();
    document.getElementById("start").style.display = "none";
    spawn();
    timer = setInterval(() => {
      timeLeft--; update();
      if (timeLeft <= 0) {
        clearInterval(timer);
        document.querySelectorAll(".target").forEach((t) => t.remove());
        ufe.score(score); // ← оноогоо UFE Hub-д хадгална
        const s = document.getElementById("start");
        s.innerHTML = "<h1>Оноо: " + score + "</h1><button id='go'>Дахин</button>";
        s.style.display = "grid";
        document.getElementById("go").onclick = () => location.reload();
      }
    }, 1000);
  };
</script>
</body>
</html>
`,
  },
  {
    id: "blank",
    name: "Хоосон",
    title: "",
    description: "",
    hue: 222,
    code: `<!DOCTYPE html>
<html lang="mn">
<head>
<style>
  body { font-family: system-ui, sans-serif; display: grid; place-content: center; height: 100vh; margin: 0; }
</style>
</head>
<body>
  <h1>Миний тоглоом</h1>
  <button onclick="ufe.score(100)">100 оноо авах</button>

<script>
  // Энд тоглоомоо бич. Тоглоом дуусахад ufe.score(оноо) гэж дуудна.
</script>
</body>
</html>
`,
  },
];
