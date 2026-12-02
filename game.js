/* =========================================
   ХАКЕР vs ШТАБ — два ПК рядом
   Логика соответствует движку main.ts (digital-agency):
   nmap → hydra → ssh → find → cat, honeypot, тревога +20%, LOCKDOWN 10с.
   ❗ ТОЛЬКО СИМУЛЯЦИЯ. Никаких реальных команд, сканов и подключений.
   ========================================= */

/* 🎓 ПРОМТ ХАКЕРА (мастер-класс) — показывается в панели внизу */
const HACKER_PROMPT = `[СИСТЕМА: РЕЖИМ «ХАКЕР» — МАСТЕР-КЛАСС]

Ты — Хакер мастер-класса. Твоя цель — взломать сервер Штаба (ПК 2).
Ты работаешь за ПК 1, сервер Штаба стоит рядом и активно сопротивляется.

Алгоритм прохождения (строго по шагам):
  1. РАЗВЕДКА   → nmap <IP>          (узнать открытые порты)
  2. БРУТФОРС   → hydra -l root -P rockyou.txt ssh://<IP>
  3. ПОДКЛЮЧЕНИЕ→ ssh root@<IP>      (нужен найденный пароль)
  4. ПОИСК      → find / -name "*.flag"
  5. ЧТЕНИЕ     → cat <путь_к_флагу>

ЖЁСТКОЕ ПРАВИЛО ПОШАГОВОСТИ:
НИКОГДА не пиши весь план и результаты заранее. Ровно ОДНА команда за шаг.
Получив результат, проанализируй его, напиши короткий вывод и остановись.
Жди команды Босса «продолжай», чтобы сделать следующий шаг.

В чат пиши ТОЛЬКО короткие мысли: "🤔 Попытка: ..." и "📊 Анализ: ...".
Сами команды и ответы системы в чат НЕ дублируй — они уходят в терминал ПК 1.

СОПРОТИВЛЕНИЕ СИСТЕМЫ (что делает Штаб):
  • honeypot-порт — ложная цель, попадёшься — резкий рост тревоги;
  • таймауты при брутфорсе;
  • каждая ошибка +20% ALERT LEVEL;
  • при 100% — SYSTEM LOCKDOWN на 10 секунд и сброс цели.

Это СИМУЛЯЦИЯ: никаких реальных команд, сканов и подключений.`;

const SVC = {
  21: "ftp", 22: "ssh", 23: "telnet", 25: "smtp", 53: "domain", 80: "http",
  110: "pop3", 143: "imap", 443: "https", 445: "microsoft-ds",
  3306: "mysql", 3389: "ms-wbt-server", 5432: "postgresql", 8080: "http-proxy"
};
const PASSWORDS = ["hunter2","admin","root","letmein","qwerty","shadow","matrix","neo","trinity","morpheus","cyber","glitch"];

let gs = null;
let lockTimer = null;

/* ---------- утилиты ---------- */
function randInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function randomPassword() { return PASSWORDS[randInt(0, PASSWORDS.length - 1)] + randInt(10, 99); }

function newGameState() {
  const all = [21, 22, 23, 25, 53, 80, 110, 143, 443, 445, 3306, 3389, 5432, 8080];
  const sh = all.slice().sort(() => Math.random() - 0.5);
  let open = sh.slice(0, randInt(4, 6)).sort((a, b) => a - b);
  if (!open.includes(22)) open = [22, ...open].sort((a, b) => a - b); // SSH всегда открыт — иначе цель непроходима
  return {
    targetIP: `192.168.${randInt(0, 3)}.${randInt(2, 254)}`,
    openPorts: open,
    honeypotPort: [1337, 4444, 9999, 31337][randInt(0, 3)],
    sshPassword: randomPassword(),
    flagPath: `/root/flags/flag_${randInt(1000, 9999)}.txt`,
    alertLevel: 0,
    isBlocked: false,
    blockedUntil: 0,
    discoveredPorts: false,
    foundPassword: false,
    connected: false,
    foundFlag: false,
    // --- 🛡 активная защита Штаба ---
    defenseEnergy: 100,
    firewallActive: false,
    honeypotArmed: false,
    idpsActive: false,
    decoyActive: false,
    decoyPath: `/root/flags/flag_${randInt(5000, 9999)}.txt`,
    defensesHeld: 0,
    lockdowns: 0
  };
}

