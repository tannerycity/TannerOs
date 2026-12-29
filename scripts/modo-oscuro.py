"""Modo oscuro por "inversión inteligente" (29/12/2026).

Uso:  python3 scripts/modo-oscuro.py <archivos…>      (idempotente)

Cada color fijo de fondo claro, línea clara o texto oscuro se envuelve en un
color relativo oklab(from …) que en claro da EXACTAMENTE el mismo color
(--tos-oscuro = 0, ver /tokens.css) y en oscuro (--tos-oscuro = 1, lo pone
v2/tema.js) voltea la luminosidad conservando tono, croma y transparencia (oklab y no oklch: con
var() Chrome perdía el tono de los grises cálidos y el crema salía rosa):
el verde sigue verde, el rojo sigue rojo.

  fondo  claro  l -> max(.12, 2l - 1.76)        blanco .24, crema .17
  línea  clara  l -> 1.04 - .8l                 .9 -> .32
  texto  oscuro l -> 1.03 - .57l                .2 -> .92, .5 -> .75

Reglas:
  · Un bloque que pone un fondo que NO es claro (botón dorado, héroe azul) no
    voltea su texto: va sobre ese fondo, que tampoco cambia.
  · Las paletas propias (--ap-card:#fff) se voltean según cómo se usan en
    todos los archivos: sólo de fondo/línea, o sólo de texto. Si se usan de
    las dos maneras, no se tocan.
  · Texto blanco nunca se toca (va sobre color).
Para dejar un color fijo en los dos modos, escríbelo ya envuelto o con var().
"""
import re, sys

D = 'var(--tos-oscuro,0)'
FORM = {
    'fondo': lambda c: f'oklab(from {c} max(0.12, l + {D} * (l - 1.76)) a b)',
    'linea': lambda c: f'oklab(from {c} calc(l + {D} * (1.04 - 1.8 * l)) a b)',
    'texto': lambda c: f'oklab(from {c} calc(l + {D} * (1.03 - 1.57 * l)) a b)',
}
DESENVUELVE = re.compile(r'ok(?:lch|lab)\(from (.+?) (?:max\(0\.12, l \+ var\(--tos-oscuro,0\) \* \(l - 1\.76\)\)|calc\(l \+ var\(--tos-oscuro,0\) \* \((?:1\.04 - 1\.8|1\.03 - 1\.57) \* l\)\)) (?:c h|a b)\)')

def ok_l(rgb):
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    r, g, b = lin
    l = 0.4122214708*r + 0.5363282807*g + 0.0514459929*b
    m = 0.2119034982*r + 0.6806995451*g + 0.1073969566*b
    s = 0.0883024619*r + 0.2817188376*g + 0.6299787005*b
    l_, m_, s_ = (max(x, 0) ** (1/3) for x in (l, m, s))
    return 0.2104542553*l_ + 0.7936177850*m_ - 0.0040720468*s_

TOKENS = {
    'tarjeta': 1, 'card': 1, 'papel': .99, 'fondo-frio': .98, 'fondo': .97, 'bg': .97, 'crema': .96, 'fondo-2': .96,
    'relleno': .93, 'linea': .92, 'line': .92, 'linea-fuerte': .88, 'acento-suave': .95, 'teal-soft': .95,
    'ok-suave': .97, 'aviso-suave': .96, 'peligro-suave': .96, 'info-suave': .95,
    'noche': .2, 'tinta': .27, 'tinta-2': .32, 'texto': .26, 'texto-medio': .44, 'texto-suave': .53,
    'muted': .53, 'success': .27, 'acento-texto': .45, 'oro-tinta': .48, 'ok': .45, 'aviso': .5, 'peligro': .52,
    'ink': .37, 'boton': .37, 'ink-deep': .33, 'boton-hondo': .33, 'teal': .52, 'acento': .52,
    'danger': .52, 'blue': .5, 'marca-primario': .37, 'marca-secundario': .52, 'acento-texto': .45,
}
# Nombres viejos sin --tos- (alias de /tokens.css).
ALIAS = {'ink': .37, 'teal': .45, 'line': .92, 'muted': .53, 'card': 1, 'tc-night': .2, 'tc-navy': .37, 'tc-navy-2': .32, 'tc-gold-ink': .48, 'tc-cream': .97, 'tc-paper': .99}
COLOR = re.compile(r'#[0-9a-fA-F]{3,8}\b|\bwhite\b|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(?:,\s*[\d.]+\s*)?\)|var\(--tos-([a-z0-9-]+)\)')
PROP = r'background(?:-color)?|color|border(?:-(?:top|right|bottom|left))?(?:-color)?|outline(?:-color)?'
DECL = re.compile(r'(?<![\w-])(' + PROP + r')\s*:\s*([^;{}"\'`]*)')
CUSTOM = re.compile(r'(?<![\w-])(--[a-z][a-z0-9-]*)\s*:\s*([^;{}"\'`]*)', re.I)
USO = re.compile(r'(?<![\w-])(' + PROP + r')\s*:[^;{}"\'`]*?var\((--[a-z][a-z0-9-]*)', re.I)

def lum(m):
    t = m.group(0)
    if t.startswith('#'):
        h = t[1:]
        if len(h) in (3, 4): h = ''.join(c * 2 for c in h[:3])
        return ok_l(tuple(int(h[i:i+2], 16) / 255 for i in (0, 2, 4)))
    if t == 'white': return 1.0
    if t.startswith('rgb'):
        n = [float(x) for x in re.findall(r'[\d.]+', t)[:3]]
        return ok_l(tuple(x / 255 for x in n))
    return TOKENS.get(m.group(1))

