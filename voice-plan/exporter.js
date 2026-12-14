/*! 보이스플랜 exporter.js — .ics · CSV · 구글 캘린더 링크 · 단톡방 브리핑 텍스트
 *  서버 없이 브라우저 안에서 문자열을 만든다. Node에서도 쓸 수 있다(테스트용).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VPX = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  var REMIND_LABEL = { 0: '없음', 10: '10분 전', 30: '30분 전', 60: '1시간 전', 120: '2시간 전' };
  var CRLF = '\r\n';

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dateLabel(ymd) {
    var p = (ymd || '').split('-');
    if (p.length !== 3) return ymd || '';
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return (+p[1]) + '월 ' + (+p[2]) + '일 (' + WEEK[d.getDay()] + ')';
  }
  function shortDate(ymd) {
    var p = (ymd || '').split('-');
    if (p.length !== 3) return ymd || '';
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return (+p[1]) + '/' + (+p[2]) + ' (' + WEEK[d.getDay()] + ')';
  }
  function stamp(d) {
    d = d || new Date();
    return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) + 'T' +
      pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + pad2(d.getUTCSeconds()) + 'Z';
  }
  function icsStamp(ymd, hhmm) {
    return String(ymd).replace(/-/g, '') + 'T' + String(hhmm || '00:00').replace(':', '') + '00';
  }
  function nextDay(ymd) {
    var p = ymd.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    d.setDate(d.getDate() + 1);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  // iCalendar 규격: 한 줄 75옥텟(UTF-8 바이트) 제한, 넘치면 다음 줄을 공백으로 시작
  function fold(line) {
    if (typeof TextEncoder === 'undefined') return line;
    var enc = new TextEncoder();
    if (enc.encode(line).length <= 74) return line;
    var out = [], cur = '', bytes = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      var b = enc.encode(ch).length;
      if (bytes + b > 73) {
        out.push(cur);
        cur = ' ' + ch;
        bytes = 1 + b;
      } else {
        cur += ch;
        bytes += b;
      }
    }
    out.push(cur);
    return out.join(CRLF);
  }

  function uidFor(ev) {
    var id = ev && ev.id ? String(ev.id).replace(/[^A-Za-z0-9\-]/g, '') : 'vp';
    return id + '@voiceplan.damoajob';
  }

  function eventBlock(ev, opt) {
    opt = opt || {};
    var L = [];
    var allDay = !ev.start;
    L.push('BEGIN:VEVENT');
    L.push('UID:' + (ev.uid || uidFor(ev)));
    L.push('DTSTAMP:' + (opt.dtstamp || stamp()));
    if (allDay) {
      L.push('DTSTART;VALUE=DATE:' + String(ev.date).replace(/-/g, ''));
      L.push('DTEND;VALUE=DATE:' + nextDay(ev.date).replace(/-/g, ''));
    } else {
      L.push('DTSTART;TZID=Asia/Seoul:' + icsStamp(ev.date, ev.start));
      L.push('DTEND;TZID=Asia/Seoul:' + icsStamp(ev.date, ev.end || ev.start));
    }
    L.push('SUMMARY:' + esc(ev.title || '일정'));
    if (ev.place) L.push('LOCATION:' + esc(ev.place));
    var desc = [];
    if (ev.tag) desc.push('구분: ' + ev.tag);
    if (ev.memo) desc.push(ev.memo);
    if (desc.length) L.push('DESCRIPTION:' + esc(desc.join('\n')));
    L.push('STATUS:' + (ev.done ? 'COMPLETED' : 'CONFIRMED'));
    if (!allDay && ev.remind > 0) {
      L.push('BEGIN:VALARM');
      L.push('ACTION:DISPLAY');
      L.push('DESCRIPTION:' + esc(ev.title || '일정'));
      L.push('TRIGGER:-PT' + (parseInt(ev.remind, 10) || 0) + 'M');
      L.push('END:VALARM');
    }
    L.push('END:VEVENT');
    return L.map(fold).join(CRLF);
  }

  function buildICS(events, opt) {
    opt = opt || {};
    var now = opt.dtstamp || stamp();
    var L = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//DAMOAJOB//VoicePlan//KO',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:' + esc(opt.calName || '보이스플랜'),
      'X-WR-TIMEZONE:Asia/Seoul',
      'BEGIN:VTIMEZONE',
      'TZID:Asia/Seoul',
      'BEGIN:STANDARD',
      'DTSTART:19700101T000000',
      'TZOFFSETFROM:+0900',
      'TZOFFSETTO:+0900',
      'TZNAME:KST',
      'END:STANDARD',
      'END:VTIMEZONE'
    ];
    for (var i = 0; i < events.length; i++) L.push(eventBlock(events[i], { dtstamp: now }));
    L.push('END:VCALENDAR');
    return L.map(function (x) { return x.indexOf('\r\n') >= 0 ? x : fold(x); }).join(CRLF) + CRLF;
  }

  function icsFile(events, opt) {
    var list = Array.isArray(events) ? events : [events];
    return buildICS(list, opt);
  }

  function icsName(events) {
    var list = Array.isArray(events) ? events : [events];
    if (list.length === 1) {
      var ev = list[0];
      var slug = (ev.title || '일정').replace(/[\\/:*?"<>|\s]+/g, '-').replace(/-+/g, '-').slice(0, 24);
      return '보이스플랜_' + ev.date.replace(/-/g, '') + '_' + (ev.start || '종일').replace(':', '') + '_' + slug + '.ics';
    }
    return '보이스플랜_일정_' + list.length + '건_' + (list[0] ? list[0].date.replace(/-/g, '') : '') + '.ics';
  }

  function gcalUrl(ev) {
    var base = 'https://calendar.google.com/calendar/render?action=TEMPLATE';
    var dates;
    if (ev.start) {
      dates = icsStamp(ev.date, ev.start) + '/' + icsStamp(ev.date, ev.end || ev.start);
    } else {
      dates = ev.date.replace(/-/g, '') + '/' + nextDay(ev.date).replace(/-/g, '');
    }
    var q = [
      'text=' + encodeURIComponent(ev.title || '일정'),
      'dates=' + dates,
      'ctz=Asia/Seoul'
    ];
    if (ev.place) q.push('location=' + encodeURIComponent(ev.place));
    var details = [ev.tag ? '구분: ' + ev.tag : '', ev.memo || ''].filter(Boolean).join('\n');
    if (details) q.push('details=' + encodeURIComponent(details));
    return base + '&' + q.join('&');
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function buildCSV(events) {
    var head = ['날짜', '요일', '시작', '종료', '제목', '장소', '태그', '알림', '완료', '메모'];
    var rows = [head.map(csvCell).join(',')];
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      var p = String(e.date).split('-');
      var dow = p.length === 3 ? WEEK[new Date(+p[0], +p[1] - 1, +p[2]).getDay()] : '';
      rows.push([e.date, dow, e.start || '', e.end || '', e.title, e.place || '',
        e.tag || '', REMIND_LABEL[e.remind] || '', e.done ? '완료' : '', e.memo || ''].map(csvCell).join(','));
    }
    return '\uFEFF' + rows.join(CRLF) + CRLF; // UTF-8 BOM — 엑셀에서 한글 안 깨짐
  }

  function csvName(events) {
    var n = Array.isArray(events) ? events.length : 1;
    return '보이스플랜_일정장부_' + n + '건.csv';
  }

  function buildBriefing(events, opt) {
    opt = opt || {};
    var list = (events || []).slice().sort(function (a, b) {
      return (a.date + (a.start || '')).localeCompare(b.date + (b.start || ''));
    });
    var head = '보이스플랜 · 일정 브리핑' + (opt.date ? ' (' + dateLabel(opt.date) + ')' : '');
    var lines = [head, ''];
    var cur = null;
    if (!list.length) {
      lines.push('정리된 일정이 없습니다.');
      return lines.join('\n');
    }
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.date !== cur) {
        if (cur) lines.push('');
        lines.push('■ ' + dateLabel(e.date));
        cur = e.date;
      }
      var time = e.start ? (e.start + (e.end ? '–' + e.end : '')) : '시간 미정';
      lines.push('· ' + time + '  ' + e.title);
      var sub = [];
      if (e.place) sub.push(e.place);
      if (e.tag) sub.push(e.tag);
      if (e.remind) sub.push('알림 ' + (REMIND_LABEL[e.remind] || e.remind + '분 전'));
      if (e.memo) sub.push(e.memo);
      if (sub.length) lines.push('   ' + sub.join(' · '));
    }
    return lines.join('\n');
  }

  function summary(events) {
    var today = new Date();
    var t = today.getFullYear() + '-' + pad2(today.getMonth() + 1) + '-' + pad2(today.getDate());
    var n = 0, done = 0, todayN = 0;
    for (var i = 0; i < events.length; i++) {
      n++;
      if (events[i].done) done++;
      if (events[i].date === t) todayN++;
    }
    return { total: n, done: done, today: todayN };
  }

  return {
    buildICS: buildICS,
    icsFile: icsFile,
    icsName: icsName,
    gcalUrl: gcalUrl,
    buildCSV: buildCSV,
    csvName: csvName,
    buildBriefing: buildBriefing,
    dateLabel: dateLabel,
    shortDate: shortDate,
    summary: summary,
    REMIND_LABEL: REMIND_LABEL,
    WEEK: WEEK
  };
});
