(function () {
  "use strict";

  var MENUS = [
    { key: "kimchi",    name: "김치찌개",   desc: "얼큰한 게 당기는 날, 밥 두 공기 각" },
    { key: "jajang",    name: "짜장면",     desc: "춘장 향 솔솔, 단무지 하나면 완성" },
    { key: "jeyuk",     name: "제육볶음",   desc: "매콤달콤 불향 가득, 밥 위에 올리면 끝" },
    { key: "gukbap",    name: "돼지국밥",   desc: "뜨끈한 국물에 든든한 고기 한 점" },
    { key: "kalguksu",  name: "칼국수",     desc: "후루룩 넘어가는 두툼한 면, 국물까지 싹" },
    { key: "budae",     name: "부대찌개",   desc: "햄·라면·김치 다 넣고 끓인 국민 점심" },
    { key: "bibimbap",  name: "비빔밥",     desc: "노른자 터뜨려 비비면 채소 가득 한 그릇" },
    { key: "jjamppong", name: "짬뽕",       desc: "불맛 가득 해물 국물, 땀 흘리며 먹는 맛" },
    { key: "tonkatsu",  name: "돈까스",     desc: "바삭한 옷 안에 육즙 가득, 소스 듬뿍" },
    { key: "naengmyeon",name: "냉면",       desc: "시원한 국물에 새콤달콤, 입안이 확" },
    { key: "doenjang",  name: "된장찌개",   desc: "구수한 된장에 두부 한 조각, 속이 편한 한 끼" },
    { key: "sushi",     name: "초밥",       desc: "한 점에 밥과 생선, 가볍게 즐기는 점심" }
  ];

  var N = MENUS.length;
  var SLICE = 360 / N;

  var wheel = document.getElementById("wheel");
  var thumbs = document.getElementById("wheelThumbs");
  var winGlow = document.getElementById("winGlow");
  var pointer = document.querySelector(".pointer");
  var spinBtn = document.getElementById("spinBtn");
  var againBtn = document.getElementById("againBtn");
  var shareBtn = document.getElementById("shareBtn");
  var screenWheel = document.getElementById("screenWheel");
  var screenResult = document.getElementById("screenResult");
  var resImg = document.getElementById("resImg");
  var resName = document.getElementById("resName");
  var resDesc = document.getElementById("resDesc");
  var shot = document.querySelector(".shot");
  var toast = document.getElementById("toast");
  var offerCard = document.getElementById("offerCard");

  var REDUCE = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- spin timing ---------- */
  var SPIN_MS = 4500;   // 총 회전 시간 (감속 포함)
  var HOLD_MS = 850;    // 멈춘 뒤 당첨 칸을 눈으로 확인하는 정지 시간
  var TURNS = 7;        // 기본 회전 바퀴 수 (여기에 착지 보정이 더해진다)

  var params = new URLSearchParams(location.search);
  if (params.get("frame")) document.body.classList.add("frame");
  var speed = parseFloat(params.get("speed"));
  if (!isNaN(speed) && speed >= 0.5 && speed <= 4) {
    SPIN_MS = Math.round(SPIN_MS * speed);
    HOLD_MS = Math.round(HOLD_MS * Math.max(0.4, speed));
  }

  var rot = 0;          // current rotation in degrees
  var spinning = false;
  var current = MENUS[0];
  var toastTimer = 0;
  var secEls = [];

  function track(name, p) {
    try { if (typeof gtag === "function") gtag("event", name, p || {}); } catch (e) {}
  }

  /* ================= 감속 곡선 =================
     실제 룰렛처럼 "처음엔 확 돌고 마지막에 한 칸씩 기어가며 멈추는" 각속도 곡선.
     위 표는 시간(u)에 따른 상대 각속도(v)이고, 적분해서 회전 위치 곡선으로 쓴다.
     마지막 1.5초 동안 약 3~4칸만 지나가고, 마지막 한 칸은 0.3~0.8초에 걸쳐 넘어간다. */
  var KNOTS = [
    [0.00, 0.300], [0.04, 0.620], [0.10, 1.000], [0.20, 0.860],
    [0.32, 0.660], [0.45, 0.440], [0.56, 0.270], [0.64, 0.165],
    [0.72, 0.105], [0.80, 0.062], [0.88, 0.033], [0.94, 0.017], [1.00, 0.004]
  ];
  var STEPS = 1200;

  function vAt(u) {
    for (var i = 0; i < KNOTS.length - 1; i++) {
      if (u <= KNOTS[i + 1][0] || i === KNOTS.length - 2) {
        var u0 = KNOTS[i][0], v0 = KNOTS[i][1], u1 = KNOTS[i + 1][0], v1 = KNOTS[i + 1][1];
        var t = Math.min(1, (u - u0) / (u1 - u0 || 1));
        return v0 + (v1 - v0) * t;
      }
    }
    return 0;
  }

  var TABLE = (function () {
    var cum = new Array(STEPS + 1), acc = 0, prev = vAt(0), i, v;
    cum[0] = 0;
    for (i = 1; i <= STEPS; i++) {
      v = vAt(i / STEPS);
      acc += (prev + v) / 2 / STEPS;
      prev = v;
      cum[i] = acc;
    }
    for (i = 0; i <= STEPS; i++) cum[i] /= acc;
    return cum;
  })();

  function posAt(u) {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    var x = u * STEPS, i = Math.floor(x), f = x - i;
    return TABLE[i] + (TABLE[i + 1] - TABLE[i]) * f;
  }

  function sectorAt(deg) {
    var at = (360 - ((deg % 360) + 360) % 360) % 360;
    return Math.floor(at / SLICE) % N;
  }

  /* ---------- build wheel ---------- */
  (function build() {
    var frag = document.createDocumentFragment();
    MENUS.forEach(function (m, i) {
      var a = i * SLICE + SLICE / 2;

      var sec = document.createElement("div");
      sec.className = "sec";
      sec.setAttribute("data-i", i);

      var imgWrap = document.createElement("div");
      imgWrap.className = "sec-img";
      imgWrap.style.transform = "translate(-50%, -50%) rotate(" + a + "deg) translateY(-96px)";

      var img = document.createElement("img");
      img.src = "img/" + m.key + "-t.jpg";
      img.alt = "";
      img.width = 220;
      img.height = 220;
      img.loading = "eager";
      img.decoding = "async";
      imgWrap.appendChild(img);

      var label = document.createElement("span");
      label.className = "sec-name";
      label.textContent = m.name;
      label.style.transform = "translate(-50%, -50%) rotate(" + a + "deg) translateY(-133px) rotate(" + (-a) + "deg)";

      sec.appendChild(imgWrap);
      sec.appendChild(label);
      frag.appendChild(sec);
      secEls.push(sec);
    });
    thumbs.appendChild(frag);
  })();

  /* ---------- 포인터 틱 (칸 경계를 지날 때 톡톡) ---------- */
  var tickAngle = 0;

  function tick(degThisFrame) {
    var amp = Math.min(9, Math.max(2.4, Math.abs(degThisFrame) * 0.45));
    tickAngle = (tickAngle > 0 ? -1 : 1) * amp;
  }

  function pointerIdle() {
    tickAngle = 0;
    if (pointer) pointer.style.transform = "rotate(0deg)";
  }

  /* ---------- 당첨 칸 하이라이트 ---------- */
  function clearWin() {
    winGlow.style.opacity = "0";
    wheel.classList.remove("win");
    for (var i = 0; i < secEls.length; i++) secEls[i].classList.remove("win");
  }

  function markWin(index) {
    var a0 = index * SLICE, a1 = a0 + SLICE;
    winGlow.style.background = "conic-gradient(rgba(255,77,46,0) 0deg " + a0 + "deg," +
      "rgba(255,66,28,.34) " + a0 + "deg " + a1 + "deg," +
      "rgba(255,77,46,0) " + a1 + "deg 360deg)";
    winGlow.style.opacity = "1";
    wheel.classList.add("win");
    if (secEls[index]) secEls[index].classList.add("win");
    if (navigator.vibrate) { try { navigator.vibrate(26); } catch (e) {} }
  }

  /* ---------- spin ---------- */
  function spinTo(index) {
    if (spinning) return;
    spinning = true;
    spinBtn.disabled = true;
    clearWin();
    pointerIdle();

    resImg.src = "img/" + MENUS[index].key + ".jpg";   // warm the result photo during the spin

    var target = index * SLICE + SLICE / 2;            // sector centre in wheel coordinates
    var base = rot + 360 * TURNS;
    var need = ((-target - base) % 360 + 360) % 360;
    var jitter = (Math.random() * 10 - 5);             // land inside the sector, not dead centre
    var from = rot;
    var to = base + need + jitter;
    rot = to;

    track("spin", { count: N });

    if (REDUCE) {
      wheel.style.transform = "rotate(" + to + "deg)";
      land(index, 220);
      return;
    }

    var t0 = 0, lastSec = sectorAt(from), lastDeg = from;

    function frame(now) {
      if (!t0) t0 = now;
      var u = (now - t0) / SPIN_MS;
      if (u > 1) u = 1;

      var deg = from + (to - from) * posAt(u);
      wheel.style.transform = "rotate(" + deg + "deg)";

      var sec = sectorAt(deg);
      if (sec !== lastSec) {
        tick(deg - lastDeg);
        lastSec = sec;
      }
      lastDeg = deg;

      /* 틱 반동은 매 프레임 스프링처럼 되돌아온다 */
      tickAngle *= 0.72;
      if (Math.abs(tickAngle) < 0.05) tickAngle = 0;
      if (pointer) pointer.style.transform = "rotate(" + tickAngle.toFixed(2) + "deg)";

      if (u < 1) {
        requestAnimationFrame(frame);
      } else {
        wheel.style.transform = "rotate(" + to + "deg)";
        pointerIdle();
        land(index, HOLD_MS);
      }
    }

    requestAnimationFrame(frame);
  }

  /* 멈춘 뒤 당첨 칸을 잠깐 보여 주고 결과 화면으로 */
  function land(index, hold) {
    markWin(index);
    window.setTimeout(function () {
      spinning = false;
      spinBtn.disabled = false;
      showResult(index);
    }, hold);
  }

  function showResult(index) {
    current = MENUS[index];
    resImg.src = "img/" + current.key + ".jpg";
    resImg.alt = current.name + " 사진";
    resName.textContent = current.name;
    resDesc.textContent = current.desc;

    screenWheel.classList.remove("is-on");
    screenResult.classList.add("is-on");
    document.body.classList.add("result-mode");
    fitShot();

    track("result", { menu: current.name, index: index });
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function backToWheel() {
    screenResult.classList.remove("is-on");
    screenWheel.classList.add("is-on");
    document.body.classList.remove("result-mode");
    clearWin();
    pointerIdle();
  }

  /* shake the result photo only on very short screens */
  function fitShot() {
    shot.classList.toggle("cut", window.innerHeight < 900);
  }

  /* ---------- share ---------- */
  function share() {
    var text = "오늘 점심은 " + current.name + "! " + current.desc;
    var url = location.origin + location.pathname;
    var payload = { title: "점심 메뉴 룰렛", text: text, url: url };

    if (navigator.share) {
      navigator.share(payload).then(function () {
        track("share", { menu: current.name, method: "web_share" });
      }).catch(function () {
        copyText(text + " " + url, "share", "copy");
      });
      return;
    }
    copyText(text + " " + url, "share", "copy");
  }

  function copyText(str, ev, method) {
    var done = function () {
      track(ev, { menu: current.name, method: method });
      showToast("결과를 복사했어요. 붙여넣기만 하면 끝!");
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(str).then(done, function () { showToast(str); });
    } else {
      showToast(str);
    }
  }

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("on");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.classList.remove("on"); }, 2200);
  }

  /* ---------- wire up ---------- */
  spinBtn.addEventListener("click", function () {
    spinTo(Math.floor(Math.random() * N));
  });

  againBtn.addEventListener("click", function () {
    backToWheel();
    window.setTimeout(function () {
      spinTo(Math.floor(Math.random() * N));
    }, 140);
  });

  shareBtn.addEventListener("click", share);

  offerCard.addEventListener("click", function () {
    track("offer_click", { menu: current.name, offer: "coupang_lunchbox" });
  });

  window.addEventListener("resize", fitShot);

  /* ---------- deep link helpers (for screenshots / sharing a result) ---------- */
  (function initFromQuery() {
    var q = params.get("menu");
    if (!q) return;
    var idx = MENUS.findIndex(function (m) { return m.key === q || m.name === q; });
    if (idx < 0) return;

    rot = -(idx * SLICE + SLICE / 2);
    wheel.style.transform = "rotate(" + rot + "deg)";

    if (params.get("show") === "result") {
      markWin(idx);
      showResult(idx);
    }
  })();

  /* ---------- 자체 점검: ?selftest=1 이면 12칸을 순서대로 돌려 결과와 포인터가 맞는지 확인 ---------- */
  if (params.get("selftest")) {
    var log = [];
    var step = 0;
    (function run() {
      if (step >= N) {
        document.title = "SELFTEST " + JSON.stringify(log);
        console.log("SELFTEST", JSON.stringify(log));
        return;
      }
      spinTo(step);
      window.setTimeout(function () {
        var m = /rotate\(([-\d.]+)deg\)/.exec(wheel.style.transform) || [0, "0"];
        var r = parseFloat(m[1]);
        var atPointer = ((360 - ((r % 360) + 360) % 360) % 360);
        var sector = Math.floor(atPointer / SLICE) % N;
        log.push({
          want: MENUS[step].name,
          shown: resName.textContent,
          sector: MENUS[sector].name,
          ok: MENUS[sector].name === resName.textContent
        });
        step++;
        backToWheel();
        window.setTimeout(run, 160);
      }, SPIN_MS + HOLD_MS + 260);
    })();
  }
})();
