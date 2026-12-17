/* 다모아잡 쇼룸 — 쿠파SNS 「쿠팡 제휴 상품 링크 모음」
   상품 링크 복사(원탭)와 묶음 전체 복사만 담당한다. 목록 자체는 index.html에 미리 그려 둔다. */
(function () {
  var toast = null;
  var hideTimer = 0;
  var resetTimers = new WeakMap();

  function showToast(msg) {
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "cp-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    /* 두 번 연속 복사해도 애니메이션이 다시 보이게 */
    requestAnimationFrame(function () {
      toast.classList.add("is-on");
    });
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      toast.classList.remove("is-on");
    }, 1800);
  }

  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () {
        if (legacyCopy(text)) return true;
        throw new Error("copy failed");
      });
    }
    return new Promise(function (resolve, reject) {
      if (legacyCopy(text)) resolve(true);
      else reject(new Error("copy failed"));
    });
  }

  function flashDone(btn, label) {
    var original = label || btn.getAttribute("data-label") || btn.textContent;
    btn.setAttribute("data-label", original);
    btn.textContent = "복사됨";
    btn.classList.add("is-done");
    clearTimeout(resetTimers.get(btn));
    resetTimers.set(
      btn,
      setTimeout(function () {
        btn.classList.remove("is-done");
        btn.textContent = original;
      }, 1600)
    );
  }

  document.addEventListener("click", function (e) {
    var target = e.target;
    if (!target || !target.closest) return;

    var one = target.closest(".cp-copy");
    if (one) {
      var url = one.getAttribute("data-copy") || "";
      var no = one.getAttribute("data-item") || "";
      copyText(url)
        .then(function () {
          flashDone(one);
          showToast(/^\d+$/.test(no) ? "링크 복사됨 · No." + no : "링크 복사됨");
        })
        .catch(function () {
          showToast("복사가 안 됐어요. 「링크 열기」로 여세요");
        });
      return;
    }

    var all = target.closest("[data-copy-all]");
    if (all) {
      var group = all.closest(".cp-group");
      if (!group) return;
      var urls = Array.prototype.map.call(
        group.querySelectorAll(".cp-copy"),
        function (btn) {
          return btn.getAttribute("data-copy");
        }
      ).filter(Boolean);
      copyText(urls.join("\n"))
        .then(function () {
          flashDone(all);
          showToast(urls.length + "개 링크 복사됨 — 인스타·페북에 붙여 넣으세요");
        })
        .catch(function () {
          showToast("복사가 안 됐어요. 「링크 열기」로 하나씩 여세요");
        });
    }
  });

  /* 상품이 20개를 넘는 묶음(.cp-group)은 20개씩 끊어 숫자 페이지(1·2·3…)로 넘긴다.
     목록은 index.html에 정적으로 그려져 있고, 여기서는 보이는 줄만 바꿔 끼운다. */
  var PAGE_SIZE = 20;

  function scrollGroupToTop(group) {
    var header = document.querySelector(".sh-header");
    var offset = (header ? header.getBoundingClientRect().height : 0) + 8;
    var top = group.getBoundingClientRect().top + window.pageYOffset - offset;
    window.scrollTo({ top: top < 0 ? 0 : top, behavior: "smooth" });
  }

  function setupPager(group) {
    var list = group.querySelector(".cp-list");
    if (!list || list.getAttribute("data-cp-paged") === "1") return;
    var rows = Array.prototype.slice.call(list.children).filter(function (el) {
      return el.classList && el.classList.contains("cp-row");
    });
    if (rows.length <= PAGE_SIZE) return;
    list.setAttribute("data-cp-paged", "1");

    var pageCount = Math.ceil(rows.length / PAGE_SIZE);
    var pager = document.createElement("nav");
    pager.className = "cp-pager";
    pager.setAttribute("aria-label", "상품 목록 페이지 (" + rows.length + "개, 20개씩)");

    var btnWrap = document.createElement("span");
    btnWrap.className = "cp-pager-btns";
    var info = document.createElement("span");
    info.className = "cp-pager-info";
    var buttons = [];

    function show(page) {
      var start = (page - 1) * PAGE_SIZE;
      var end = Math.min(start + PAGE_SIZE, rows.length);
      rows.forEach(function (row, i) {
        if (i >= start && i < end) row.removeAttribute("hidden");
        else row.setAttribute("hidden", "");
      });
      buttons.forEach(function (b, i) {
        if (i + 1 === page) b.setAttribute("aria-current", "page");
        else b.removeAttribute("aria-current");
      });
      info.textContent = (start + 1) + "–" + end + " / " + rows.length + "개";
      group.setAttribute("data-cp-page", String(page));
    }

    for (var i = 1; i <= pageCount; i++) {
      (function (page) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "cp-page";
        b.textContent = String(page);
        b.setAttribute(
          "aria-label",
          page + "페이지 (" + ((page - 1) * PAGE_SIZE + 1) + "~" + Math.min(page * PAGE_SIZE, rows.length) + "번째 상품)"
        );
        b.addEventListener("click", function () {
          var groupTop = group.getBoundingClientRect().top;
          show(page);
          if (groupTop < 0) scrollGroupToTop(group);
        });
        buttons.push(b);
        btnWrap.appendChild(b);
      })(i);
    }

    pager.appendChild(btnWrap);
    pager.appendChild(info);
    list.parentNode.insertBefore(pager, list.nextSibling);
    show(1);
  }

  function setupPagers() {
    Array.prototype.forEach.call(document.querySelectorAll(".cp-group"), setupPager);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setupPagers);
  } else {
    setupPagers();
  }
})();
