# -*- coding: utf-8 -*-
"""선수명 한글화 — player_ko.json 사전(주요 선수 전체 이름·흔한 이름) 우선 + 영어→한글 음차 규칙 엔진 폴백.
   · teamlook_sync.py 와 Worker(worker.template.js)가 같은 사전(player_ko.json)을 공유한다.
   · 영문 선수명이 문자 중계에 그대로 남지 않도록 알파벳 이름은 반드시 한글로 변환한다.
"""
import json
import os
import re
import unicodedata


CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'
JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']
CHO_I = {c: i for i, c in enumerate(CHO)}
JUNG_I = {c: i for i, c in enumerate(JUNG)}
JONG_I = {c: i for i, c in enumerate(JONG)}


def syl(cho, jung, jong=''):
    return chr(0xAC00 + (CHO_I[cho] * 21 + JUNG_I[jung]) * 28 + JONG_I[jong])


ACCENT_MAP = {
    'á': 'a', 'à': 'a', 'â': 'a', 'ä': 'a', 'ã': 'a', 'å': 'a', 'ā': 'a',
    'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e', 'ē': 'e',
    'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i', 'ī': 'i',
    'ó': 'o', 'ò': 'o', 'ô': 'o', 'ö': 'o', 'õ': 'o', 'ō': 'o', 'ø': 'o',
    'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u', 'ū': 'u',
    'ñ': 'n', 'ç': 'c', 'ý': 'y', 'ÿ': 'y', 'ß': 'ss', 'æ': 'ae', 'œ': 'oe',
    'ł': 'l', 'đ': 'd', 'š': 's', 'ž': 'z', 'č': 'c', 'ć': 'c', 'ń': 'n',
    'ś': 's', 'ź': 'z', 'ż': 'z', 'ğ': 'g', 'ı': 'i', 'ş': 's', 'ț': 't',
    'ă': 'a', 'ą': 'a', 'ę': 'e', 'ě': 'e', 'ř': 'r', 'ů': 'u', 'ő': 'o', 'ű': 'u',
    'ð': 'd', 'þ': 'th', 'ĺ': 'l', 'ľ': 'l', 'ť': 't', 'ď': 'd', 'ň': 'n',
    'ș': 's', 'ō': 'o',
}


def strip_accents(s):
    out = []
    for ch in s:
        low = ch.lower()
        if low in ACCENT_MAP:
            rep = ACCENT_MAP[low]
            out.append(rep.upper() if ch.isupper() and len(rep) == 1 else rep)
            continue
        d = unicodedata.normalize('NFKD', ch)
        d = ''.join(c for c in d if not unicodedata.combining(c))
        out.append(d)
    return ''.join(out)


PARTICLES = {
    'van': '판', 'den': '덴', 'der': '데르', 'de': '드', 'le': '르', 'la': '라', 'di': '디',
    'da': '다', 'do': '두', 'dos': '두스', 'das': '다스', 'del': '델', 'della': '델라',
    'von': '폰', 'bin': '빈', 'al': '알', 'el': '엘', 'ten': '텐', 'ter': '터', 'du': '뒤',
    'mac': '맥', 'mc': '맥',
}
WORD_OVERRIDES = {
    'jr': '주니어', 'sr': '시니어', 'ii': '2세', 'iii': '3세',
    'thomas': '토마스', 'thompson': '톰프슨', 'thomson': '톰슨', 'matthew': '매슈',
    'ryan': '라이언', 'byron': '바이런', 'tyson': '타이슨', 'kyle': '카일',
}

# 어말 접미 규칙: (정규식, 한글) — 긴 것부터 (묵음 e 가 없는 경우에만)
SUFFIX_RULES = [
    (r'ington$', '잉턴'), (r'borough$', '버러'), (r'burgh$', '버러'), (r'stone$', '스톤'),
    (r'ston$', '스턴'), (r'ford$', '퍼드'), (r'berg$', '버그'), (r'son$', '슨'), (r'ton$', '턴'),
    (r'mann$', '만'), (r'man$', '먼'), (r'ham$', '햄'), (r'land$', '랜드'), (r'wood$', '우드'),
    (r'field$', '필드'), (r'ley$', '리'), (r'ney$', '니'), (r'dge$', '지'),
    (r'ce$', '스'), (r'se$', '스'), (r'ze$', '즈'), (r'ne$', '네'), (r'le$', '르'),
    (r'que$', '크'), (r'gue$', '그'), (r'ge$', '지'),
]

VOWELS = 'aeiou'
VOWY = 'aeiouy'
CODABLE = 'bdgklmnp'
FINAL_EPEN = 'dtszv'  # 어말에서 받침 대신 '드/트/스/즈/브' 로


