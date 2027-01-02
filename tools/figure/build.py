"""Sculpts the app's own 3D people from formulas (no licensed models): smooth-blended body parts -> one skinned surface.
Writes public/fig/people.bin + people.json, read by src/lib/people.ts.      python3 tools/figure/build.py
Axes: y up, z forward, +x = the figure's own left. Bind pose: arms 45 degrees down."""
import json, os, sys
import numpy as np
from skimage.measure import marching_cubes
import fast_simplification
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/fig'); os.makedirs(OUT, exist_ok=True)
V = lambda *a: np.array(a, 'f4')

# ---------- distance fields ----------
def rcone(p, a, b, r1, r2):
    """capsule from a to b whose radius goes from r1 to r2"""
    a, b = V(*a), V(*b); ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (r1 + (r2 - r1) * t)
def ell(p, c, r, rot=None):
    q = p - V(*c)
    if rot is not None: q = q @ rot
    r = V(*r); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1) + 1e-9
    return k0 * (k0 - 1) / k1
def box(p, c, h, r=0.0, rot=None):
    q = p - V(*c)
    if rot is not None: q = q @ rot
    q = np.abs(q) - (V(*h) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
def su(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25   # smooth union
def ss(a, b, k): return -su(-a, b, k)                                                                   # a minus b
def si(a, b, k): return -su(-a, -b, k)
def Rx(d): c, s = np.cos(np.radians(d)), np.sin(np.radians(d)); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], 'f4')
def Ry(d): c, s = np.cos(np.radians(d)), np.sin(np.radians(d)); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], 'f4')
def Rz(d): c, s = np.cos(np.radians(d)), np.sin(np.radians(d)); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], 'f4')
def mir(p): return np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)

def mesh(f, lo, hi, step, tris):
    ax = [np.arange(l, h + step, step, 'f4') for l, h in zip(lo, hi)]
    shape = tuple(len(a) for a in ax); d = np.empty(shape, 'f4')
    YZ = np.stack(np.meshgrid(ax[1], ax[2], indexing='ij'), -1)
    for i in range(0, shape[0], 24):
        xs = ax[0][i:i + 24]
        P = np.empty((len(xs),) + YZ.shape[:2] + (3,), 'f4'); P[..., 0] = xs[:, None, None]; P[..., 1:] = YZ
        d[i:i + 24] = f(P)
    v, t, _, _ = marching_cubes(d, 0, spacing=(step,) * 3); v = (v + V(*lo)).astype('f4'); t = t[:, ::-1]
    n0 = len(t)
    if n0 > tris: v, t = fast_simplification.simplify(v, t.astype('i4'), 1 - tris / n0, agg=4); v = v.astype('f4')
    for _ in range(2):   # put the thinned-out points back on the true surface
        g = grad(f, v); v = v - g * f(v)[:, None]
    n = grad(f, v)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    if (np.einsum('ij,ij->i', fn, n[t[:, 0]]) > 0).mean() < .5: t = t[:, ::-1]
    return v, n, t.astype('u2')
def grad(f, v, e=1.5e-3):
    g = np.stack([f(v + V(*(e * (k == i) for k in range(3)))) - f(v - V(*(e * (k == i) for k in range(3)))) for i in range(3)], -1)
    return g / (np.linalg.norm(g, axis=-1, keepdims=True) + 1e-9)

# ---------- skeletons ----------
S2 = np.sqrt(.5)
def skeleton(fem):
    sx, hx = (.158, .088) if fem else (.188, .092)
    sh = V(sx, 1.415 if fem else 1.43, -.012); ua, fa = (.262, .238) if fem else (.278, .25)
    d = V(S2, -S2, 0); el = sh + d * ua; wr = el + d * fa
    return dict(hips=V(0, .96, 0), spine=V(0, 1.07, -.008), chest=V(0, 1.22, -.014), neck=V(0, 1.475, -.02), head=V(0, 1.538, -.004),
                clav=V(.03, 1.43, -.01), sh=sh, el=el, wr=wr, hip=V(hx, .925, 0), kn=V(hx + .01, .505, .006), an=V(hx + .014, .088, -.022), ua=ua, fa=fa)

