#!/usr/bin/env python3
"""한글 웹폰트 '자주 쓰는 글자' 파일 만들기 — 첫 방문 때 글꼴 조각 십여 개(약 340KB) 대신 파일 하나만 받게 한다.

사용: /usr/bin/python3 scripts/build_font_core.py <PretendardVariable.ttf 경로>   (v1.3.9 — npm pretendard 패키지 dist/public/variable)
하는 일
  1) 리뉴얼 페이지(src/site/pages)와 칼럼·데이터(src/data)에 나오는 글자를 모은다
  2) 가변 글꼴 두 개를 만든다(굵기 200~900 — 철학 제목 300, 사례 상단 문구 200) — public/site/ws-sans-core-<해시>.woff2 = 페이지 글자(모든 페이지가 받는다),
     ws-sans-extra-<해시>.woff2 = 칼럼·데이터에만 나오는 나머지 글자(그 글자가 화면에 있을 때만 받는다)
  3) public/site/pretendard-v1.3.9-core.css = 기존 조각 목록(이 두 파일에 있는 글자는 범위에서 뺀다) + 이 두 파일.
     font-weight 표기는 조각과 똑같이 '45 920'이어야 한다 — 다르면 브라우저가 다른 묶음으로 보고 조각만 받는다(2026-12-28 확인)
  4) CSS 내용이 바뀌면 src/lib/site-html.ts PRETENDARD_CSS의 ?v= 를 출력된 값으로 바꾼다(30일 캐시)
여기 없는 글자(관리자 글의 드문 글자 등)는 지금처럼 jsDelivr 조각에서 받으므로, 글이 바뀌어도 깨지지 않는다.
글꼴 이름: Pretendard는 SIL OFL 1.1이고 'Pretendard'가 예약 이름이라, 고친 파일의 안쪽 이름은 'WS Sans Core'로 바꾼다.
"""
import glob, hashlib, html, io, os, re, subprocess, sys, types

# fontTools의 woff2 압축은 brotli 모듈을 찾는다 — 설치하지 않고 Node에 들어 있는 brotli를 쓴다
def _node(code, data):
    return subprocess.run(['node', '-e', code], input=data, stdout=subprocess.PIPE, check=True).stdout
_brotli = types.ModuleType('brotli')
_brotli.MODE_FONT, _brotli.MODE_TEXT, _brotli.MODE_GENERIC = 2, 1, 0
_brotli.compress = lambda data, mode=0, quality=11, lgwin=22, lgblock=0: _node(
    "const z=require('zlib'),c=z.constants,b=require('fs').readFileSync(0);"
    "process.stdout.write(z.brotliCompressSync(b,{params:{[c.BROTLI_PARAM_MODE]:c.BROTLI_MODE_FONT,"
    "[c.BROTLI_PARAM_QUALITY]:11,[c.BROTLI_PARAM_SIZE_HINT]:b.length}}))", data)
_brotli.decompress = lambda data: _node("process.stdout.write(require('zlib').brotliDecompressSync(require('fs').readFileSync(0)))", data)
_brotli.error = Exception
sys.modules['brotli'] = _brotli

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = f'{ROOT}/public/site'
if len(sys.argv) < 2:
    sys.exit(__doc__)

def page_text(path):
    s = open(path, encoding='utf-8').read()
    s = re.sub(r'<(script|style)[\s\S]*?</\1>|<!--[\s\S]*?-->', '', s)
    return html.unescape(re.sub(r'<[^>]+>', ' ', s) + ' '.join(re.findall(r'(?:placeholder|value|data-label)="([^"]*)"', s)))

core = set(map(chr, range(0x20, 0x7F)))
for p in glob.glob(f'{ROOT}/src/site/pages/*.html'):
    core |= set(page_text(p))
extra = set()
for p in glob.glob(f'{ROOT}/src/data/*.ts'):
    extra |= set(open(p, encoding='utf-8').read())
have = set(TTFont(sys.argv[1]).getBestCmap())
usable = lambda chars: sorted(c for c in map(ord, chars) if c in have and c >= 0x20)
core = usable(core)
extra = [c for c in usable(extra) if c not in set(core)]


def build(codes):
    """글자 목록만 담은 woff2 바이트"""
    font = instancer.instantiateVariableFont(TTFont(sys.argv[1], recalcTimestamp=False), {'wght': (200, 900)})
    opts = subset.Options()
    opts.hinting = False
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    opts.layout_features = opts.layout_features + ['tnum']  # 숫자 폭 맞춤(font-variant-numeric)을 쓰는 곳이 있다
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=codes)
    sub.subset(font)
    for rec in font['name'].names:
        if rec.nameID in (1, 3, 4, 16, 25):
            rec.string = 'WS Sans Core'
        elif rec.nameID == 6:
            rec.string = 'WSSansCore'
    font.flavor = 'woff2'
    buf = io.BytesIO()
    font.save(buf)
    return buf.getvalue()


def ranges(cs):
    out, start = [], None
    for i, c in enumerate(cs):
        if start is None:
            start = c
        if i + 1 == len(cs) or cs[i + 1] != c + 1:
            out.append(f'U+{start:x}' if start == c else f'U+{start:x}-{c:x}')
            start = None
    return ','.join(out)


for old in glob.glob(f'{SITE}/ws-sans-*.woff2'):
    os.remove(old)
ours = set(core) | set(extra)


def without_ours(m):
    """조각의 unicode-range에서 우리 파일에 있는 글자를 뺀다. 남는 글자가 없으면 쓰이지 않는 자리(U+10ffff)로 둔다"""
    cs = set()
    for part in m.group(1).split(','):
        a, _, b = part.strip()[2:].partition('-')
        cs |= set(range(int(a, 16), int(b or a, 16) + 1))
    return 'unicode-range:' + (ranges(sorted(cs - ours)) or 'U+10ffff')


css = open(f'{SITE}/pretendard-v1.3.9.css', encoding='utf-8').read().rstrip()
css, n = re.subn(r'unicode-range:\s*([^;}]+)', without_ours, css)
assert n == 92, n
css += '\n/* 사이트에 나오는 글자만 담은 파일(scripts/build_font_core.py) — 위 조각에서는 이 글자들을 뺐다 */\n'
for name, codes in (('extra', extra), ('core', core)):
    data = build(codes)
    file = f'ws-sans-{name}-{hashlib.sha256(data).hexdigest()[:8]}.woff2'
    open(f'{SITE}/{file}', 'wb').write(data)
    css += (f"@font-face{{font-family:'Pretendard';font-style:normal;font-display:swap;font-weight:45 920;"
            f"src:url(/site/{file}) format('woff2');unicode-range:{ranges(codes)}}}\n")
    print(f'{name}: 글자 {len(codes)}개, {len(data) // 1024}KB → public/site/{file}')
open(f'{SITE}/pretendard-v1.3.9-core.css', 'w', encoding='utf-8').write(css)
print('PRETENDARD_CSS ?v=' + hashlib.sha256(css.encode()).hexdigest()[:8])
