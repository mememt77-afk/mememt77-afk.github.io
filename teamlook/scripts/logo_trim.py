#!/usr/bin/env python3
"""TEAMLOOK SPORTS v3.1.3 — 팀 로고 여백 진단 · 정중앙 정사각형 크롭 자산 생성

live_matches.json 에 들어 있는 모든 고유 팀 로고 URL(CDN media.api-sports.io)을 내려받아
알파 채널 기준(alpha > 16, 8px 미만 노이즈 컴포넌트 제외) 실제 그림 바운딩 박스를 잰다.

  · 여백이 크거나(fill < 0.92) 상하좌우가 치우친(중심 오프셋 > 2%) 로고 →
    투명 여백을 트리밍해 정중앙 정사각형 PNG 로 assets/logos/{sport}_{team_id}.png 저장.
  · 크레스트와 떨어진 워드마크가 붙은 로고(예: 바르셀로나 농구 2329 — 아래 BARCA 글자) →
    CREST_CROPS 의 영역(엠블럼 본체)만 크롭해 정사각형으로 중앙 배치.
  · 결과를 scripts/logo_overrides.json 에 기록한다. teamlook_sync.py 가 팀 logo URL 대신
    자산 경로(assets/logos/...)를 저장하므로 12:05 자동 갱신 뒤에도 그대로 유지된다.
  · API 추가 호출 0회 (CDN 이미지 다운로드만).

사용법:
  python3 work/teamlook_app/scripts/logo_trim.py            # live_matches.json 기준 생성
  python3 work/teamlook_app/scripts/logo_trim.py --dry-run  # 파일 없이 진단만
"""
import argparse
import hashlib
import json
import math
import os
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

import numpy as np
from PIL import Image
from scipy import ndimage

KST = timezone(timedelta(hours=9))
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
BASE_DIR = os.path.dirname(SCRIPT_DIR)  # .../teamlook
SPORT_CODE = {'football': 'fbl', 'basketball': 'bkb', 'volleyball': 'vbl', 'baseball': 'bsb'}

# 진단·크롭 규칙 (scripts/logo_overrides.json 에도 그대로 기록)
ALPHA_MIN = 16          # 이하는 투명으로 본다
MIN_COMPONENT_PX = 8    # 이 미만의 떨어진 픽스레기는 노이즈로 보고 무시
CROP_FILL_BELOW = 0.92  # 그림 최대 변 / 캔버스 최대 변 이 이하면 여백이 크다고 판단
CROP_OFFSET_ABOVE = 0.02  # 무게중심이 캔버스 중심에서 2% 이상 벗어나면 치우침으로 판단
SQUARE_MARGIN = 0.06    # 크롭한 그림 둘레에 남기는 투명 여백 비율(6% → 좌우 3%씩)

# API-Sports 가 실제 로고 대신 내려주는 'image not available' 플레이스홀더 (같은 바이트)
PLACEHOLDER_SHA256 = {
    '72f0bbb253ab54961cd5d66148e55aceb3e6bc9823da43e57a6e0812e5427430',  # 축구
    '7670cc2d08b0b4a846ac6ec076c99d3767c4d2b9322e2d31cd05871422ddbbda',  # 배구
}

# 크레스트+분리된 워드마크 조합 — 엠블럼 본체 영역만 소스 픽셀 좌표 [l, t, r, b] 로 크롭
CREST_CROPS = {
    'https://media.api-sports.io/basketball/teams/2329.png': {
        'crop': [15, 0, 108, 94],  # FC 바르셀로나 농구 — 크레스트(주 컴포넌트)만, 아래 BARCA 글자 제외
        'note': 'FC 바르셀로나 농구 — 엠블럼(크레스트)만 크롭, 아래 분리된 BARCA 워드마크 제외',
    },
}


def log(msg):
    print(msg, flush=True)


def sha256_bytes(data):
    return hashlib.sha256(data).hexdigest()


def fetch_logo(url, cache_dir):
    fn = os.path.join(cache_dir, url.rsplit('/', 2)[-2] + '_' + url.rsplit('/', 1)[-1])
    if os.path.exists(fn) and os.path.getsize(fn) > 0:
        with open(fn, 'rb') as fh:
            return fh.read()
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (TEAMLOOK logo trim)'})
    data = urllib.request.urlopen(req, timeout=25).read()
    with open(fn, 'wb') as fh:
        fh.write(data)
    time.sleep(0.05)
    return data


def analyze(img, raw_hash):
    """RGBA 로고 1장의 알파 기준 그림 영역·여백·치우침을 잰다."""
    rgba = img.convert('RGBA')
    W, H = rgba.size
    arr = np.array(rgba)
    alpha = arr[:, :, 3]
    mask = alpha > ALPHA_MIN
    if not mask.any():
        return None
    lab, n = ndimage.label(mask, structure=np.ones((3, 3), dtype=int))
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    keep = [i + 1 for i, s in enumerate(sizes) if s >= MIN_COMPONENT_PX]
    if not keep:
        return None
    kmask = np.isin(lab, keep)
    ys, xs = np.where(kmask)
    l, t, r, b = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
    bw, bh = r - l, b - t
    fill = max(bw, bh) / max(W, H)
    offx = ((l + r) / 2 - W / 2) / W
    offy = ((t + b) / 2 - H / 2) / H
    return {
        'W': W, 'H': H, 'bbox': [l, t, r, b], 'bw': bw, 'bh': bh,
        'fill': round(float(fill), 3), 'offx': round(float(offx), 3), 'offy': round(float(offy), 3),
        'components': len(keep), 'noise_px': int(mask.sum() - kmask.sum()),
        'placeholder': raw_hash in PLACEHOLDER_SHA256,
    }


