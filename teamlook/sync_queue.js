// TEAMLOOK SPORTS — v2.5.2 LiveSyncQueue (동기화 중계 큐)
//
// 농구·배구처럼 득점이 빨리 쏟아지는 종목에서 15초 폴링(또는 고속 시뮬레이션)으로
// 득점·이벤트 2~4건이 한꺼번에(burst) 도착해도 점수가 한 번에 훅 뛰지 않도록,
// 큐에 쌓아 두고 한 건씩 꺼내며 같은 프레임에
//   ① 상단 스코어보드 점수 ② 구간별 점수표·통계 표 ③ 경기판 애니메이션 ④ AI 중계 한 줄
// 을 함께 갱신하도록 간격을 조율하는 순수 스케줄러 모듈.
//
// 외부(API-Sports 등) 실시간 피드 연동 시에도
//   sim.sync.enqueue(events)   ← 한 줄만 호출하면 그대로 동작한다.
//
// 종목별 기본 간격
//   · 농구·배구 : 2.0초 (적체 3건 이하) → 4건 이상 밀리면 1.0초 자동 가속
//   · 축구·야구 : 0.7초 (핵심 득점 이벤트는 0.15초 — 즉시~1.2초 범위)
//   · 탭이 숨겨졌거나 6건 이상 적체되면 애니메이션 대기 없이 마지막 최신 상태로 스냅

export const SYNC_VERSION = '2.8.1';

export const SYNC_RULES = Object.freeze({
  basketball: Object.freeze({ base: 2000, fast: 1000, fastAt: 4, snapAt: 6, keyDelay: null }),
  volleyball: Object.freeze({ base: 2000, fast: 1000, fastAt: 4, snapAt: 6, keyDelay: null }),
  football: Object.freeze({ base: 700, fast: 350, fastAt: 4, snapAt: 6, keyDelay: 150 }),
  baseball: Object.freeze({ base: 700, fast: 350, fastAt: 4, snapAt: 6, keyDelay: 150 }),
});

export function syncRuleFor(sport) {
  return SYNC_RULES[sport] || SYNC_RULES.football;
}

export class LiveSyncQueue {
  /**
   * @param {object} opts
   * @param {string} [opts.sport]           clockType: football | basketball | volleyball | baseball
   * @param {(payload:any, meta:{batch:boolean,key:boolean})=>void} opts.apply  항목 1건 반영
   * @param {(state:object)=>void} [opts.onState]      대기 수/가속 상태 변화 알림
   * @param {(reason:string,count:number)=>void} [opts.onBatchEnd] 스냅(묶음 반영) 종료 알림
   * @param {()=>number} [opts.now]
   * @param {()=>boolean} [opts.isHidden]   탭 숨김 여부
   * @param {(fn:Function,ms:number)=>any} [opts.setTimer]
   * @param {(id:any)=>void} [opts.clearTimer]
   */
  constructor(opts = {}) {
    this.sport = opts.sport || 'football';
    this.rule = syncRuleFor(this.sport);
    this.apply = typeof opts.apply === 'function' ? opts.apply : () => {};
    this.onState = typeof opts.onState === 'function' ? opts.onState : () => {};
    this.onBatchEnd = typeof opts.onBatchEnd === 'function' ? opts.onBatchEnd : () => {};
    this.now = typeof opts.now === 'function' ? opts.now : () => Date.now();
    this.isHidden =
      typeof opts.isHidden === 'function'
        ? opts.isHidden
        : () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
    this.setTimer = typeof opts.setTimer === 'function' ? opts.setTimer : (fn, ms) => setTimeout(fn, ms);
    this.clearTimer = typeof opts.clearTimer === 'function' ? opts.clearTimer : (id) => clearTimeout(id);

    this.items = [];
    this.timer = 0;
    this.dead = false;
    this.applied = 0;
    this.snapped = 0;
    this.accelerated = 0;
    this.lastInterval = null;
    this.lastReason = '';
    this.log = [];
  }

  pending() {
    return this.items.length;
  }

  _trace(entry) {
    this.log.push({ at: this.now(), ...entry });
    if (this.log.length > 60) this.log.splice(0, this.log.length - 60);
  }

  /** 다음 항목까지 기다릴 간격(ms). pendingAfter = 지금 막 한 건을 꺼낸 뒤 남은 대기 수 */
  intervalFor(nextItem, pendingAfter) {
    const r = this.rule;
    if (r.keyDelay != null && nextItem && nextItem.key) {
      this.lastReason = 'key';
      return r.keyDelay;
    }
    if (pendingAfter >= r.fastAt) {
      this.accelerated += 1;
      this.lastReason = 'fast';
      return r.fast;
    }
    this.lastReason = 'base';
    return r.base;
  }

