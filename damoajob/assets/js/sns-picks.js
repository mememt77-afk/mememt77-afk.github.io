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
})();