def body(fem):
    J = skeleton(fem); d = V(S2, -S2, 0); nrm = V(S2, S2, 0); z = V(0, 0, 1)
    A = lambda t, o=0, f=0: J['sh'] + d * t + nrm * o + z * f    # a point on the arm: along it, out from the torso, forward
    def f(p0):
        p = mir(p0); y = p[..., 1]; w = .86 if fem else 1.0
        # trunk under a shirt
        b = ell(p, (0, 1.275, -.006), (.152 * w + .006, .19, .104 if fem else .116))
        b = su(b, ell(p, (0, 1.10, 0), (.114 if fem else .148, .17, .089 if fem else .106)), .09)
        b = su(b, ell(p, (0, .955, -.006), (.146 if fem else .138, .105, .104 if fem else .102)), .08)
        b = su(b, rcone(p, (.05, 1.40, -.025), (J['sh'][0] - .012, J['sh'][1] - .004, -.014), .058 if not fem else .046, .056 if not fem else .044), .05)   # traps to shoulder
        b = su(b, ell(p, (.085 * w, 1.235, -.06), (.085 * w, .13, .055)), .05)                                                     # lats
        if fem: b = su(b, ell(p, (.062, 1.285, .070), (.060, .060, .052)), .028)
        else: b = su(b, ell(p, (.072, 1.325, .060), (.086, .062, .040), Rz(-12)), .045)                                          # pecs
        if not fem: b = ss(b, rcone(p, (0, 1.38, .135), (0, 1.27, .140), .016, .010), .04)
        b = su(b, ell(p, (.062, .915, -.052), (.080, .088, .074) if fem else (.076, .08, .066)), .035)                              # seat
        # hem of the shirt: a soft step over the shorts
        hem = ell(p, (0, .985, -.004), (.156 if fem else .157, .13, .117 if fem else .116)); hem = si(hem, .915 - y, .008); b = su(b, hem, .012)
        # neck
        nk = rcone(p, (0, 1.40, -.022), (0, 1.59, -.006), .049 if fem else .062, .036 if fem else .047); b = su(b, nk, .035)
        col = np.abs(np.linalg.norm(np.stack([p[..., 0] / 1.12, (y - 1.463 - .25 * (-(p[..., 2] + .01)) * .9) * 1.0, p[..., 2] + .012], -1)[..., [0, 2]], axis=-1) - (.060 if fem else .073))
        b = su(b, np.hypot(col, y - 1.462 + .28 * (p[..., 2] + .01)) - .0075, .010)                                                     # collar
        # arm
        m = .80 if fem else 1.0
        arm = rcone(p, A(0), A(J['ua']), .050 * m, .038 * m)
        arm = su(arm, ell(p, A(.045, .004, 0), (.056 * m, .080 * m, .057 * m), Rz(45)), .03)                                         # deltoid
        arm = su(arm, rcone(p, A(.11, .0, .020 * m), A(.21, 0, .018 * m), .034 * m, .029 * m), .025)                                 # biceps
        arm = su(arm, rcone(p, A(.09, .004, -.024 * m), A(.20, 0, -.018 * m), .035 * m, .028 * m), .025)                             # triceps
        e0 = J['ua']
        arm = su(arm, rcone(p, A(e0), A(e0 + J['fa']), .036 * m, .0245 * m), .02)
        arm = su(arm, rcone(p, A(e0 + .05, .006, .004), A(e0 + .13, .002, 0), .041 * m, .032 * m), .03)                                # forearm
        b = su(b, arm, .045)
        # sleeve: looser than the arm, cut across
        u = (p - J['sh']) @ d
        sl = rcone(p, A(.02), A(.17), .060 * m + .002, .058 * m + (.003 if fem else .003)); sl = si(sl, u - .155, .007); b = su(b, si(sl, -(u + .02), .05), .012)
        # legs
        hp, kn, an = J['hip'], J['kn'], J['an']
        g = .95 if fem else 1.0
        leg = rcone(p, hp + V(0, .01, 0), kn, .086 * g, .053 * g)
        leg = su(leg, ell(p, (hp[0] + .016, .745, .022), (.066 * g, .165, .068 * g)), .04)
        leg = su(leg, ell(p, (hp[0] + .004, .74, -.026), (.058 * g, .15, .056 * g)), .04)
        leg = su(leg, rcone(p, kn, an, .049 * g, .033 * g), .03)
        leg = su(leg, ell(p, kn + V(0, .012, .022), (.040, .046, .034)), .025)
        leg = su(leg, ell(p, kn + V(.004, -.115, -.030), (.049 * g, .105, .046 * g)), .035)                                           # calf
        b = su(b, leg, .028)
        if not fem:                                                                                                                 # shorts
            sh_ = rcone(p, hp + V(.004, -.01, .002), kn + V(.002, .07, .004), .100, .088); sh_ = si(sh_, .625 - y, .008); b = su(b, sh_, .014)
        else:
            cuff = rcone(p, kn, an, .051 * g, .0355 * g); b = su(b, si(cuff, .155 - y, .004), .006)
        return b
    return f, J