def _vow(rem, had_final_e, is_end, is_start, prev_ch):
    """rem: 현재 위치부터의 소문자 문자열. 반환 (모음 jamo 문자열, 소비 길이)."""
    def L(n):
        return len(rem) == n or (len(rem) == n + 1 and rem[n] == '')  # noqa

    if rem.startswith('eau'):
        return 'ㅗ', 3
    if rem.startswith('igh'):
        return 'ㅏㅣ', 3
    if rem.startswith('air'):
        return 'ㅔㅓ', 3
    if rem.startswith('ear') or rem.startswith('eer'):
        return 'ㅣㅓ', 3
    if rem.startswith('our'):
        return 'ㅏㅓ', 3
    if rem.startswith('oor'):
        return 'ㅜㅓ', 3
    if rem.startswith('ou'):
        return 'ㅏㅜ', 2
    if rem.startswith('ey') and len(rem) == 2 and not is_start:
        return 'ㅣ', 2
    if rem.startswith('ai') or rem.startswith('ay') or rem.startswith('ei') or rem.startswith('ey'):
        return 'ㅔㅣ', 2
    if rem.startswith('ea') or rem.startswith('ee') or rem.startswith('ie'):
        return 'ㅣ', 2
    if rem.startswith('oo'):
        return 'ㅜ', 2
    if rem.startswith('oa') or rem.startswith('oe') or rem.startswith('ow'):
        return 'ㅗ', 2
    if rem.startswith('oy') or rem.startswith('oi'):
        return 'ㅗㅣ', 2
    if rem.startswith('au') or rem.startswith('aw'):
        return 'ㅗ', 2
    if rem.startswith('ew'):
        return 'ㅠ', 2
    if rem.startswith('ue'):
        return 'ㅜ', 2
    if rem.startswith('ui'):
        return 'ㅜㅣ', 2

    c = rem[0]
    nxt = rem[1] if len(rem) > 1 else ''
    nxt2 = rem[2] if len(rem) > 2 else ''
    # y 로 시작하는 결합은 어두에서만 (Yann 얀 · Yehor 예호르)
    if is_start and rem.startswith(('ya', 'ye', 'yo', 'yu')):
        return {'ya': 'ㅑ', 'ye': 'ㅖ', 'yo': 'ㅛ', 'yu': 'ㅠ'}[rem[:2]], 2
    # silent-e 장음: 모음 + 자음 하나 + 끝
    long_e = had_final_e and len(rem) == 2 and nxt not in VOWELS

    nxt_v = bool(nxt) and nxt in VOWELS
    nxt2_v = bool(nxt2) and nxt2 in VOWELS
    if c == 'a':
        if nxt == 'r' and nxt2 == 'y':
            return 'ㅐ', 1
        if nxt == 'r' and not nxt2_v:
            return 'ㅏ', 1
        if long_e:
            return 'ㅔㅣ', 1
        if not nxt or nxt_v or (not nxt_v and nxt2_v):
            return 'ㅏ', 1
        return 'ㅐ', 1
    if c == 'e':
        if long_e:
            return 'ㅣ', 1
        if nxt == 'r' and not nxt2_v:
            return 'ㅓ', 1
        return 'ㅔ', 1
    if c == 'i':
        if long_e:
            return 'ㅏㅣ', 1
        return 'ㅣ', 1
    if c == 'o':
        if long_e:
            return 'ㅗ', 1
        return 'ㅗ', 1
    if c == 'u':
        if long_e:
            return ('ㅜ' if prev_ch in 'lrj' else 'ㅠ'), 1
        if nxt_v or not nxt or (not nxt_v and nxt2_v):
            return 'ㅜ', 1
        return 'ㅓ', 1
    if c == 'y':
        if is_start:
            return 'ㅣ', 1
        if long_e or nxt_v:
            return 'ㅏㅣ', 1
        return 'ㅣ', 1
    return None, 0