def kind_of(prop):
    if prop.startswith('background'): return 'fondo'
    if prop.startswith(('border', 'outline')): return 'linea'
    return 'texto'

def toca(L, k):
    return L is not None and ((k in ('fondo', 'linea') and L >= 0.8) or (k == 'texto' and L < 0.62))

def fondo_no_claro(seg):
    for d in DECL.finditer(seg):
        if not d.group(1).startswith('background'): continue
        v = DESENVUELVE.sub(r'\1', d.group(2))
        for m in COLOR.finditer(v):
            L = lum(m)
            if L is not None and L < 0.8: return True
        if re.search(r'var\(--tos-(oro|boton|ink|noche|tinta|acento|teal|marca|whatsapp|rojo|dato|peligro\b|ok\b|aviso\b|blue|danger)|var\(--(ink|teal|gold|tc-night|tc-navy|tc-gold)\b', v): return True
    return False

def cierra(val, i):
    # i apunta al '(' de var(; regresa el índice después de su ')' pareja
    nivel = 0
    for j in range(i, len(val)):
        if val[j] == '(': nivel += 1
        elif val[j] == ')':
            nivel -= 1
            if nivel == 0: return j + 1
    return len(val)

class _M:
    def __init__(self, t, g1=None): self.t, self.g1 = t, g1
    def group(self, n=0): return self.t if n == 0 else self.g1

def colores(val):
    # (inicio, fin, texto, luminosidad); var(--tos-x, respaldo) cuenta como uno solo
    out = []; i = 0
    while i < len(val):
        if val.startswith(('oklch(from', 'oklab(from'), i):
            j = cierra(val, i + 5); i = j; continue
        m = re.match(r'var\(--tos-([a-z0-9-]+)\s*[,)]', val[i:])
        if m:
            j = cierra(val, i + 3)
            out.append((i, j, val[i:j], TOKENS.get(m.group(1)))); i = j; continue
        m = re.match(r'var\(--([a-z0-9-]+)\s*[,)]', val[i:])
        if m and m.group(1) in ALIAS:
            j = cierra(val, i + 3)
            out.append((i, j, val[i:j], ALIAS[m.group(1)])); i = j; continue
        if m and ('--' + m.group(1)) in MIXTOS:
            j = cierra(val, i + 3)
            out.append((i, j, val[i:j], MIXTOS['--' + m.group(1)])); i = j; continue
        if val.startswith('var(', i):
            i = cierra(val, i + 3); continue
        m = COLOR.match(val, i)
        if m and (i == 0 or not (val[i-1].isalnum() or val[i-1] in '-_')):
            out.append((i, m.end(), m.group(0), lum(m))); i = m.end(); continue
        i += 1
    return out

def envuelve_valor(val, k, solo_blanco_texto=True):
    res = []; ult = 0
    for a, b, t, L in colores(val):
        res.append(val[ult:a])
        if k == 'texto' and t == 'white': res.append(t)
        elif toca(L, k): res.append(FORM[k](t))
        else: res.append(t)
        ult = b
    res.append(val[ult:])
    return ''.join(res)

# Paletas propias que se usan de fondo Y de texto: no se tocan donde se
# definen; se voltean donde se usan, según cómo se usan ahí.
MIXTOS = {}

def mixtos(textos, mapa):
    for t in textos:
        for d in CUSTOM.finditer(t):
            name, val = d.group(1), d.group(2).strip()
            if name.startswith(('--tos-', '--cal-')) or name in MIXTOS: continue
            ks = mapa.get(name) or set()
            if 'texto' in ks and len(ks) > 1:
                cs = colores(DESENVUELVE.sub(r'\1', val))
                if len(cs) == 1 and cs[0][3] is not None and cs[0][0] == 0 and cs[0][1] == len(val):
                    MIXTOS[name] = cs[0][3]

def usos(textos):
    u = {}
    for t in textos:
        for m in USO.finditer(t):
            u.setdefault(m.group(2), set()).add(kind_of(m.group(1)))
    return u

def procesa(texto, mapa_usos):
    n = 0
    def seg(mseg):
        nonlocal n
        s = mseg.group(0)
        if not (DECL.search(s) or CUSTOM.search(s)): return s
        tapado = fondo_no_claro(s)
        def decl(d):
            nonlocal n
            prop, val = d.group(1), d.group(2)
            k = kind_of(prop)
            if k == 'texto' and tapado: return d.group(0)
            nv = envuelve_valor(val, k)
            if nv != val: n += 1
            return d.group(0)[:len(d.group(0)) - len(val)] + nv
        s2 = DECL.sub(decl, s)
        def cust(d):
            nonlocal n
            name, val = d.group(1), d.group(2)
            if name.startswith('--tos-') or name.startswith('--cal-'): return d.group(0)
            ks = mapa_usos.get(name)
            if not ks: return d.group(0)
            if ks == {'texto'}: k = 'texto'
            elif 'texto' not in ks: k = 'fondo' if 'fondo' in ks else 'linea'
            else: return d.group(0)
            nv = envuelve_valor(val, k)
            if nv != val: n += 1
            return d.group(0)[:len(d.group(0)) - len(val)] + nv
        return CUSTOM.sub(cust, s2)
    res = re.sub(r'[^{}"\'`]+', seg, texto)
    return res, n

if __name__ == '__main__':
    archivos = sys.argv[1:]
    textos = {f: open(f).read() for f in archivos}
    mapa = usos(textos.values())
    mixtos(textos.values(), mapa)
    total = cambiados = 0
    for f, s in textos.items():
        ns, n = procesa(s, mapa)
        if ns != s:
            open(f, 'w').write(ns); total += n; cambiados += 1
    print(f'{total} declaraciones en {cambiados} archivos')