ss01 = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'uaL', 'faL', 'handL', 'clavR', 'uaR', 'faR', 'handR', 'thL', 'shL', 'ftL', 'thR', 'shR', 'ftR']
def weights(v, J):
    """Who moves each point, set by hand-shaped ramps across each joint (cleaner than distance-based weights at the armpit and groin)."""
    W = np.zeros((len(v), len(BONES)), 'f4'); ix = BONES.index
    p = mir(v); left = v[:, 0] >= 0; x, y, z = p.T; d = V(S2, -S2, 0)
    q = p - J['sh']; u = q @ d; o = q @ V(S2, S2, 0)     # along the arm, and across it (minus = toward the ribs)
    # how much a point belongs to the arm: along the arm it ramps in over the shoulder; on the rib side it fades across the armpit
    reach = .066 + .030 * ss01(.05, .0, u)
    arm = ss01(-.060, .070, u + .25 * np.minimum(0, o + .02)) * ss01(-reach - .034, -reach + .012, o + .5 * np.clip(u - .08, 0, .10))
    arm = np.where((u > .165) & (o > -.105), 1.0, arm) * (o > -.16) * (y > .98)
    fa = ss01(J['ua'] - .038, J['ua'] + .038, u); hd = ss01(J['ua'] + J['fa'] - .02, J['ua'] + J['fa'] + .03, u)
    clav = ss01(.03, .14, x) * ss01(1.30, 1.42, y) * (1 - arm) * .8
    th = 1 - ss01(.845, .985, y); thx = ss01(-.022, .022, v[:, 0])     # legs part at the middle
    sh_ = 1 - ss01(J['kn'][1] - .045, J['kn'][1] + .045, y); ft = 1 - ss01(J['an'][1] - .012, J['an'][1] + .03, y)
    tr = (1 - arm) * (1 - clav)
    sp = ss01(.97, 1.10, y); ch = ss01(1.10, 1.24, y); nk = ss01(1.44, 1.50, y) * (x < .09); he = ss01(1.52, 1.58, y)
    W[:, ix('head')] = tr * nk * he; W[:, ix('neck')] = tr * nk * (1 - he); r = tr * (1 - nk)
    W[:, ix('chest')] = r * ch; W[:, ix('spine')] = r * (1 - ch) * sp; lo = r * (1 - ch) * (1 - sp)
    W[:, ix('hips')] = lo * (1 - th)
    for s, m in (('L', left), ('R', ~left)):
        W[:, ix('clav' + s)] = clav * m; W[:, ix('ua' + s)] = arm * (1 - fa) * m; W[:, ix('fa' + s)] = arm * fa * (1 - hd) * m; W[:, ix('hand' + s)] = arm * fa * hd * m
        tx = thx if s == 'L' else 1 - thx
        W[:, ix('th' + s)] = lo * th * (1 - sh_) * tx; W[:, ix('sh' + s)] = lo * th * sh_ * (1 - ft) * tx; W[:, ix('ft' + s)] = lo * th * sh_ * ft * tx
    W /= W.sum(1, keepdims=True) + 1e-9
    i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w /= w.sum(1, keepdims=True)
    q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); return i.astype('u1'), q.astype('u1')