  /**
   * 이벤트(또는 시뮬레이션 항목) 배열을 한 번에 투입한다.
   *  · 큐가 비어 있으면 첫 항목 1건만 같은 프레임에 즉시 반영하고, 나머지는 간격을 두고 꺼낸다.
   *  · 탭이 숨김 상태이거나 적체가 snapAt(6건) 이상이면 대기 없이 최신 상태로 스냅한다.
   * @returns {number} 투입한 건수
   */
  enqueue(payloads, opts = {}) {
    if (this.dead) return 0;
    const list = Array.isArray(payloads) ? payloads : [payloads];
    if (!list.length) return 0;
    for (const p of list) {
      const key = !!(opts.key || (p && p.key));
      this.items.push({ payload: p, key, enqueuedAt: this.now() });
    }
    this._trace({ kind: 'enqueue', count: list.length, pending: this.items.length });

    if (this.isHidden()) {
      this.snap('hidden');
      return list.length;
    }
    if (this.items.length >= this.rule.snapAt) {
      this.snap('backlog');
      return list.length;
    }
    if (!this.timer) {
      // 큐가 비어 있었다 → 첫 건은 지금 이 프레임에 바로 반영
      this.popOne();
    } else {
      this.onState(this._state('enqueue'));
    }
    return list.length;
  }

  popOne() {
    this.timer = 0;
    if (this.dead || !this.items.length) return;
    const cur = this.items.shift();
    try {
      this.apply(cur.payload, { batch: false, key: cur.key });
    } catch (err) {
      /* 반영 중 오류가 나도 큐가 멈추지 않게 한다 */
    }
    this.applied += 1;
    this._trace({ kind: 'apply', pending: this.items.length, waited: this.now() - cur.enqueuedAt });
    if (this.dead) return;

    if (!this.items.length) {
      this.lastInterval = null;
      this.onState(this._state('idle'));
      return;
    }
    if (this.items.length >= this.rule.snapAt) {
      this.snap('backlog');
      return;
    }
    const next = this.items[0];
    const delay = this.intervalFor(next, this.items.length);
    this.lastInterval = delay;
    this._trace({ kind: 'schedule', delay, reason: this.lastReason, pending: this.items.length });
    this.onState(this._state('scheduled'));
    this.timer = this.setTimer(() => this.popOne(), delay);
  }

  /** 대기 중인 항목을 애니메이션 없이 한꺼번에 반영하고 최신 상태로 맞춘다 (탭 복귀·과적체 가드) */
  snap(reason = 'snap') {
    this.cancelTimer();
    const n = this.items.length;
    if (!n) {
      this.onState(this._state(reason));
      return 0;
    }
    const pendingItems = this.items;
    this.items = [];
    for (const cur of pendingItems) {
      try {
        this.apply(cur.payload, { batch: true, key: cur.key });
      } catch (err) {
        /* ignore */
      }
      this.applied += 1;
    }
    this.snapped += n;
    this.lastInterval = null;
    this.lastReason = reason;
    this._trace({ kind: 'snap', reason, count: n });
    try {
      this.onBatchEnd(reason, n);
    } catch (err) {
      /* ignore */
    }
    this.onState(this._state(reason));
    return n;
  }

  cancelTimer() {
    if (this.timer) {
      this.clearTimer(this.timer);
      this.timer = 0;
    }
  }

  /** 대기 항목만 버린다 (타이머 취소) */
  clear() {
    this.cancelTimer();
    this.items = [];
    this.onState(this._state('clear'));
  }

  /** 시뮬레이션 리셋 등으로 수명이 끝났을 때 */
  destroy() {
    this.dead = true;
    this.cancelTimer();
    this.items = [];
  }

  _state(reason) {
    return {
      pending: this.items.length,
      reason,
      applied: this.applied,
      snapped: this.snapped,
      accelerated: this.accelerated,
      lastInterval: this.lastInterval,
      lastReason: this.lastReason,
    };
  }

  stats() {
    return {
      version: SYNC_VERSION,
      sport: this.sport,
      rule: { ...this.rule },
      pending: this.items.length,
      applied: this.applied,
      snapped: this.snapped,
      accelerated: this.accelerated,
      lastInterval: this.lastInterval,
      lastReason: this.lastReason,
      scheduled: !!this.timer,
      timers: this.log.filter((e) => e.kind === 'apply').map((e) => e.at),
      log: this.log.slice(-24),
    };
  }
}