def crop_square(img, box, margin=SQUARE_MARGIN):
    """box([l,t,r,b]) 영역만 떼어 정중앙 정사각형 투명 PNG 로 만든다."""
    rgba = img.convert('RGBA')
    l, t, r, b = box
    piece = rgba.crop((l, t, r, b))
    cw, ch = piece.size
    side = int(math.ceil(max(cw, ch) * (1 + margin)))
    side = max(side, 32)
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.alpha_composite(piece, ((side - cw) // 2, (side - ch) // 2))
    return canvas, side


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--live-json', default=os.path.join(BASE_DIR, 'data', 'live_matches.json'))
    ap.add_argument('--assets-dir', default=os.path.join(BASE_DIR, 'assets', 'logos'))
    ap.add_argument('--out', default=os.path.join(SCRIPT_DIR, 'logo_overrides.json'))
    ap.add_argument('--cache-dir', default=os.path.join(BASE_DIR, 'data', 'logo_cache'))
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()

    with open(args.live_json, encoding='utf-8') as fh:
        payload = json.load(fh)

    teams = {}
    for m in payload.get('matches') or []:
        sport = m.get('sport') or ''
        for side in ('home', 'away'):
            t = m.get(side) or {}
            url = str(t.get('logo') or '').strip()
            if not url:
                continue
            key = f"{SPORT_CODE.get(sport, sport)}_{str(t.get('id') or '').split('-t')[-1]}"
            teams[url] = {
                'key': key,
                'sport': sport,
                'team_api_id': int(str(t.get('id')).split('-t')[-1]) if str(t.get('id')).split('-t')[-1].isdigit() else str(t.get('id')),
                'team': t.get('name') or '',
            }

    os.makedirs(args.cache_dir, exist_ok=True)
    if not args.dry_run:
        os.makedirs(args.assets_dir, exist_ok=True)

    overrides = {}
    placeholders = []
    kept = 0
    cropped = []

    for url in sorted(teams, key=lambda u: teams[u]['key']):
        info = teams[url]
        key = info['key']
        raw = fetch_logo(url, args.cache_dir)
        h = sha256_bytes(raw)
        img = Image.open(os.path.join(args.cache_dir, url.rsplit('/', 2)[-2] + '_' + url.rsplit('/', 1)[-1]))
        st = analyze(img, h)
        if not st:
            continue
        if st['placeholder']:
            placeholders.append({'key': key, 'team': info['team'], 'url': url})
            log(f"[logo-trim] SKIP placeholder  {key:9s} {info['team']}")
            continue

        special = CREST_CROPS.get(url)
        off = max(abs(st['offx']), abs(st['offy']))
        needs = special is not None or st['fill'] < CROP_FILL_BELOW or off > CROP_OFFSET_ABOVE
        if not needs:
            kept += 1
            continue

        box = special['crop'] if special else st['bbox']
        action = 'crest_crop' if special else 'trim_center'
        out_img, side = crop_square(img, box)
        asset_rel = f"assets/logos/{key}.png"
        out_path = os.path.join(args.assets_dir, f'{key}.png')
        if not args.dry_run:
            out_img.save(out_path, format='PNG', optimize=True)
        cw, ch = (box[2] - box[0]), (box[3] - box[1])
        entry = {
            'asset': asset_rel,
            'key': key,
            'sport': info['sport'],
            'team_api_id': info['team_api_id'],
            'team': info['team'],
            'action': action,
            'source_size': [st['W'], st['H']],
            'crop_box': [int(v) for v in box],
            'square': [side, side],
            'fill_before': st['fill'],
            'fill_after': round(max(cw, ch) / side, 3),
            'offset_before': [st['offx'], st['offy']],
            'offset_after': [0.0, 0.0],
        }
        if special:
            entry['note'] = special['note']
        overrides[url] = entry
        cropped.append(entry)
        log(f"[logo-trim] CROP {action:12s} {key:9s} {info['team'][:16]:16s} "
            f"fill {st['fill']:.3f}→{entry['fill_after']:.3f} off({st['offx']:+.3f},{st['offy']:+.3f}) "
            f"crop={entry['crop_box']} → {side}px")

    out_doc = {
        'schema': 'teamlook-logo-overrides-v1',
        'version': '3.1.3',
        'generated_at': datetime.now(KST).replace(microsecond=0).isoformat(),
        'note': 'API-Sports 팀 로고 중 투명 여백이 크거나 치우친 로고를 정중앙 정사각형 PNG(assets/logos/)로 보정한 매핑. '
                'teamlook_sync.py 가 팀 logo URL 대신 이 자산 경로를 저장한다(추가 API 호출 0).',
        'rules': {
            'alpha_threshold': ALPHA_MIN,
            'min_component_px': MIN_COMPONENT_PX,
            'crop_if_fill_below': CROP_FILL_BELOW,
            'crop_if_center_offset_above': CROP_OFFSET_ABOVE,
            'square_margin_ratio': SQUARE_MARGIN,
        },
        'scanned': len(teams),
        'cropped_count': len(overrides),
        'unchanged_count': kept,
        'placeholders': placeholders,
        'map': overrides,
    }
    if not args.dry_run:
        with open(args.out, 'w', encoding='utf-8') as fh:
            json.dump(out_doc, fh, ensure_ascii=False, indent=1)
            fh.write('\n')
    log(f"[logo-trim] scanned={len(teams)} cropped={len(overrides)} unchanged={kept} placeholders={len(placeholders)}"
        + (' (dry-run)' if args.dry_run else f' → {args.out}'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
