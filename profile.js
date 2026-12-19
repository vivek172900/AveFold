const root = document.documentElement;
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
let preference;
try { preference = localStorage.getItem('profile-theme'); } catch {}

// Apply the saved theme before the first paint.
function applyTheme() {
  const dark = preference ? preference === 'dark' : systemTheme.matches;
  root.classList.toggle('dark', dark);
  const toggle = document.querySelector('header button');
  if (toggle) {
    toggle.setAttribute('aria-pressed', String(dark));
    toggle.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
  }
}
applyTheme();
systemTheme.addEventListener('change', applyTheme);

document.addEventListener('DOMContentLoaded', () => {
  applyTheme();
  document.querySelector('header button').addEventListener('click', () => {
    preference = root.classList.contains('dark') ? 'light' : 'dark';
    applyTheme();
    try { localStorage.setItem('profile-theme', preference); } catch {}
  });

  const portrait = document.querySelector('.portrait');
  const showPortrait = () => { portrait.hidden = !portrait.naturalWidth; };
  portrait.addEventListener('load', showPortrait);
  showPortrait();

  const card = document.querySelector('main');
  const motion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let frame;
  document.addEventListener('pointermove', event => {
    if (!motion.matches || event.pointerType === 'touch') return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const bounds = card.getBoundingClientRect();
      document.body.style.setProperty('--x', event.pageX + 'px');
      document.body.style.setProperty('--y', event.pageY + 'px');
      card.style.setProperty('--mx', event.clientX - bounds.left + 'px');
      card.style.setProperty('--my', event.clientY - bounds.top + 'px');
    });
  });
});

document.addEventListener('DOMContentLoaded', () => {
  const skills = {
    HTML: ['index.html', 'HTML structures the profile, headings and buttons.'],
    CSS: ['styles.css', 'CSS controls the layout, colors and animations.'],
    JavaScript: ['profile.js', 'JavaScript handles the theme switch and source viewer.']
  };
  const hint = document.querySelector('#hint');
  const defaultHint = hint.textContent;
  const dialog = document.querySelector('dialog');
  const code = dialog.querySelector('pre');
  for (const button of document.querySelectorAll('li button')) {
    const name = button.lastChild.textContent.trim();
    const [file, purpose] = skills[name];
    button.setAttribute('aria-label', name + ' — ' + purpose);
    const explain = () => { hint.textContent = purpose; };
    const reset = () => { hint.textContent = defaultHint; };
    button.addEventListener('pointerenter', explain);
    button.addEventListener('pointerleave', reset);
    button.addEventListener('focus', explain);
    button.addEventListener('blur', reset);

    button.addEventListener('click', () => showJSON(file, purpose, {
      file, language: name, lines: profileSources[file]
    }));
  }

  function showJSON(title, description, value) {
    dialog.querySelector('#filename').textContent = title + ' · JSON';
    dialog.querySelector('#purpose').textContent = description;
    code.textContent = JSON.stringify(value, null, 2);
    dialog.showModal();
    code.scrollTop = 0;
  }

});