# ---------- head (origin = the head joint; about 1.16x life size, like our coaches' drawings) ----------
def head(fem):
    def f(p0):
        p = mir(p0)
        b = ell(p, (0, .128, -.006), (.086, .100, .102))
        b = su(b, ell(p, (0, .062, .022), (.0605 if fem else .069, .073, .074)), .05)                                                 # face
        b = su(b, ell(p, (0, .006 if fem else .002, .048), (.024 if fem else .040, .024 if fem else .027, .030)), .045)               # chin
        b = su(b, ell(p, (.046, .030, .006), (.019 if fem else .033, .036, .044)), .03)                                            # jaw
        b = su(b, ell(p, (.040, .070, .066), (.026, .022, .020)), .03)                                                             # cheek
        b = su(b, rcone(p, (.012, .124, .086), (.046, .122, .070), .010, .010), .018)                                               # brow ridge
        b = ss(b, ell(p, (.032, .101, .100), (.021, .016, .020)), .016)                                                              # eye socket
        b = su(b, rcone(p, (0, .106, .088), (0, .074, .106), .0085, .0115 if fem else .0135), .014)                                   # nose
        b = su(b, ell(p, (.0095, .070, .098), (.0085, .0075, .009)), .008)
        b = su(b, ell(p, (0, .040, .088), (.026, .014, .012)), .018)                                                                # mouth mound
        b = su(b, rcone(p, (0, -.16, -.014), (0, .03, -.008), .0445 if fem else .056, .0455 if fem else .057), .03)                       # neck goes on
        ear = si(ell(p, (.090, .088, -.014), (.013, .030, .019), Rz(-10)), -ell(p, (.101, .090, -.008), (.010, .018, .010)), .008)
        return su(b, ear, .008)
    return f

# ---------- hair ----------
def hairline(p, front, side, back):
    """height under which there is no hair, by the direction around the head"""
    ang = np.arctan2(np.abs(p[..., 0]), p[..., 2]); t = ang / np.pi
    return np.where(t < .28, front + (side - front) * ss01(.17, .28, t), np.where(t < .55, side, side + (back - side) * ss01(.55, .8, t)))
def cap(p, grow, front=.160, side=.085, back=.02, soft=.012):
    s = ell(mir(p), (0, .130, -.010), (.088 + grow, .102 + grow, .104 + grow))
    s = np.minimum(s, ell(mir(p), (0, .065, -.030), (.076 + grow, .09, .074 + grow)))
    return si(s, hairline(p, front, side, back) - p[..., 1], soft)
rng = np.random.default_rng(4)
def blobs(n, c, r, size):
    out = []
    for i in range(n):
        k = (i + .5) / n; th = np.arccos(1 - 2 * k); ph = i * 2.39996; out.append((V(*c) + V(*r) * V(np.sin(th) * np.cos(ph), np.cos(th), np.sin(th) * np.sin(ph)), size * (.8 + .4 * rng.random())))
    return out
CURL = blobs(46, (0, .20, -.135), (.075, .085, .075), .034) + blobs(14, (0, .10, -.15), (.055, .10, .05), .034)
CROWN = blobs(40, (0, .135, -.014), (.090, .104, .104), .026)
WAVE = [(c + V(0, .004, 0), s) for c, s in blobs(54, (0, .140, -.012), (.086, .101, .101), .024) if c[1] > .158 or (c[2] < 0 and c[1] > .10)]
def many(p, bl, k): 
    b = None
    for c, r in bl: q = np.linalg.norm(p - c, axis=-1) - r; b = q if b is None else su(b, q, k)
    return b