def en_word_ko(word):
    w = strip_accents(word).lower()
    w = re.sub(r"[^a-z]", '', w)
    if not w:
        return ''
    if w in WORD_OVERRIDES:
        return WORD_OVERRIDES[w]
    if w in PARTICLES:
        return PARTICLES[w]
    if len(w) == 1:
        alpha = {'a': '에이', 'b': '비', 'c': '시', 'd': '디', 'e': '이', 'f': '에프', 'g': '지', 'h': '에이치',
                 'i': '아이', 'j': '제이', 'k': '케이', 'l': '엘', 'm': '엠', 'n': '엔', 'o': '오', 'p': '피',
                 'q': '큐', 'r': '알', 's': '에스', 't': '티', 'u': '유', 'v': '브이', 'w': '더블유', 'x': '엑스',
                 'y': '와이', 'z': '제트'}
        return alpha.get(w, w)

    had_final_e = len(w) > 3 and w.endswith('e') and w[-2] not in VOWELS and w[-3] != 'e' and not w.endswith(('le', 'ee', 'ye'))
    suffix_ko = ''
    if had_final_e:
        w = w[:-1]
        # ce → s (Rice → 라이스)
        if w.endswith('c'):
            w = w[:-1] + 's'
    else:
        for pat, ko in SUFFIX_RULES:
            if re.search(pat, w) and len(w) > len(pat) + 1:
                w = re.sub(pat, '', w)
                suffix_ko = ko
                break
    body = re.sub(r'([b-df-hj-np-tv-z])\1', r'\1', w)
    if body.startswith('gh'):
        body = 'g' + body[2:]
    else:
        body = body.replace('gh', '')
    # 'qu' 의 u 는 모음으로 쓰지 않는다: qua → 콰
    n = len(body)
    res = []
    i = 0
    while i < n:
        ch = body[i]
        prev_ch = body[i - 1] if i > 0 else ''
        # ── 초성 ──
        cho = None
        cons_len = 0
        if ch in VOWELS or ch == 'y':
            cho = 'ㅇ'
        elif body.startswith('sch', i):
            cho, cons_len = 'ㅅ', 3
        elif body.startswith('sh', i):
            cho, cons_len = 'ㅅ', 2
        elif body.startswith('chr', i):
            cho, cons_len = 'ㅋ', 2
        elif body.startswith('ch', i):
            cho, cons_len = 'ㅊ', 2
        elif body.startswith('th', i):
            cho, cons_len = 'ㅅ', 2
        elif body.startswith('ph', i):
            cho, cons_len = 'ㅍ', 2
        elif body.startswith('wh', i):
            cho, cons_len = 'ㅎ', 2
        elif body.startswith('ck', i):
            cho, cons_len = 'ㅋ', 2
        elif body.startswith('kn', i):
            cho, cons_len = 'ㄴ', 1
        elif body.startswith('gn', i):
            cho, cons_len = 'ㄴ', 1
        elif body.startswith('wr', i):
            cho, cons_len = 'ㄹ', 1
        elif body.startswith('qu', i):
            cho, cons_len = 'ㅋ', 1
        elif body.startswith('q', i):
            cho, cons_len = 'ㅋ', 1
        elif body.startswith('rh', i):
            cho, cons_len = 'ㄹ', 1
        elif ch == 'c':
            cho, cons_len = ('ㅅ' if i + 1 < n and body[i + 1] in 'eiy' else 'ㅋ'), 1
        elif ch == 'g':
            cho, cons_len = ('ㅈ' if i + 1 < n and body[i + 1] in 'eiy' else 'ㄱ'), 1
        elif ch == 'x':
            cho, cons_len = 'ㅅ', 1
        elif ch in 'bdfhjklmnprstvz':
            cho, cons_len = {'b': 'ㅂ', 'd': 'ㄷ', 'f': 'ㅍ', 'h': 'ㅎ', 'j': 'ㅈ', 'k': 'ㅋ', 'l': 'ㄹ', 'm': 'ㅁ',
                             'n': 'ㄴ', 'p': 'ㅍ', 'r': 'ㄹ', 's': 'ㅅ', 't': 'ㅌ', 'v': 'ㅂ', 'z': 'ㅈ'}[ch], 1
        elif ch == 'w':
            # w + 모음 → 합성 모음(ㅘ/ㅝ/ㅟ/ㅞ)
            if body.startswith(('wa', 'we', 'wi', 'wo'), i):
                jung = {'wa': 'ㅘ', 'we': 'ㅞ', 'wi': 'ㅟ', 'wo': 'ㅝ'}[body[i:i + 2]]
                i += 2
                jong = ''
                if i < n and body[i] not in VOWELS:
                    jong, i = _coda(body, i, n)
                res.append(syl('ㅇ', jung, jong))
                continue
            cho, cons_len = 'ㅇ', 1
        else:
            cho, cons_len = '', 1
        i += cons_len

        # ── 모음 ──
        rem = body[i:]
        if not rem:
            if cho:
                res.append(syl(cho, 'ㅡ', ''))
            break
        jung, vlen = _vow(rem, had_final_e, (i + 1 == n), i == 0, prev_ch)
        if jung is None:
            if cho:
                ep = 'ㅣ' if (cho == 'ㅅ' and body.startswith('sh', i - cons_len)) else 'ㅡ'
                res.append(syl(cho, ep, ''))
            continue
        i += vlen
        if not cho:
            cho = 'ㅇ'

        # ── 종성 ──
        jong = ''
        if i < n and body[i] not in VOWY:
            jong, i = _coda(body, i, n)
            if jong == '__X__':
                # x: 받침 ㄱ + 스
                if len(jung) == 1:
                    res.append(syl(cho, jung, 'ㄱ'))
                else:
                    res.append(syl(cho, jung[0]))
                    res.append(syl('ㅇ', jung[-1], 'ㄱ'))
                res.append('스')
                continue
        if len(jung) == 1:
            res.append(syl(cho, jung, jong))
        else:
            res.append(syl(cho, jung[0]))
            for k in range(1, len(jung)):
                if k == len(jung) - 1:
                    res.append(syl('ㅇ', jung[k], jong))
                else:
                    res.append(syl('ㅇ', jung[k]))
    return ''.join(res) + suffix_ko