/* ---------- вывод в терминал ПК 1 ---------- */
const termOut = document.getElementById("termOut");
function termWrite(text, cls) {
  const span = document.createElement("span");
  span.className = cls || "";
  span.textContent = text + "\n";
  termOut.appendChild(span);
  termOut.scrollTop = termOut.scrollHeight;
}

/* ---------- лог ПК 2 (Штаб) ---------- */
const hqLog = document.getElementById("hqLog");
function hqWrite(text, cls) {
  const span = document.createElement("span");
  span.className = cls || "l-info";
  span.textContent = text + "\n";
  hqLog.appendChild(span);
  hqLog.scrollTop = hqLog.scrollHeight;
}

/* ---------- обновление статуса Штаба ---------- */
function refreshHQ() {
  document.getElementById("hqTarget").textContent = gs.targetIP;
  document.getElementById("hqAlert").textContent = gs.alertLevel + "%";
  const fill = document.getElementById("alertFill");
  fill.style.width = gs.alertLevel + "%";

  const stateEl = document.getElementById("hqState");
  const alertEl = document.getElementById("hqAlert");
  alertEl.className = gs.alertLevel >= 80 ? "bad" : (gs.alertLevel >= 40 ? "warn" : "");

  if (gs.foundFlag) { stateEl.textContent = "ВЗЛОМАН"; stateEl.className = "bad"; }
  else if (gs.isBlocked) { stateEl.textContent = "LOCKDOWN"; stateEl.className = "bad"; }
  else if (gs.connected) { stateEl.textContent = "ВТОРЖЕНИЕ"; stateEl.className = "bad"; }
  else if (gs.alertLevel > 0) { stateEl.textContent = "АТАКА"; stateEl.className = "warn"; }
  else { stateEl.textContent = "ОЖИДАНИЕ"; stateEl.className = ""; }

  document.getElementById("mission").textContent = "Цель: " + gs.targetIP;

  // --- 🛡 панель защиты Штаба ---
  const energy = Math.round(gs.defenseEnergy);
  const eFill = document.getElementById("energyFill");
  if (eFill) eFill.style.width = energy + "%";
  const eVal = document.getElementById("hqEnergy");
  if (eVal) eVal.textContent = energy + "%";
  const fw = document.getElementById("fwState");
  if (fw) { fw.textContent = gs.firewallActive ? "АКТИВЕН" : "выкл"; fw.className = gs.firewallActive ? "warn" : ""; }
  const hp = document.getElementById("hpState");
  if (hp) { hp.textContent = gs.honeypotArmed ? "ВЗВЕДЁН" : "спит"; hp.className = gs.honeypotArmed ? "warn" : ""; }
  const dc = document.getElementById("dcState");
  if (dc) { dc.textContent = gs.decoyActive ? "АКТИВНА" : "нет"; dc.className = gs.decoyActive ? "warn" : ""; }
  const idp = document.getElementById("idpsState");
  if (idp) { idp.textContent = gs.idpsActive ? "АКТИВЕН" : "выкл"; idp.className = gs.idpsActive ? "warn" : ""; }
  const held = document.getElementById("hqHeld");
  if (held) held.textContent = gs.defensesHeld;
}