HAIR = {
    'short': lambda p: su(cap(p, .007, .164, .092, .03), ell(p, (0, .212, .034), (.060, .028, .060), Rx(14)), .045),
    'tail': lambda p: su(su(cap(p, .010, .168, .070, .00), ell(p, (0, .215, -.115), (.026, .026, .03)), .02), su(su(rcone(p, (0, .218, -.120), (0, .185, -.190), .022, .034), rcone(p, (0, .185, -.190), (0, .060, -.212), .034, .037), .03), rcone(p, (0, .060, -.212), (.010, -.065, -.180), .037, .009), .03), .018),
    'buzz': lambda p: cap(p, .0045, .170, .100, .03, .006),
    'curly': lambda p: su(su(cap(p, .008, .165, .075, .01), many(p, [c for c in CROWN if c[0][1] > .165 or (c[0][2] < -.02 and c[0][1] > .06)], .012), .012), many(p, CURL, .010), .012),
    'wavy': lambda p: su(cap(p, .010, .160, .086, .02), many(p, WAVE, .010), .012),
    'bob': lambda p: su(cap(p, .013, .134, .02, .00, .010),
                        si(si(su(ell(mir(p), (.078, .060, -.004), (.030, .120, .070)), ell(p, (0, .060, -.050), (.096, .125, .068)), .03), -.030 - p[..., 1], .012), np.maximum(p[..., 2] - .050, -(p[..., 1] + .2)), .012), .015),
    'bun': lambda p: su(cap(p, .007, .170, .085, .02), ell(p, (0, .238, -.060), (.034, .030, .034)), .012),
}
def beard(p0, grow=.0036, top=.040):
    p = mir(p0); b = head(False)(p0) - grow
    line = top + .030 * ss01(.035, .075, p[..., 0]) - .0 * p[..., 0]
    b = si(b, p[..., 1] - line, .006); b = si(b, .0 - .030 - p[..., 1] + 0 * p[..., 0], .01); b = si(b, -(p[..., 2] + .012), .01)
    b = ss(b, ell(p, (0, .0385, .100), (.021, .0085, .03)), .004)                       # room for the mouth
    return ss(b, box(p, (0, .066, .1), (.010, .008, .05), .004), .004)
def moustache(p0):
    p = mir(p0); return su(rcone(p, (.004, .0565, .1045), (.030, .050, .0935), .0105, .0095), rcone(p, (.030, .050, .0935), (.040, .038, .084), .0095, .005), .008)

# ---------- hands and shoes (origin = wrist / ankle; the hand points down -y, palm faces -x for the left hand, thumb forward) ----------
def fist(p):
    b = ell(p, (-.004, -.046, .0), (.021, .036, .038)); b = su(b, rcone(p, (0, .03, 0), (0, -.02, 0), .0235, .024), .02)
    for i in range(4):
        zc = .0285 - i * .019; r = .0112 - abs(i - 1.3) * .0006
        b = su(b, rcone(p, (.004, -.068, zc), (-.026, -.086 + .002 * i, zc), r, r), .005); b = su(b, rcone(p, (-.026, -.086 + .002 * i, zc), (-.040, -.060, zc), r, r * .95), .005)
    return su(b, su(rcone(p, (-.006, -.022, .034), (-.030, -.048, .047), .0125, .011), rcone(p, (-.030, -.048, .047), (-.050, -.064, .030), .011, .0095), .006), .008)
