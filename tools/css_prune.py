"""legacy CSS 정리: 옮긴 클래스의 규칙을 지움.
python3 tools/css_prune.py --cls toast,offline   # 이 클래스가 들어간 선택자 전부
python3 tools/css_prune.py --sel ".wday.on"      # 정확히 이 선택자만
선택자 목록(쉼표)에서 해당 선택자만 빼고, 비면 규칙째, @media가 비면 블록째 지움."""
import re, sys, argparse
ap = argparse.ArgumentParser(); ap.add_argument('--cls', default=''); ap.add_argument('--sel', default=''); ap.add_argument('--dry', action='store_true')
a = ap.parse_args()
cls = [c for c in a.cls.split(',') if c]
sels = {s.strip() for s in a.sel.split('|') if s.strip()}
src = open('src/index.css').read()

def drop(sel):
    s = sel.strip()
    if s in sels: return True
    return any(re.search(r'\.' + re.escape(c) + r'(?![\w-])', s) for c in cls)

def split_sel(t):
    out, depth, cur = [], 0, ''
    for ch in t:
        if ch in '([': depth += 1
        if ch in ')]': depth -= 1
        if ch == ',' and depth == 0: out.append(cur); cur = ''
        else: cur += ch
    out.append(cur); return out

removed = []
def walk(s):
    """규칙 목록 문자열을 받아 정리된 문자열 반환"""
    out, i = [], 0
    while i < len(s):
        j = s.find('{', i)
        if j < 0: out.append(s[i:]); break
        head = s[i:j]
        # 블록 끝 찾기
        d, k = 0, j
        while True:
            if s[k] == '{': d += 1
            elif s[k] == '}':
                d -= 1
                if d == 0: break
            k += 1
        body = s[j+1:k]
        lead = head[:len(head) - len(head.lstrip())]
        h = head.strip()
        # 주석 분리
        com = ''
        while h.startswith('/*'):
            e = h.find('*/') + 2; com += h[:e]; h = h[e:].strip()
        if h.startswith('@media') or h.startswith('@layer') or h.startswith('@supports'):
            inner = walk(body)
            if inner.strip() or h.startswith('@layer'): out.append(f'{lead}{com}{h}{{{inner}}}')
            else: removed.append(h + ' (빈 블록)'); out.append(lead + com)
        elif h.startswith('@keyframes'):
            name = h.split()[1]
            if name in kf: removed.append(h); out.append(lead + com)
            else: out.append(f'{lead}{com}{h}{{{body}}}')
        else:
            parts = split_sel(h)
            keep = [p for p in parts if not drop(p)]
            if len(keep) != len(parts): removed.extend(p.strip() for p in parts if drop(p))
            if keep: out.append(f'{lead}{com}{",".join(p.strip() for p in keep)}{{{body}}}')
            else: out.append(lead + com)
        i = k + 1
    return ''.join(out)

kf = set(c for c in cls if c.startswith('@kf:')) and {c[4:] for c in cls if c.startswith('@kf:')}
cls = [c for c in cls if not c.startswith('@kf:')]
res = walk(src)
res = re.sub(r'\n{3,}', '\n\n', res)
res = re.sub(r'(?m)^[ \t]*\n(?=[ \t]*\n)', '', res)
print('\n'.join(removed)); print(f'-- {len(removed)}개 선택자 삭제')
if not a.dry: open('src/index.css', 'w').write(res)