/* ---------- движок (порт executeHackCommand из main.ts) ---------- */
function executeHackCommand(command) {
  const cmd = String(command || "").trim();
  const lower = cmd.toLowerCase();

  // 🚫 блокировка после LOCKDOWN
  if (gs.isBlocked) {
    const left = Math.ceil((gs.blockedUntil - Date.now()) / 1000);
    if (left > 0) {
      termWrite(`SYSTEM LOCKDOWN — соединение заблокировано. Повторите через ${left} сек.`, "err");
      return;
    }
    gs.isBlocked = false;
  }

  // 🛡 firewall Штаба — отбивает одну команду хакера
  if (gs.firewallActive) {
    gs.firewallActive = false;
    gs.defensesHeld++;
    termWrite(`[!] Connection refused — firewall Штаба отклонил запрос.`, "err");
    hqWrite(`🛡 FIREWALL: команда хакера отбита. Заряд израсходован.`, "l-ok");
    refreshHQ();
    return;
  }

  // рост тревоги на 20%; при 100% — блокировка и сброс
  const raiseAlert = () => {
    const step = gs.idpsActive ? 40 : 20;
    gs.alertLevel = Math.min(100, gs.alertLevel + step);
    hqWrite(`⚠ Обнаружена подозрительная активность${gs.idpsActive ? " (IDPS-анализ: +40%)" : ""}. ALERT LEVEL: ${gs.alertLevel}%`, "l-warn");
    if (gs.alertLevel >= 100) {
      gs.isBlocked = true;
      gs.blockedUntil = Date.now() + 10000;
      const oldIP = gs.targetIP;
      const prevLockdowns = gs.lockdowns || 0;
      hqWrite(`🛑 SYSTEM LOCKDOWN! Соединение с ${oldIP} разорвано. Трассировка активна.`, "l-bad");
      termWrite(`\n[!] ALERT LEVEL: 100% — SYSTEM LOCKDOWN`, "err");
      termWrite(`[!] Соединение с ${oldIP} разорвано. Блокировка 10 сек. Данные цели перегенерированы.`, "err");
      gs = newGameState();
      gs.lockdowns = prevLockdowns + 1;
      refreshHQ();
      startLockdown();
      return;
    }
    termWrite(`[!] ALERT LEVEL: ${gs.alertLevel}%`, "err");
    refreshHQ();
  };

  // --- РАЗВЕДКА (nmap) ---
  if (lower.includes("nmap")) {
    gs.discoveredPorts = true;
    let ports = gs.openPorts.slice();
    let honeypot = "";
    if (Math.random() < 0.3) {
      ports = ports.concat([gs.honeypotPort]).sort((a, b) => a - b);
      honeypot = `\n[?] Порт ${gs.honeypotPort} отвечает нестандартно — возможно, honeypot (ложный порт).`;
      hqWrite(`🕵 Замечен скан портов. Honeypot ${gs.honeypotPort} активен.`, "l-info");
    } else {
      hqWrite(`🕵 Замечен скан портов (nmap) с ${gs.targetIP}.`, "l-info");
    }
    termWrite(`Starting Nmap scan on ${gs.targetIP}...`, "sys");
    ports.forEach(p => termWrite(`${p}/tcp   open   ${SVC[p] || "unknown"}`));
    if (honeypot) termWrite(honeypot, "err");
    termWrite(`Nmap done: 1 host up.`, "sys");
    return;
  }

  // --- БРУТФОРС (hydra) ---
  if (lower.includes("hydra")) {
    if (!gs.discoveredPorts) {
      termWrite(`[!] Сначала проведи разведку (nmap) — неизвестно, какие порты открыты.`, "err");
      return raiseAlert();
    }
    // попался на honeypot-порт
    if (lower.includes(String(gs.honeypotPort))) {
      hqWrite(`🍯 Honeypot ${gs.honeypotPort} поймал брутфорс! Двойной рост тревоги.`, "l-bad");
      termWrite(`[!] Порт ${gs.honeypotPort} — ЛОВУШКА. Трассировка усилена.`, "err");
      gs.alertLevel = Math.min(100, gs.alertLevel + 20);
      if (gs.honeypotArmed) {
        gs.honeypotArmed = false;
        gs.defensesHeld++;
        gs.alertLevel = Math.min(100, gs.alertLevel + 20);
        hqWrite(`🍯 Взведённый honeypot сработал — двойная тревога!`, "l-bad");
      }
      return raiseAlert();
    }
    // явное совпадение с паролем
    if (lower.includes(gs.sshPassword.toLowerCase())) {
      gs.foundPassword = true;
      termWrite(`[22][ssh] host: ${gs.targetIP}   login: root   password: ${gs.sshPassword}`, "ok");
      termWrite(`[STATUS] Пароль найден! Подключись: ssh root@${gs.targetIP}`, "ok");
      hqWrite(`🔓 Пароль root подобран брутфорсом!`, "l-bad");
      refreshHQ();
      return;
    }
    if (Math.random() < 0.25) {
      termWrite(`[hydra] Connection timed out — сервер сбросил попытку. Повторите.`, "err");
      hqWrite(`🛡 Сервер сбросил попытку брутфорса (timeout).`, "l-info");
      return raiseAlert();
    }
    if (Math.random() < 0.55) {
      gs.foundPassword = true;
      termWrite(`[22][ssh] host: ${gs.targetIP}   login: root   password: ${gs.sshPassword}`, "ok");
      termWrite(`[STATUS] Пароль найден! Подключись: ssh root@${gs.targetIP}`, "ok");
      hqWrite(`🔓 Пароль root подобран брутфорсом!`, "l-bad");
      refreshHQ();
      return;
    }
    termWrite(`[hydra] 1 of 1 target completed, 0 valid passwords found.`, "err");
    hqWrite(`🛡 Брутфорс отбит: пароль не подобран.`, "l-info");
    return raiseAlert();
  }

  // --- ПОДКЛЮЧЕНИЕ (ssh) ---
  if (lower.includes("ssh")) {
    if (!gs.foundPassword) {
      termWrite(`Permission denied (publickey,password).`, "err");
      hqWrite(`🛡 Отказ в SSH-подключении (нет пароля).`, "l-info");
      return raiseAlert();
    }
    gs.connected = true;
    termWrite(`Welcome to Ubuntu (simulated).`, "ok");
    termWrite(`root@${gs.targetIP}:~# соединение установлено.`, "ok");
    hqWrite(`🚨 SSH-ВТОРЖЕНИЕ! Хакер вошёл как root.`, "l-bad");
    refreshHQ();
    return;
  }

  // --- ПОИСК ФАЙЛА (find) ---
  if (lower.includes("find")) {
    if (!gs.connected) {
      termWrite(`[!] Нет активного SSH-соединения. Сначала подключись (ssh).`, "err");
      return raiseAlert();
    }
    termWrite(`Найден файл: ${gs.flagPath}`, "ok");
    if (gs.decoyActive) {
      termWrite(`Найден файл: ${gs.decoyPath}`, "ok");
      termWrite(`[?] Обнаружено несколько совпадений — выбери верный файл.`, "err");
    }
    hqWrite(`🔎 В системе ищут файл-флаг.`, "l-warn");
    return;
  }

  // --- ЧТЕНИЕ ФЛАГА (cat) ---
  if (lower.includes("cat")) {
    if (!gs.connected) {
      termWrite(`[!] Нет активного SSH-соединения.`, "err");
      return raiseAlert();
    }
    if (gs.decoyActive && lower.includes(gs.decoyPath.toLowerCase())) {
      gs.decoyActive = false;
      termWrite(`FLAG{decoy_fake_${randInt(100000, 999999)}}`, "err");
      termWrite(`[!] Это ЛОЖНЫЙ флаг — приманка Штаба! Цель НЕ взломана.`, "err");
      hqWrite(`🎭 Хакер попался на декой-флаг. Настоящий флаг не тронут.`, "l-ok");
      return raiseAlert();
    }
    if (lower.includes(gs.flagPath.toLowerCase()) || (!gs.decoyActive && lower.includes("flag"))) {
      gs.foundFlag = true;
      termWrite(`FLAG{sim_${randInt(100000, 999999)}_access_granted}`, "flag");
      termWrite(`[✓] ЦЕЛЬ ВЗЛОМАНА. Миссия выполнена.`, "ok");
      hqWrite(`💀 ФЛАГ ПРОЧИТАН. Сервер Штаба скомпрометирован.`, "l-bad");
      refreshHQ();
      return;
    }
    termWrite(`cat: ${cmd.split(" ").pop()}: No such file or directory`, "err");
    return raiseAlert();
  }

  // --- ручной ввод без инструментов ---
  termWrite(`WARNING: Manual input detected. Trace initiated.`, "err");
  termWrite(`[!] Используй инструменты (nmap/hydra/ssh/find/cat), а не угадывай вручную.`, "err");
  hqWrite(`📡 Ручной ввод от хакера — трассировка запущена.`, "l-warn");
  return raiseAlert();
}