def openhand(p):
    b = ell(p, (-.002, -.050, .0), (.0155, .046, .037)); b = su(b, rcone(p, (0, .03, 0), (0, -.02, 0), .0235, .022), .02)
    for i, l in enumerate((.060, .070, .066, .052)):
        zc = .027 - i * .0178; sp = .0035 * (1.5 - i); r = .0098 - i * .0003
        b = su(b, rcone(p, (0, -.084, zc), (-.005, -.084 - l * .55, zc + sp), r, r * .95), .006); b = su(b, rcone(p, (-.005, -.084 - l * .55, zc + sp), (-.017, -.084 - l, zc + sp * 1.7), r * .95, r * .8), .004)
    return su(b, su(rcone(p, (-.004, -.028, .030), (-.012, -.058, .055), .0125, .0105), rcone(p, (-.012, -.058, .055), (-.018, -.086, .064), .0105, .0085), .006), .010)
def shoe(p):
    b = ell(p, (.002, -.040, .050), (.043, .040, .128)); b = su(b, ell(p, (.002, -.030, -.030), (.037, .050, .046)), .03)
    b = su(b, rcone(p, (0, -.01, -.006), (0, .030, -.006), .040, .041), .025); b = si(b, p[..., 1] - .024, .005)
    b = ss(b, rcone(p, (0, .0, -.006), (0, .06, -.006), .030, .034), .004)
    sole = si(ell(p, (.002, -.055, .046), (.049, .05, .139)), np.abs(p[..., 1] + .072) - .014, .007)
    return si(su(b, sole, .005), -(p[..., 1] + .086), .005)

# ---------- write ----------
blob, idx = bytearray(), {'bones': BONES, 'mesh': {}, 'skel': {}}
def put(name, f, lo, hi, step, tris, J=None):
    v, n, t = mesh(f, lo, hi, step, tris); m = max(np.abs(v).max(), 1e-6); e = {'nv': len(v), 'nt': len(t), 'scale': float(m), 'at': len(blob)}
    blob.extend(np.round(v / m * 32767).astype('<i2').tobytes()); 
    blob.extend(b'\0' * (-len(blob) % 4)); blob.extend(np.round(n * 127).astype('i1').tobytes()); blob.extend(b'\0' * (-len(blob) % 4))
    if J is not None: i, w = weights(v, J); blob.extend(i.tobytes()); blob.extend(w.tobytes()); e['skin'] = 1
    blob.extend(t.astype('<u2').tobytes()); blob.extend(b'\0' * (-len(blob) % 4)); idx['mesh'][name] = e; print(name, len(v), 'points', len(t), 'triangles', flush=True)
for k, fem in (('man', False), ('woman', True)):
    f, J = body(fem); idx['skel'][k] = {a: ([round(float(c), 4) for c in b] if hasattr(b, '__len__') else b) for a, b in J.items()}
    put('body_' + k, lambda p: np.maximum(f(p), np.maximum(p[..., 1] - 1.585, .06 - p[..., 1])), (-.68, .05, -.20), (.68, 1.60, .20), .0060, 12500, J)
    put('head_' + k, lambda p: np.maximum(head(fem)(p), -.105 - p[..., 1]), (-.12, -.12, -.13), (.12, .25, .14), .0034, 5200)
for k, h in HAIR.items(): put('hair_' + k, h, (-.16, -.10, -.27), (.16, .36, .14), .0044, 5200 if k in ('curly', 'wavy') else 3400)
put('beard', beard, (-.10, -.05, -.03), (.10, .10, .13), .0030, 2200); put('moustache', moustache, (-.06, .02, .05), (.06, .08, .12), .0024, 500)
put('fist', fist, (-.07, -.11, -.06), (.04, .04, .07), .0030, 1500); put('open', openhand, (-.05, -.17, -.06), (.04, .04, .09), .0030, 1700); put('shoe', shoe, (-.07, -.10, -.11), (.07, .05, .20), .0044, 1500)
open(OUT + '/people.bin', 'wb').write(blob); json.dump(idx, open(OUT + '/people.json', 'w'), separators=(',', ':')); print(len(blob) // 1024, 'KB')
