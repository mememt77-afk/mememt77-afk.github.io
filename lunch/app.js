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
  var SPIN_MS = 3600;

  var params = new URLSearchParams(location.search);
  if (params.get("frame")) document.body.classList.add("frame");
  var speed = parseFloat(params.get("speed"));
  if (!isNaN(speed) && speed >= 0.5 && speed <= 4) SPIN_MS = Math.round(SPIN_MS * speed);

  var rot = 0;          // current rotation in degrees (grows, never reset backwards)
  var spinning = false;
  var current = MENUS[0];
  var toastTimer = 0;

  function track(name, params) {
    try { if (typeof gtag === "function") gtag("event", name, params || {}); } catch (e) {}
  }

  /* ---------- build wheel sectors ---------- */
  (function build() {
    var frag = document.createDocumentFragment();
    MENUS.forEach(function (m, i) {
      var a = i * SLICE + SLICE / 2;

      var sec = document.createElement("div");
      sec.className = "sec";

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
    });
    thumbs.appendChild(frag);
  })();

  /* ---------- spin ---------- */
  function spinTo(index) {
    if (spinning) return;
    spinning = true;
    spinBtn.disabled = true;

    resImg.src = "img/" + MENUS[index].key + ".jpg";   // warm the result photo during the spin

    var target = index * SLICE + SLICE / 2;            // sector centre in wheel coordinates
    var base = rot + 360 * 5;                          // five full turns
    var need = ((-target - base) % 360 + 360) % 360;
    var jitter = (Math.random() * 16 - 8);             // land inside the sector, not dead centre
    rot = base + need + jitter;

    if (REDUCE) {
      wheel.style.transitionDuration = "0ms";
    } else {
      wheel.style.transitionDuration = SPIN_MS + "ms";
    }
    wheel.style.transform = "rotate(" + rot + "deg)";

    track("spin", { count: N });

    window.setTimeout(function () {
      spinning = false;
      spinBtn.disabled = false;
      showResult(index);
    }, REDUCE ? 60 : SPIN_MS + 120);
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
  }

  /* shake the result photo only on very short screens */
  function fitShot() {
    var h = window.innerHeight;
    shot.classList.toggle("cut", h < 900);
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
    }, 120);
  });

  shareBtn.addEventListener("click", share);

  offerCard.addEventListener("click", function () {
    track("offer_click", { menu: current.name, offer: "coupang_goldbox" });
  });

  window.addEventListener("resize", fitShot);

  /* ---------- deep link helpers (for screenshots / sharing a result) ---------- */
  (function initFromQuery() {
    var q = params.get("menu");
    if (q) {
      var idx = MENUS.findIndex(function (m) { return m.key === q || m.name === q; });
      if (idx >= 0) {
        if (params.get("show") === "result") {
          rot = -(idx * SLICE + SLICE / 2);
          wheel.style.transitionDuration = "0ms";
          wheel.style.transform = "rotate(" + rot + "deg)";
          showResult(idx);
          return;
        }
        rot = -(idx * SLICE + SLICE / 2);
        wheel.style.transform = "rotate(" + rot + "deg)";
      }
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
      var want = step;
      spinTo(want);
      window.setTimeout(function () {
        var m = /rotate\(([-\d.]+)deg\)/.exec(wheel.style.transform) || [0, "0"];
        var r = parseFloat(m[1]);
        var atPointer = ((360 - ((r % 360) + 360) % 360) % 360);
        var sector = Math.floor(atPointer / SLICE) % N;
        log.push({ want: MENUS[want].name, shown: resName.textContent, sector: MENUS[sector].name, ok: MENUS[sector].name === resName.textContent });
        step++;
        backToWheel();
        window.setTimeout(run, 80);
      }, SPIN_MS + 200);
    })();
  }
})();