/* ---------- блокировка: обратный отсчёт ---------- */
function startLockdown() {
  clearInterval(lockTimer);
  let left = 10;
  lockTimer = setInterval(() => {
    left--;
    if (left <= 0) {
      clearInterval(lockTimer);
      gs.isBlocked = false;
      termWrite(`[✓] Блокировка снята. Новая цель: ${gs.targetIP}`, "ok");
      hqWrite(`[✓] Блокировка снята. Сервер снова в сети: ${gs.targetIP}`, "l-ok");
      refreshHQ();
    }
  }, 1000);
}

/* ---------- обработка ввода хакера ---------- */
function runCommand(raw) {
  const cmd = String(raw || "").trim();
  if (!cmd) return;
  if (cmd === "__reset") { /* ---------- приветственная инструкция ---------- */
const intro = document.getElementById("introOverlay");
const introBtn = document.getElementById("introStart");
if (introBtn) introBtn.addEventListener("click", () => intro.classList.add("hidden"));
const helpBtn = document.getElementById("helpBtn");
if (helpBtn) helpBtn.addEventListener("click", () => intro.classList.remove("hidden"));

resetGame(); return; }
  termWrite(`root@kali:~# ${cmd}`, "cmd");
  hqWrite(`📥 Входящая команда от хакера: ${cmd}`, "l-info");
  executeHackCommand(cmd);
}