document.addEventListener('DOMContentLoaded', () => {
  const get = id => document.getElementById(id);
  const details = {
    browser: 'The browser starts a profile request and displays the result.',
    frontend: 'The frontend requests profile data from the API and renders the card.',
    gateway: 'The API gateway checks the request and routes it to the profile service.',
    balancer: 'The load balancer alternates between backend servers A and B.',
    serverA: 'Backend server A handles odd-numbered requests and checks Redis first.',
    serverB: 'Backend server B handles even-numbered requests and shares the same cache.',
    redis: 'Redis keeps a fast, shared copy of the profile after the first database read.',
    database: 'The database stores the original profile. The backend reads it on a cache miss.'
  };
  const message = get('explanation');
  const initial = message.textContent;
  const send = get('send');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let requests = 0, hits = 0, reads = 0, cached = false;
  let timer, animation;

  function highlight(id) {
    document.querySelectorAll('.map .active').forEach(node => node.classList.remove('active'));
    get(id)?.classList.add('active');
  }

  for (const [id, text] of Object.entries(details)) {
    get(id).onclick = () => {
      if (!send.disabled) highlight(id);
      message.textContent = text;
    };
  }

  function updateCounts() {
    get('total').textContent = requests;
    get('hits').textContent = hits;
    get('reads').textContent = reads;
  }

  get('reset').onclick = () => {
    clearTimeout(timer);
    animation?.cancel();
    requests = hits = reads = 0;
    cached = false;
    updateCounts();
    highlight(null);
    message.textContent = initial;
    send.disabled = false;
    send.textContent = 'Send request →';
  };

  send.onclick = () => {
    send.disabled = true;
    send.textContent = 'Sending…';
    const server = ++requests % 2 ? 'A' : 'B';
    const backend = 'server' + server;
    const hit = cached;
    updateCounts();
    // Each hop names the destination, connecting path and direction.
    const steps = [
      ['browser', null, false, 'Browser requests the profile.'],
      ['frontend', 'client', false, 'Frontend sends GET /profile.'],
      ['gateway', 'api', false, 'API gateway validates the request.'],
      ['balancer', 'route', false, 'Load balancer selects server ' + server + '.'],
      [backend, 'balance' + server, false, 'Server ' + server + ' checks Redis.'],
      ['redis', 'cache' + server, false, hit ? 'Cache hit. Redis returns the profile.' : 'Cache miss. Redis has no saved profile.'],
      [backend, 'cache' + server, true, hit ? 'Database skipped.' : 'Server requests the original profile.']
    ];
    if (!hit) steps.push(
      ['database', 'db' + server, false, 'Reading the profile from the database.'],
      [backend, 'db' + server, true, 'Server receives the profile.'],
      ['redis', 'cache' + server, false, 'Saving a copy in Redis.'],
      [backend, 'cache' + server, true, 'Cache updated.']
    );
    steps.push(
      ['balancer', 'balance' + server, true, 'Returning the response through the load balancer.'],
      ['gateway', 'route', true, 'API gateway returns 200 OK.'],
      ['frontend', 'api', true, 'Frontend renders the profile.'],
      ['browser', 'client', true, '200 OK · Server ' + server + (hit ? ' · Cache hit. No database read.' : ' · Cache miss. Redis is ready for the next request.')]
    );

    function advance() {
      const [node, edge, reverse, text] = steps.shift();
      highlight(node);
      if (node === 'database') reads++;
      if (node === 'redis' && hit) hits++;
      if (node === 'redis' && reads) cached = true;
      updateCounts();
      const duration = reduced.matches ? 180 : 480;
      if (edge) {
        const path = get(edge);
        path.classList.add('active');
        if (!reduced.matches) {
          const distance = path.getTotalLength();
          const offset = 16 - distance;
          animation = path.animate([
            { strokeDasharray: '16 ' + distance, strokeDashoffset: reverse ? offset : 0 },
            { strokeDasharray: '16 ' + distance, strokeDashoffset: reverse ? 0 : offset }
          ], duration);
        }
      }
      if (!reduced.matches || !steps.length) message.textContent = text;
      if (steps.length) timer = setTimeout(advance, duration);
      else {
        send.disabled = false;
        send.textContent = 'Send again →';
      }
    }
    if (reduced.matches) message.textContent = "Processing request…";
    advance();
  };
});