def _coda(body, i, n):
    """자음 위치 i 에서 받침(또는 넘김) 판정 → (받침 jamo 또는 '', 새 i)."""
    if body.startswith('ng', i):
        return 'ㅇ', i + 2
    if body.startswith('nk', i):
        return 'ㅇ', i + 1
    if body.startswith('ck', i):
        return 'ㄱ', i + 2
    if body.startswith(('sh', 'ch', 'th', 'ph'), i):
        return '', i
    if body[i] == 'x':
        return '__X__', i + 1
    if body[i] == 'r':
        # 다음이 모음이면 다음 음절 초성으로 넘긴다
        if i + 1 < n and body[i + 1] in VOWY:
            return '', i
        # r before consonant: 발음 안 함(영국식) → 소비
        return '', i + 1
    c = body[i]
    nxt = body[i + 1] if i + 1 < n else ''
    if nxt and nxt in VOWY:
        return '', i  # 다음 음절 초성
    if c == 'l':
        return 'ㄹ', i + 1
    if c in 'mn':
        return ('ㅁ' if c == 'm' else 'ㄴ'), i + 1
    if c in 'gk':
        return 'ㄱ', i + 1
    if c in 'bp':
        # 어말·자음 앞 b/p
        if nxt == '' or nxt not in VOWELS:
            return 'ㅂ', i + 1
    if c == 's':
        # 자음 앞이면 받침 ㅅ 가능 ("Rushworth" → 스), 어말 s 는 '스' 로 (다음 루프)
        if nxt and nxt not in VOWELS and nxt != '':
            return 'ㅅ', i + 1
        return '', i
    if c in 'dtzv':
        # 받침으로 쓰지 않고 다음 루프에서 '드/트/즈/브' 로 보충
        return '', i
    if c == 'c':
        if nxt and nxt not in VOWELS and nxt not in 'eiy':
            return 'ㄱ', i + 1
        return '', i
    if c == 'h':
        return '', i + 1
    return '', i


def en_name_ko(name):
    s = str(name or '').strip()
    if not s:
        return ''
    if re.search(r'[가-힣]', s):
        return s
    out = []
    for word in re.split(r'\s+', s):
        if not word:
            continue
        pieces = re.split(r'([\-])', word)
        ko = ''
        for p in pieces:
            if p == '-':
                ko += '-'
            elif "'" in p or '’' in p:
                for sub in re.split(r"['’]", p):
                    if sub:
                        ko += en_word_ko(sub)
            else:
                ko += en_word_ko(p)
        out.append(ko)
    return ' '.join(x for x in out if x)




# ── 사전(player_ko.json) ─────────────────────────────────────────────
_HERE = os.path.dirname(os.path.abspath(__file__))
_PK_PATH = os.path.join(_HERE, 'player_ko.json')
try:
    with open(_PK_PATH, encoding='utf-8') as _fh:
        _PK = json.load(_fh)
except Exception:  # noqa: BLE001
    _PK = {}
PLAYER_KO_FULL = _PK.get('full') if isinstance(_PK.get('full'), dict) else {}
PLAYER_KO_FIRST = _PK.get('first') if isinstance(_PK.get('first'), dict) else {}


def player_key(name):
    s = strip_accents(str(name or ''))
    s = re.sub(r"[^a-z0-9']+", ' ', s.lower())
    return re.sub(r'\s+', ' ', s).strip()


def player_ko(name):
    """영문 선수명 → 한글. 사전(전체 이름) → 이름 사전 → 음차 규칙 엔진 순서."""
    raw = re.sub(r'\s+', ' ', str(name or '')).strip()
    if not raw:
        return ''
    if re.search(r'[가-힣]', raw):
        return raw
    k = player_key(raw)
    if not k:
        return raw
    if k in PLAYER_KO_FULL:
        return PLAYER_KO_FULL[k]
    words = k.split(' ')
    out = []
    for w in words:
        if w in PLAYER_KO_FIRST:
            out.append(PLAYER_KO_FIRST[w])
        else:
            out.append(en_word_ko(w))
    return ' '.join(x for x in out if x)