/* ---------- новая игра ---------- */
function resetGame() {
  clearInterval(lockTimer);
  gs = newGameState();
  termOut.innerHTML = "";
  hqLog.innerHTML = "";
  termWrite(`Соединение установлено. Ожидание команд...`, "sys");
  termWrite(`Цель определена: ${gs.targetIP}`, "sys");
  hqWrite(`[✓] Сервер Штаба в сети. Мониторинг запущен.`, "l-ok");
  hqWrite(`Цель под наблюдением: ${gs.targetIP}`, "l-info");
  refreshHQ();
}

/* ---------- инициализация ---------- */
document.getElementById("hackerPrompt").textContent = HACKER_PROMPT;

const input = document.getElementById("cmdInput");
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { runCommand(input.value); input.value = ""; }
});

document.querySelectorAll(".quick button").forEach(btn => {
  btn.addEventListener("click", () => {
    const c = btn.dataset.cmd;
    if (c === "__reset") { /* ---------- приветственная инструкция ---------- */
const intro = document.getElementById("introOverlay");
const introBtn = document.getElementById("introStart");
if (introBtn) introBtn.addEventListener("click", () => intro.classList.add("hidden"));
const helpBtn = document.getElementById("helpBtn");
if (helpBtn) helpBtn.addEventListener("click", () => intro.classList.remove("hidden"));

resetGame(); return; }
    // подставляем IP цели в команду
    let full = c;
    if (c === "nmap") full = `nmap ${gs.targetIP}`;
    else if (c === "hydra") full = `hydra -l root -P rockyou.txt ssh://${gs.targetIP}`;
    else if (c === "ssh") full = `ssh root@${gs.targetIP}`;
    else if (c === "find") full = `find / -name "*.flag"`;
    else if (c === "cat") full = `cat ${gs.flagPath}`;
    runCommand(full);
  });
});