// Offline source previews, excluding this generated data block.
const profileSources = {"index.html":["<!doctype html>","<html lang=\"en\">","<head>","  <meta charset=\"utf-8\">","  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">","  <title>Pandit Vivek Kumar | Software Engineer</title>","  <script src=\"profile.js\"></script>","  <link rel=\"stylesheet\" href=\"styles.css\">","</head>","<body>","  <main>","    <header>","      <svg class=\"sky\" viewBox=\"0 0 540 200\" preserveAspectRatio=\"xMidYMid slice\" aria-hidden=\"true\">","        <defs>","          <linearGradient id=\"dawn\" x2=\"0\" y2=\"1\">","            <stop stop-color=\"var(--sky)\"/><stop offset=\".54\" stop-color=\"var(--mist)\"/><stop offset=\".84\" stop-color=\"var(--dawn)\"/>","          </linearGradient>","          <radialGradient id=\"halo\"><stop stop-color=\"#fffeca\"/><stop offset=\"1\" stop-color=\"#ffeeb0\" stop-opacity=\"0\"/></radialGradient>","          <path id=\"fir\" d=\"M0 0l-4 13 2-1-5 11 4-2-6 12 4-2-6 13 10-2v5h2v-5l10 2-6-13 4 2-6-12 4 2-5-11 2 1Z\"/>","          <g id=\"grove\">","            <use href=\"#fir\" transform=\"translate(0 7) scale(.85)\"/><use href=\"#fir\" x=\"12\"/>","            <use href=\"#fir\" transform=\"translate(24 14) scale(.72)\"/><use href=\"#fir\" transform=\"translate(33 5) scale(.94)\"/>","            <use href=\"#fir\" transform=\"translate(46 19) scale(.6)\"/>","          </g>","        </defs>","        <path fill=\"url(#dawn)\" d=\"M0 0h540v200H0z\"/>","        <circle cx=\"141\" cy=\"92\" r=\"96\" fill=\"url(#halo)\" opacity=\".55\"/>","        <circle cx=\"141\" cy=\"92\" r=\"31\" fill=\"#fffbe6\"/>","        <g fill=\"none\" stroke=\"white\" opacity=\".48\" transform=\"rotate(-16 270 100)\">","          <ellipse cx=\"270\" cy=\"100\" rx=\"258\" ry=\"68\"/>","          <ellipse cx=\"270\" cy=\"100\" rx=\"310\" ry=\"87\" stroke-dasharray=\"2 5\"/>","          <circle cx=\"378\" cy=\"38\" r=\"3\" fill=\"white\"/>","        </g>","        <path fill=\"white\" d=\"M65 36l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM306 55l1 5 5 1-5 1-1 5-1-5-5-1 5-1zM220 21l1 3 3 1-3 1-1 3-1-3-3-1 3-1z\"/>","        <path fill=\"#829ee9\" d=\"M0 108l70-21 39 24 25-6 24 7 47-17 14 3 28-15 67 29 68-38 16 4 22-10 120 38v94H0Z\"/>","        <path fill=\"#527ada\" d=\"M0 73l40 11 23 15 18 4 47 26 58-12 17 4 37-11 53 17 49-22 19 1 49-22 24 4 53-30 53 14v128H0Z\"/>","        <path fill=\"#2a56ad\" d=\"M0 101l53 11 76 34 63-13 82 21 94-34 22 2 67-23 83-12v113H0Z\"/>","        <g fill=\"#173b83\">","          <path d=\"M0 127Q96 135 188 174L310 180Q449 121 540 115V200H0Z\"/>","          <use href=\"#grove\" transform=\"translate(0 97) scale(.8)\"/><use href=\"#grove\" transform=\"translate(38 113) scale(.65)\"/>","          <use href=\"#grove\" transform=\"translate(70 121) scale(.6)\"/><use href=\"#grove\" transform=\"translate(98 135) scale(.46)\"/>","          <use href=\"#grove\" transform=\"translate(538 74) scale(-1 1)\"/><use href=\"#grove\" transform=\"translate(492 90) scale(-.85 .85)\"/>","          <use href=\"#grove\" transform=\"translate(452 106) scale(-.75 .75)\"/><use href=\"#grove\" transform=\"translate(416 122) scale(-.55 .55)\"/>","        </g>","        <g fill=\"#0c2357\">","          <path d=\"M0 148Q102 166 187 200H540V138Q444 142 317 200H0Z\"/>","          <use href=\"#grove\" transform=\"translate(0 90) scale(1.55)\"/><use href=\"#grove\" transform=\"translate(69 124) scale(1.07)\"/>","          <use href=\"#grove\" transform=\"translate(119 151) scale(.78)\"/><use href=\"#grove\" transform=\"translate(540 86) scale(-1.32 1.32)\"/>","          <use href=\"#grove\" transform=\"translate(482 108) scale(-1 1)\"/><use href=\"#grove\" transform=\"translate(434 132) scale(-.8 .8)\"/>","          <use href=\"#grove\" transform=\"translate(395 154) scale(-.6 .6)\"/>","        </g>","      </svg>","      <button type=\"button\" aria-label=\"Dark mode\" aria-pressed=\"false\">","        <svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" aria-hidden=\"true\">","          <path class=\"moon\" d=\"M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z\"/>","          <g class=\"sun\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5\"/></g>","        </svg>","      </button>","    </header>","    <img class=\"avatar portrait\" src=\"images/image.jpg\" alt=\"\" hidden>","    <svg class=\"avatar\" viewBox=\"0 0 120 120\" aria-hidden=\"true\">","      <path fill=\"#2157d7\" d=\"M9 120q3-26 29-30Q20 78 60 78t22 12q26 4 29 30\"/>","      <path fill=\"#112e82\" d=\"M34 87q26-14 52 0l-26 20z\"/>","      <path fill=\"#e99864\" d=\"M48 71h24v19q-12 14-24 0z\"/>","      <path fill=\"#ffbf89\" d=\"M31 49q-12-6-8 9 2 7 9 7 4 18 28 21 24-3 28-21 7 0 9-7 4-15-8-9V27H31Z\"/>","      <path fill=\"#16213a\" d=\"M30 55Q14 26 34 20 33 7 56 10q15 1 25-7l-1 9q18 3 10 17 9 5-1 26l-6-20-7-7q-14 12-37 8l-4 18Z\"/>","      <g fill=\"none\" stroke=\"#16213a\" stroke-width=\"3\" stroke-linecap=\"round\">","        <rect x=\"32\" y=\"46\" width=\"24\" height=\"17\" rx=\"7\"/><rect x=\"64\" y=\"46\" width=\"24\" height=\"17\" rx=\"7\"/>","        <path d=\"M56 52q4-3 8 0M45 53v3m30-3v3M54 72q6 5 12 0\"/>","        <path stroke=\"white\" d=\"M44 104v11m32-11v11\"/>","      </g>","    </svg>","    <section>","      <h1>Pandit Vivek Kumar</h1>","      <p>Software Engineer</p>","      <h2>Technical skills</h2>","      <ul>","        <li><button type=\"button\" aria-haspopup=\"dialog\"><svg viewBox=\"0 0 32 36\" aria-hidden=\"true\"><path fill=\"#ed5126\" d=\"M0 0h32l-3 32-13 4-13-4Z\"/><path fill=\"#ff743e\" d=\"M16 3h13l-2.5 27L16 33Z\"/><path fill=\"white\" d=\"M6 7h20l-.4 4H10.5l.4 4h14l-1 12-8 2-8-2-.5-6h4l.3 3 4.2 1 4.3-1 .4-5H7Z\"/></svg>HTML</button></li>","        <li><button type=\"button\" aria-haspopup=\"dialog\"><svg viewBox=\"0 0 32 36\" aria-hidden=\"true\"><path fill=\"#2367d6\" d=\"M0 0h32l-3 32-13 4-13-4Z\"/><path fill=\"#399bf4\" d=\"M16 3h13l-2.5 27L16 33Z\"/><path fill=\"white\" d=\"M6 7h20l-2 20-8 2-8-2-.5-6h4l.3 3 4.2 1 4.3-1 .4-5H10l-.4-4H21l.4-4H6.5Z\"/></svg>CSS</button></li>","        <li><button type=\"button\" aria-haspopup=\"dialog\"><svg viewBox=\"0 0 36 36\" aria-hidden=\"true\"><rect width=\"36\" height=\"36\" rx=\"4\" fill=\"#ffda21\"/><text x=\"33\" y=\"31\" text-anchor=\"end\" font-family=\"Arial,sans-serif\" font-weight=\"bold\" font-size=\"21\">JS</text></svg>JavaScript</button></li>","      </ul>","      <div id=\"hint\">Select a skill to view its source as JSON.</div>","      <a class=\"design-link\" href=\"https://chatgpt.com/s/cx_6b2682966df0819182e12811da77b419\" target=\"_blank\" rel=\"noopener noreferrer\">View design process on ChatGPT <span aria-hidden=\"true\">&#8599;</span></a>","    </section>","  </main>","  <aside class=\"lab\" aria-label=\"System architecture simulator\">","    <div class=\"lab-title\"><strong>System architecture</strong><span>Simulation</span></div>","    <div class=\"map\">","      <svg class=\"wires\" viewBox=\"0 0 600 400\" preserveAspectRatio=\"none\" aria-hidden=\"true\">","        <path id=\"client\" d=\"M100 50H300\"/>","        <path id=\"api\" d=\"M300 50H500\"/>","        <path id=\"route\" d=\"M500 50V138Q500 150 488 150H300\"/>","        <path id=\"balanceA\" d=\"M300 150H162Q150 150 150 162V250\"/>","        <path id=\"balanceB\" d=\"M300 150V190Q300 200 312 200H438Q450 200 450 212V250\"/>","        <path id=\"cacheA\" d=\"M150 250V350\"/>","        <path id=\"cacheB\" d=\"M450 250V288Q450 300 438 300H162Q150 300 150 312V350\"/>","        <path id=\"dbA\" d=\"M150 250V288Q150 300 162 300H438Q450 300 450 312V350\"/>","        <path id=\"dbB\" d=\"M450 250V350\"/>","      </svg>","      <button id=\"browser\" style=\"grid-area:1/1/2/3\"><svg viewBox=\"0 0 24 24\"><rect x=\"2\" y=\"4\" width=\"20\" height=\"16\" rx=\"3\"/><path d=\"M2 9h20M6 6.5h1\"/></svg>User / Browser</button>","      <button id=\"frontend\" style=\"grid-area:1/3/2/5\"><svg viewBox=\"0 0 24 24\"><path d=\"m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16\"/></svg>Frontend</button>","      <button id=\"gateway\" style=\"grid-area:1/5/2/7\"><svg viewBox=\"0 0 24 24\"><path d=\"M12 2 3 6v6q1 7 9 10 8-3 9-10V6ZM8 12l3 3 5-6\"/></svg>API Gateway</button>","      <button id=\"balancer\" style=\"grid-area:2/3/3/5\"><svg viewBox=\"0 0 24 24\"><path d=\"M12 2v9M4 20V11h16v9M1 17l3 3 3-3m10 0 3 3 3-3\"/></svg>Load Balancer</button>","      <button id=\"serverA\" style=\"grid-area:3/1/4/4\"><svg viewBox=\"0 0 24 24\"><path d=\"M3 3h18v18H3ZM3 12h18M7 7.5h2M7 16.5h2\"/></svg>Backend A</button>","      <button id=\"serverB\" style=\"grid-area:3/4/4/7\"><svg viewBox=\"0 0 24 24\"><path d=\"M3 3h18v18H3ZM3 12h18M7 7.5h2M7 16.5h2\"/></svg>Backend B</button>","      <button id=\"redis\" style=\"grid-area:4/1/5/4\"><svg viewBox=\"0 0 24 24\"><path d=\"m12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5\"/></svg>Redis Cache</button>","      <button id=\"database\" style=\"grid-area:4/4/5/7\"><svg viewBox=\"0 0 24 24\"><ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\"/><path d=\"M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0\"/></svg>Database</button>","    </div>","    <div id=\"explanation\" role=\"status\">Select a component to explore it, or send a request to load the profile.</div>","    <div class=\"metrics\"><span>Requests <b id=\"total\">0</b></span><span>Cache hits <b id=\"hits\">0</b></span><span>DB reads <b id=\"reads\">0</b></span></div>","    <div class=\"controls\"><button id=\"send\">Send request →</button><button id=\"reset\">Reset</button></div>","  </aside>","  <dialog aria-labelledby=\"filename\" aria-describedby=\"purpose\">","    <form method=\"dialog\"><strong id=\"filename\"></strong><button aria-label=\"Close source\" autofocus>&times;</button></form>","    <p id=\"purpose\"></p>","    <pre tabindex=\"0\" aria-label=\"JSON source\"></pre>","  </dialog>","</body>","</html>"],"styles.css":[":root {","  color-scheme: light;","  --page: #eff5ff;","  --card: #fff;","  --ink: #101f3b;","  --sub: #52637e;","  --line: #dfe7f5;","  --tile: #f6f9ff;","  --glow: #bad4ff90;","  --sky: #447bf4;","  --mist: #b6d7ff;","  --dawn: #ffdda7;","}",".dark {","  color-scheme: dark;","  --page: #080f21;","  --card: #111d35;","  --ink: #f2f6ff;","  --sub: #b2c3e1;","  --line: #2b3b58;","  --tile: #192844;","  --glow: #244f9855;","  --sky: #081442;","  --mist: #344fa5;","  --dawn: #b091df;","}","* { box-sizing: border-box }","body {","  margin: 0;","  min-height: 100vh;","  min-height: 100svh;","  display: grid;","  place-items: center;","  padding: 24px 14px;","  background: radial-gradient(circle, #7094ce30 1px, transparent 1.2px) center / 22px 22px,","    radial-gradient(550px circle at var(--x, 35%) var(--y, 32%), var(--glow), transparent),","    var(--page);","  color: var(--ink);","  font: 1rem/1.5 system-ui, sans-serif;","}","main {","  width: min(100%, 540px);","  min-width: 0;","  position: relative;","  overflow: hidden;","  background: var(--card);","  border-radius: 30px;","  box-shadow: 0 26px 70px -16px #183d8038, 0 4px 12px #21386b12;","  text-align: center;","  overflow-wrap: anywhere;","}","main::after {","  content: \"\";","  position: absolute;","  inset: 0;","  border: 2px solid transparent;","  border-radius: inherit;","  background: radial-gradient(180px at var(--mx) var(--my), #80baff, transparent) border-box;","  mask: linear-gradient(white 0 0) padding-box exclude, linear-gradient(white 0 0);","  pointer-events: none;","  opacity: 0;","}","header { position: relative }",".sky { display: block; width: 100%; height: clamp(133px, 39vw, 200px) }","header button {","  position: absolute;","  top: 16px;","  right: 16px;","  width: 44px;","  height: 44px;","  display: grid;","  place-items: center;","  background: var(--card);","  color: var(--ink);","  border: 1px solid #ffffff50;","  border-radius: 50%;","  cursor: pointer;","  box-shadow: 0 4px 14px #10245929;","}","header button svg { width: 22px }","header button:focus-visible { outline: 3px solid white; outline-offset: 3px; box-shadow: 0 0 0 4px #163275 }","header button:active { transform: scale(.93) }",".sun, .moon { transform-origin: center }",".sun, .dark .moon { opacity: 0; transform: rotate(-65deg) scale(.4) }",".dark .sun { opacity: 1; transform: none }",".portrait { aspect-ratio: 1; object-fit: cover; object-position: center 35% }",".portrait[hidden], .portrait:not([hidden]) + svg.avatar { display: none }",".avatar {","  display: block;","  width: clamp(100px, 25vw, 128px);","  position: relative;","  margin: max(-64px, min(-12.5vw, -50px)) auto 14px;","  background: #d9e9ff;","  border: 6px solid var(--card);","  border-radius: 50%;","  box-shadow: 0 4px 12px #142e6314;","}","section { padding: 0 clamp(14px, 6vw, 36px) clamp(22px, 6vw, 36px) }","h1 { margin: 0; font-size: clamp(1.8rem, 7vw, 2.35rem); letter-spacing: -.045em; line-height: 1.2 }","p { color: var(--sub); margin: 6px 0 28px; font-size: 1.08rem }","h2 {","  display: flex;","  align-items: center;","  gap: 16px;","  margin: 0 0 18px;","  color: var(--sub);","  font-size: .73rem;","  letter-spacing: .16em;","  text-transform: uppercase;","}","h2::before, h2::after { content: \"\"; height: 1px; flex: 1; background: var(--line) }","ul { display: grid; grid-template-columns: repeat(3, 1fr); gap: clamp(6px, 2vw, 14px); padding: 0; margin: 0; list-style: none }","li { min-width: 0 }","li button {","  width: 100%; font-family: inherit; cursor: pointer; color: inherit;","  background: var(--tile);","  border: 1px solid var(--line);","  padding: 19px 2px 16px;","  border-radius: 16px;","  font-size: clamp(.78rem, 3vw, .94rem);","  font-weight: 600;","  min-width: 0;","}","li svg { display: block; height: 34px; margin: 0 auto 10px }","@media (hover: hover) and (pointer: fine) {","  button:hover { background: var(--tile) }","  li button:hover { border-color: #79aaff; box-shadow: 0 7px 18px #427ad421 }","  .avatar:hover { box-shadow: 0 0 0 2px #86baff, 0 8px 18px #427ad42b }","}","@media (prefers-reduced-motion: no-preference) {","  body, main, button, .avatar, li, p, h2, stop, .sun, .moon, main::after {","    transition: background-color .35s, color .3s, border-color .3s, stop-color .4s, box-shadow .25s, transform .25s, opacity .25s;","  }","  @keyframes enter { from { opacity: 0; transform: translateY(12px) } }","  main, .avatar, h1, p, li { animation: enter .45s ease-out backwards }","  .avatar { animation-delay: .12s }","  h1, p { animation-delay: .19s }","  li { animation-delay: .26s }","  li:nth-child(2) { animation-delay: .32s }","  li:nth-child(3) { animation-delay: .38s }","}","@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {","  main:hover::after { opacity: 1 }","  .avatar:hover { transform: scale(1.04) }","  li button:hover { transform: translateY(-3px) }","}","","#hint { margin-top: 16px; min-height: 3em; font-size: .87rem; color: var(--sub); text-wrap: balance }","li button:focus-visible, dialog :focus-visible { outline: 3px solid #528eff; outline-offset: 2px }","dialog {","  background: var(--card);","  color: var(--ink);","  width: min(760px, 94vw);","  padding: clamp(14px, 4vw, 26px);","  border: 1px solid var(--line);","  border-radius: 22px;","  box-shadow: 0 22px 80px #08153544;","}","dialog::backdrop { background: #07163199 }","dialog form { display: flex; align-items: center; justify-content: space-between }","dialog button {","  border: 0;","  border-radius: 50%;","  background: var(--tile);","  color: inherit;","  width: 44px;","  height: 44px;","  font-size: 24px;","  cursor: pointer;","}","dialog p { font-size: .95rem; margin: 6px 0 16px }","pre {","  margin: 0;","  padding: 16px;","  max-height: 58dvh;","  overflow: auto;","  white-space: pre-wrap;","  overflow-wrap: anywhere;","  background: var(--tile);","  border: 1px solid var(--line);","  border-radius: 12px;","  font: 13px/1.6 Consolas, monospace;","}","","/* Architecture simulator */","body { grid-template-columns: minmax(0, 540px); justify-content: center; gap: 24px }","@media (min-width: 960px) {","  body { grid-template-columns: minmax(0, 520px) minmax(0, 570px) }","}",".lab {","  --blue: #245fd4;","  width: 100%;","  background: var(--card);","  border-radius: 30px;","  padding: clamp(14px, 2.3vw, 26px);","  box-shadow: 0 26px 70px -16px #183d8038, 0 4px 12px #21386b12;","  transition: background-color .35s;","}",".dark .lab { --blue: #91bdff }",".lab-title, .metrics, .controls { display: flex; align-items: center; justify-content: space-between; gap: 8px }",".lab-title { flex-wrap: wrap; margin-bottom: 12px }",".lab-title strong { font-size: 1.22rem; letter-spacing: -.035em }",".lab-title span { color: var(--blue); background: var(--tile); font-size: .76rem; padding: 4px 10px; border-radius: 14px; font-weight: 600 }",".map {","  position: relative;","  display: grid;","  grid-template-columns: repeat(6, minmax(0, 1fr));","  grid-template-rows: repeat(4, 5.6rem);","  place-items: center;","  background: radial-gradient(circle, #7094ce30 1px, transparent 1px) center / 15px 15px;","}",".wires { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke: #7899c88c; stroke-width: 2 }",".wires .active { stroke: var(--blue); stroke-width: 4; stroke-linecap: round }",".lab button { font: 600 .9rem system-ui; cursor: pointer; color: inherit; background: var(--tile); border: 1px solid var(--line); border-radius: 13px }",".map button {","  position: relative;","  display: grid;","  justify-items: center;","  align-content: center;","  gap: 4px;","  width: min(82%, 8rem);","  height: 4.2rem;","  padding: 0 2px;","  font-size: clamp(.72rem, 1.32vw, .85rem);","  line-height: 1.15;","  overflow-wrap: anywhere;","}",".map button svg { width: 23px; height: 23px; stroke: var(--blue); stroke-width: 1.8; fill: none; stroke-linecap: round; stroke-linejoin: round }","#redis svg { stroke: #ec5252 }","#database svg { stroke: #9274ee }",".lab button:is(:hover,:focus-visible,.active) { border-color: var(--blue); box-shadow: 0 0 0 3px #528eff33 }",".map button.active { background: #225ac7; color: white }",".map button.active svg { stroke: white !important }","#explanation { background: var(--tile); border-radius: 12px; padding: 10px 14px; font-size: .88rem; min-height: 4.6em }",".metrics { margin: 14px 0; color: var(--sub); font-size: .82rem; text-align: center }",".metrics b { color: var(--ink); margin-left: 4px; font-variant-numeric: tabular-nums }",".controls button { min-height: 46px; padding: 0 16px }","#send { flex: 1; background: #225ac7; color: white; border-color: transparent }","#send:disabled { opacity: .72; cursor: progress }","@media (max-width: 430px) {","  .lab-title strong { font-size: 1rem }","  .metrics b { display: block }","  #explanation { min-height: 6em }","}","@media (prefers-reduced-motion: reduce) { .lab { transition: none } }","",".design-link { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; color: var(--ink); background: var(--tile); border: 1px solid var(--line); border-radius: 12px; padding: 8px 14px; font-size: .88rem; font-weight: 600; text-decoration: none }",".design-link:is(:hover,:focus-visible) { border-color: #528eff; text-decoration: underline }"],"profile.js":["const root = document.documentElement;","const systemTheme = matchMedia('(prefers-color-scheme: dark)');","let preference;","try { preference = localStorage.getItem('profile-theme'); } catch {}","","// Apply the saved theme before the first paint.","function applyTheme() {","  const dark = preference ? preference === 'dark' : systemTheme.matches;","  root.classList.toggle('dark', dark);","  const toggle = document.querySelector('header button');","  if (toggle) {","    toggle.setAttribute('aria-pressed', String(dark));","    toggle.title = dark ? 'Switch to light mode' : 'Switch to dark mode';","  }","}","applyTheme();","systemTheme.addEventListener('change', applyTheme);","","document.addEventListener('DOMContentLoaded', () => {","  applyTheme();","  document.querySelector('header button').addEventListener('click', () => {","    preference = root.classList.contains('dark') ? 'light' : 'dark';","    applyTheme();","    try { localStorage.setItem('profile-theme', preference); } catch {}","  });","","  const portrait = document.querySelector('.portrait');","  const showPortrait = () => { portrait.hidden = !portrait.naturalWidth; };","  portrait.addEventListener('load', showPortrait);","  showPortrait();","","  const card = document.querySelector('main');","  const motion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');","  let frame;","  document.addEventListener('pointermove', event => {","    if (!motion.matches || event.pointerType === 'touch') return;","    cancelAnimationFrame(frame);","    frame = requestAnimationFrame(() => {","      const bounds = card.getBoundingClientRect();","      document.body.style.setProperty('--x', event.pageX + 'px');","      document.body.style.setProperty('--y', event.pageY + 'px');","      card.style.setProperty('--mx', event.clientX - bounds.left + 'px');","      card.style.setProperty('--my', event.clientY - bounds.top + 'px');","    });","  });","});","","document.addEventListener('DOMContentLoaded', () => {","  const skills = {","    HTML: ['index.html', 'HTML structures the profile, headings and buttons.'],","    CSS: ['styles.css', 'CSS controls the layout, colors and animations.'],","    JavaScript: ['profile.js', 'JavaScript handles the theme switch and source viewer.']","  };","  const hint = document.querySelector('#hint');","  const defaultHint = hint.textContent;","  const dialog = document.querySelector('dialog');","  const code = dialog.querySelector('pre');","  for (const button of document.querySelectorAll('li button')) {","    const name = button.lastChild.textContent.trim();","    const [file, purpose] = skills[name];","    button.setAttribute('aria-label', name + ' — ' + purpose);","    const explain = () => { hint.textContent = purpose; };","    const reset = () => { hint.textContent = defaultHint; };","    button.addEventListener('pointerenter', explain);","    button.addEventListener('pointerleave', reset);","    button.addEventListener('focus', explain);","    button.addEventListener('blur', reset);","","    button.addEventListener('click', () => showJSON(file, purpose, {","      file, language: name, lines: profileSources[file]","    }));","  }","","  function showJSON(title, description, value) {","    dialog.querySelector('#filename').textContent = title + ' · JSON';","    dialog.querySelector('#purpose').textContent = description;","    code.textContent = JSON.stringify(value, null, 2);","    dialog.showModal();","    code.scrollTop = 0;","  }","","});","","document.addEventListener('DOMContentLoaded', () => {","  const get = id => document.getElementById(id);","  const details = {","    browser: 'The browser starts a profile request and displays the result.',","    frontend: 'The frontend requests profile data from the API and renders the card.',","    gateway: 'The API gateway checks the request and routes it to the profile service.',","    balancer: 'The load balancer alternates between backend servers A and B.',","    serverA: 'Backend server A handles odd-numbered requests and checks Redis first.',","    serverB: 'Backend server B handles even-numbered requests and shares the same cache.',","    redis: 'Redis keeps a fast, shared copy of the profile after the first database read.',","    database: 'The database stores the original profile. The backend reads it on a cache miss.'","  };","  const message = get('explanation');","  const initial = message.textContent;","  const send = get('send');","  const reduced = matchMedia('(prefers-reduced-motion: reduce)');","  let requests = 0, hits = 0, reads = 0, cached = false;","  let timer, animation;","","  function highlight(id) {","    document.querySelectorAll('.map .active').forEach(node => node.classList.remove('active'));","    get(id)?.classList.add('active');","  }","","  for (const [id, text] of Object.entries(details)) {","    get(id).onclick = () => {","      if (!send.disabled) highlight(id);","      message.textContent = text;","    };","  }","","  function updateCounts() {","    get('total').textContent = requests;","    get('hits').textContent = hits;","    get('reads').textContent = reads;","  }","","  get('reset').onclick = () => {","    clearTimeout(timer);","    animation?.cancel();","    requests = hits = reads = 0;","    cached = false;","    updateCounts();","    highlight(null);","    message.textContent = initial;","    send.disabled = false;","    send.textContent = 'Send request →';","  };","","  send.onclick = () => {","    send.disabled = true;","    send.textContent = 'Sending…';","    const server = ++requests % 2 ? 'A' : 'B';","    const backend = 'server' + server;","    const hit = cached;","    updateCounts();","    // Each hop names the destination, connecting path and direction.","    const steps = [","      ['browser', null, false, 'Browser requests the profile.'],","      ['frontend', 'client', false, 'Frontend sends GET /profile.'],","      ['gateway', 'api', false, 'API gateway validates the request.'],","      ['balancer', 'route', false, 'Load balancer selects server ' + server + '.'],","      [backend, 'balance' + server, false, 'Server ' + server + ' checks Redis.'],","      ['redis', 'cache' + server, false, hit ? 'Cache hit. Redis returns the profile.' : 'Cache miss. Redis has no saved profile.'],","      [backend, 'cache' + server, true, hit ? 'Database skipped.' : 'Server requests the original profile.']","    ];","    if (!hit) steps.push(","      ['database', 'db' + server, false, 'Reading the profile from the database.'],","      [backend, 'db' + server, true, 'Server receives the profile.'],","      ['redis', 'cache' + server, false, 'Saving a copy in Redis.'],","      [backend, 'cache' + server, true, 'Cache updated.']","    );","    steps.push(","      ['balancer', 'balance' + server, true, 'Returning the response through the load balancer.'],","      ['gateway', 'route', true, 'API gateway returns 200 OK.'],","      ['frontend', 'api', true, 'Frontend renders the profile.'],","      ['browser', 'client', true, '200 OK · Server ' + server + (hit ? ' · Cache hit. No database read.' : ' · Cache miss. Redis is ready for the next request.')]","    );","","    function advance() {","      const [node, edge, reverse, text] = steps.shift();","      highlight(node);","      if (node === 'database') reads++;","      if (node === 'redis' && hit) hits++;","      if (node === 'redis' && reads) cached = true;","      updateCounts();","      const duration = reduced.matches ? 180 : 480;","      if (edge) {","        const path = get(edge);","        path.classList.add('active');","        if (!reduced.matches) {","          const distance = path.getTotalLength();","          const offset = 16 - distance;","          animation = path.animate([","            { strokeDasharray: '16 ' + distance, strokeDashoffset: reverse ? offset : 0 },","            { strokeDasharray: '16 ' + distance, strokeDashoffset: reverse ? 0 : offset }","          ], duration);","        }","      }","      if (!reduced.matches || !steps.length) message.textContent = text;","      if (steps.length) timer = setTimeout(advance, duration);","      else {","        send.disabled = false;","        send.textContent = 'Send again →';","      }","    }","    if (reduced.matches) message.textContent = \"Processing request…\";","    advance();","  };","});"]};