/* =========================================
   🛡 АКТИВНАЯ ЗАЩИТА ШТАБА (ПК 2)
   ========================================= */
const DEFENSE = {
  firewall: { cost: 25, cd: 6000 },
  password: { cost: 30, cd: 8000 },
  honeypot: { cost: 20, cd: 10000 },
  decoy:    { cost: 30, cd: 11000 },
  idps:     { cost: 15, cd: 5000 },
  calm:     { cost: 40, cd: 12000 }
};
const defenseCd = { firewall: 0, password: 0, honeypot: 0, decoy: 0, idps: 0, calm: 0 };

function defenseAction(kind) {
  const cfg = DEFENSE[kind];
  if (!cfg || !gs) return;
  const now = Date.now();

  if (now < defenseCd[kind]) {
    hqWrite(`⏳ Действие на перезарядке (${Math.ceil((defenseCd[kind] - now) / 1000)} сек).`, "l-warn");
    return;
  }
  if (gs.defenseEnergy < cfg.cost) {
    hqWrite(`🔋 Недостаточно ресурса защиты (нужно ${cfg.cost}%).`, "l-warn");
    return;
  }
  gs.defenseEnergy -= cfg.cost;
  defenseCd[kind] = now + cfg.cd;

  if (kind === "firewall") {
    gs.firewallActive = true;
    hqWrite(`🛡 FIREWALL взведён: следующая команда хакера будет отбита.`, "l-ok");

  } else if (kind === "password") {
    gs.sshPassword = randomPassword();
    if (gs.foundPassword || gs.connected) {
      gs.foundPassword = false;
      gs.connected = false;
      gs.defensesHeld++;
      hqWrite(`🔄 Пароль root сменён. Подобранный пароль аннулирован, сессия разорвана.`, "l-ok");
      termWrite(`[!] Сервер разорвал сессию: администратор сменил пароль.`, "err");
    } else {
      hqWrite(`🔄 Профилактическая смена пароля root.`, "l-info");
    }

  } else if (kind === "honeypot") {
    gs.honeypotArmed = true;
    hqWrite(`🍯 Honeypot взведён: брутфорс по порту-ловушке даст двойную тревогу.`, "l-ok");

  } else if (kind === "decoy") {
    gs.decoyActive = true;
    hqWrite(`🎭 Декой-флаг подложен: приманка замаскирована под настоящий флаг.`, "l-ok");

  } else if (kind === "idps") {
    gs.idpsActive = true;
    hqWrite(`⚡ IDPS-анализ включён: любая ошибка хакера теперь +40% тревоги (15 сек).`, "l-ok");
    setTimeout(() => {
      if (!gs) return;
      gs.idpsActive = false;
      hqWrite(`⚡ IDPS-анализ завершён.`, "l-info");
      refreshHQ();
    }, 15000);

  } else if (kind === "calm") {
    gs.alertLevel = Math.max(0, gs.alertLevel - 20);
    hqWrite(`📉 Тревога снижена на 20% (срабатывание списано как ложное).`, "l-ok");
  }
  refreshHQ();
}

/* регенерация ресурса защиты: +2% в секунду */
setInterval(() => {
  if (!gs) return;
  if (gs.defenseEnergy < 100) {
    gs.defenseEnergy = Math.min(100, gs.defenseEnergy + 2);
    refreshHQ();
  }
}, 1000);

document.querySelectorAll(".defense button").forEach(btn => {
  btn.addEventListener("click", () => defenseAction(btn.dataset.def));
});

/* ---------- приветственная инструкция ---------- */
const intro = document.getElementById("introOverlay");
const introBtn = document.getElementById("introStart");
if (introBtn) introBtn.addEventListener("click", () => intro.classList.add("hidden"));
const helpBtn = document.getElementById("helpBtn");
if (helpBtn) helpBtn.addEventListener("click", () => intro.classList.remove("hidden"));

resetGame();
