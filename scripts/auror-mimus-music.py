#!/usr/bin/env python3
"""
Mimus, AUROR's Gallimimus, for the AUROR screen saver and Home, drawn cell by
cell on a grid of 48 by 36: a small head with a slender beak, a long neck, a
long tail, long legs. Each lit cell is a square with a dark line round it, as
on a pixel screen, and what is not lit is left transparent, so on the OLED
panel it stays off. Mimus is white, dark grey on Home's light theme; what he
holds and plays is in colour.

- twelve scenes with music, for the screen saver while music plays: each
  frame a half-beat at 120 BPM, the odd frames on the beat, where he is down
  or a drum is hit. The saver's beat.js sets the frame from the beat it hears,
  so they keep to any tempo.
- asleep, for the screen saver when nothing plays
- running, for Home, a foot always on the ground
and each again in the season's hat: Christmas (1 to 30 December), New Year
(31 December to 6 January), Halloween (25 October to 1 November).

    ./scripts/auror-mimus-music.py [folder]

writes mimus-<scene>[-<season>]-dark.gif, mimus-sleep[-<season>]-<theme>.gif
and mimus-run[-<season>]-<theme>.gif into the folder, by default the saver's
own (server/assets/screensavers/auror). The saver draws its GIFs at their own
size, 8 px a cell; Home draws Mimus running at his, 4 px a cell.
"""
import math
import os
import sys
from PIL import Image

INK = (240, 240, 245)
INK_LIGHT = (28, 28, 30)          # on Home's light theme
AMBER = (245, 160, 0)
GOLD = (236, 188, 64)
RED = (222, 42, 52)
GREY = (118, 120, 132)
DARK = (70, 72, 82)
CYAN = (90, 200, 255)
MAGENTA = (238, 92, 200)
GREEN = (96, 206, 110)
LAVENDER = (150, 170, 255)
ORANGE = (255, 122, 28)
YELLOW = (255, 222, 90)
WOOD = (176, 104, 48)

SAVER_CELL = 8
HOME_CELL = 4
BEAT = 250        # ms a frame: two frames a beat at 120 BPM


# ---------------------------------------------------------------- cells
def line(a, b):
    (x0, y0), (x1, y1) = (int(round(a[0])), int(round(a[1]))), (int(round(b[0])), int(round(b[1])))
    pts = []
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    err = dx + dy
    while True:
        pts.append((x0, y0))
        if (x0, y0) == (x1, y1):
            return pts
        e2 = 2 * err
        if e2 >= dy:
            err += dy
            x0 += sx
        if e2 <= dx:
            err += dx
            y0 += sy


def outline(cells):
    return {(x + dx, y + dy) for (x, y) in cells for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))} - set(cells)


def spans(rows, dx=0, dy=0):
    return {(x + dx, y + dy) for y, rs in rows.items() for a, b in rs for x in range(a, b + 1)}


def seg(a, b, w=1):
    return {(x + i, y) for x, y in line(a, b) for i in range(w)}


def ik(hip, foot, l1, l2):
    """The knee, bent forward, of a leg from hip to foot."""
    dx, dy = foot[0] - hip[0], foot[1] - hip[1]
    d = min(math.hypot(dx, dy), l1 + l2 - 1e-3)
    a = math.atan2(dy, dx)
    b = math.acos(max(-1, min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
    return (hip[0] + l1 * math.cos(a - b), hip[1] + l1 * math.sin(a - b))


def art(rows, ox=0, oy=0, ch='#'):
    return {(ox + x, oy + y) for y, r in enumerate(rows) for x, c in enumerate(r) if c == ch}


def arts(rows, ox, oy, colours):
    """{cell: colour} from rows of characters, each character a colour."""
    return {(ox + x, oy + y): colours[c] for y, r in enumerate(rows) for x, c in enumerate(r) if c in colours}


def ring(cx, cy, rx, ry, step=1.0):
    cells = []
    for i in range(int(360 / step)):
        t = math.radians(i * step)
        p = (int(round(cx + rx * math.cos(t))), int(round(cy + ry * math.sin(t))))
        if p not in cells:
            cells.append(p)
    return cells


def disc(cx, cy, rx, ry):
    return {(x, y) for y in range(int(cy - ry) - 1, int(cy + ry) + 2) for x in range(int(cx - rx) - 1, int(cx + rx) + 2)
            if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0}


class Picture:
    """A frame: lit cells and their colours. Drawing over something leaves a
    ring of dark cells round what is drawn, so the two stay apart."""

    def __init__(self):
        self.c = {}

    def put(self, cells, colour, gap=False, keep=()):
        cells = set(cells)
        if gap:
            self.cut(outline(cells) - set(keep))
        for p in cells:
            self.c[p] = colour(p) if callable(colour) else colour

    def put_map(self, cmap, gap=False):
        if gap:
            self.cut(outline(set(cmap)))
        self.c.update(cmap)

    def cut(self, cells):
        for p in cells:
            self.c.pop(p, None)


# ---------------------------------------------------------------- Mimus
HEAD = {2: [(37, 41)], 3: [(36, 43)], 4: [(36, 45)], 5: [(36, 47)], 6: [(37, 44)], 7: [(37, 41)]}
HEAD_OPEN = {2: [(37, 41)], 3: [(36, 44)], 4: [(36, 47)], 5: [(36, 41)], 6: [(37, 46)], 7: [(37, 41)]}
# Rows 8-15, under his head to his shoulders: thin up top, the back of his neck
# curving down into his back, the throat straight down into the belly.
NECK = [(37, 40), (37, 40), (36, 39), (36, 39), (35, 38), (35, 38), (33, 37), (31, 37)]
TORSO = {15: [(20, 37)], 16: [(14, 38)], 17: [(7, 39)], 18: [(0, 39)], 19: [(4, 39)],
         20: [(16, 38)], 21: [(19, 37)], 22: [(21, 35)], 23: [(24, 32)]}
HIP_NEAR, HIP_FAR = (26, 20), (21, 20)


def neck(bob, head_dy):
    """The neck stretched or squashed between his chest and his head."""
    cells = set()
    top = 8 + head_dy
    for y in range(top, 16):
        t = (y - top) / (16 - top) * 8
        i = min(7, int(t))
        f = t - i
        a0, b0 = NECK[i]
        a1, b1 = NECK[min(7, i + 1)]
        cells |= {(x, y + bob) for x in range(int(round(a0 + (a1 - a0) * f)), int(round(b0 + (b1 - b0) * f)) + 1)}
    return cells


def leg(hip, knee, ankle, ball, toes_up=0):
    """A thigh tapering from hip to knee, a shin back to the ankle, the
    metatarsus down to the foot, the toes forward."""
    cells = set()
    for t in range(13):
        f = t / 12
        cx, cy = hip[0] + (knee[0] - hip[0]) * f, hip[1] + (knee[1] - hip[1]) * f
        half = 3.4 - 2.0 * f
        cells |= {(x, int(round(cy))) for x in range(int(round(cx - half)), int(round(cx + half)) + 1)}
    cells |= seg(knee, ankle, 3) | seg(ankle, ball, 2)
    bx, by = ball
    if toes_up:
        cells |= set(line((bx, by), (bx + 4, by - toes_up)))
    else:
        cells |= {(x, by + 1) for x in range(bx - 1, bx + 6)}
    return cells


def L(kn, an, bn, kf, af, bf, tn=0, tf=0):
    return ((kn, an, bn, tn), (kf, af, bf, tf))


# Each: the near leg's knee, ankle and ball of the foot, then the far leg's.
LEGS = {
    'stand':  L((29, 26), (26, 31), (28, 34), (24, 26), (21, 31), (23, 34)),
    'crouch': L((31, 27), (26, 31), (29, 34), (26, 27), (21, 31), (24, 34)),
    'stepL':  L((30, 25), (30, 30), (32, 34), (23, 26), (21, 31), (23, 34)),
    'stepR':  L((29, 26), (26, 31), (28, 34), (25, 25), (25, 30), (27, 34)),
    'liftL':  L((31, 24), (28, 28), (31, 30), (24, 26), (21, 31), (23, 34), tn=1),
    'liftR':  L((29, 26), (26, 31), (28, 34), (26, 24), (23, 28), (26, 30), tf=1),
    'w0':     L((30, 25), (30, 30), (32, 34), (19, 26), (15, 30), (17, 34)),
    'w1':     L((30, 25), (26, 29), (29, 32), (23, 26), (20, 31), (22, 34), tn=1),
    'w2':     L((26, 26), (21, 30), (23, 34), (25, 25), (26, 30), (28, 34)),
    'w3':     L((28, 26), (25, 31), (27, 34), (25, 25), (22, 29), (25, 32), tf=1),
}


def run_legs(k, bob=0):
    """A sprint in four frames with a foot always on the ground: each foot
    stays planted two frames, going back four cells a frame as the ground goes
    by under him, then swings forward."""
    def one(hip, ball, planted):
        ankle = (ball[0] - 3, ball[1] - 4) if planted else (ball[0] - 3, ball[1] - 2)
        knee = ik(hip, ankle, 6.7, 6.0)
        r = lambda p: (int(round(p[0])), int(round(p[1])))
        return (r(knee), r(ankle), r(ball), 0 if planted else 1)
    near = [((32, 34), True), ((28, 34), True), ((24, 31), False), ((30, 30), False)][k % 4]
    far = [((19, 31), False), ((25, 30), False), ((27, 34), True), ((23, 34), True)][k % 4]
    return one((HIP_NEAR[0], HIP_NEAR[1] + bob), *near), one((HIP_FAR[0], HIP_FAR[1] + bob), *far)


# His arm: shoulder to elbow, elbow to hand, then the claws.
ARMS = {
    'rest': [((38, 20), (39, 24)), ((39, 24), (40, 26)), ((40, 26), (42, 28)), ((40, 27), (40, 29))],
    'up':   [((38, 18), (41, 17)), ((41, 17), (43, 14)), ((43, 14), (44, 12)), ((44, 14), (45, 13))],
    'out':  [((38, 19), (41, 21)), ((41, 21), (44, 20)), ((44, 20), (45, 21)), ((44, 19), (45, 19))],
    'hold': [((38, 19), (40, 22)), ((40, 22), (43, 20)), ((43, 20), (44, 19)), ((43, 21), (44, 21))],
}


def reach(hand, elbow=None):
    """An arm from his shoulder to hand, its claws closed round what it holds."""
    sh = (38, 19)
    el = elbow or ((sh[0] + hand[0]) / 2 + 1, max(sh[1], hand[1]) + 2)
    return [(sh, el), (el, hand), (hand, (hand[0] + 1, hand[1] - 1)), (hand, (hand[0] + 1, hand[1] + 1))]


def arm_cells(segs, dx=0, dy=0):
    cells = set()
    for a, b in segs:
        cells |= seg((a[0] + dx, a[1] + dy), (b[0] + dx, b[1] + dy))
    return cells


EYE_AT = (38, 3)
EYES = {   # (pupil, holes) in a box of 3 by 3 inside his skull, so its outline stays whole
    'dot':    ({(1, 1)}, {(1, 0), (0, 1), (2, 1), (1, 2)}),
    'happy':  (set(), {(0, 1), (1, 0), (2, 1)}),
    'closed': (set(), {(0, 1), (1, 2), (2, 1)}),
    'wide':   ({(1, 1)}, {(0, 0), (1, 0), (2, 0), (0, 1), (2, 1), (0, 2), (1, 2), (2, 2)}),
}


def mimus(eye='dot', mouth=False, bob=0, legs='stand', near=None, far=None, head_dy=0):
    """His cells. bob lowers all of him but his feet, head_dy his head besides;
    near and far are his arms, an ARMS name or a list of segments."""
    hd = bob + head_dy
    front = spans(HEAD_OPEN if mouth else HEAD, 0, hd) | neck(bob, head_dy) | spans(TORSO, 0, bob)
    (kn, an, bn, tn), (kf, af, bf, tf) = LEGS[legs] if isinstance(legs, str) else legs
    near_leg = leg((HIP_NEAR[0], HIP_NEAR[1] + bob), kn, an, bn, tn)
    far_leg = leg((HIP_FAR[0], HIP_FAR[1] + bob), kf, af, bf, tf)
    near = near or 'rest'
    far = far or near
    a = arm_cells(ARMS[near] if isinstance(near, str) else near, 0, bob)
    a_far = arm_cells(ARMS[far] if isinstance(far, str) else far, -3, bob + 1) - front
    ink = (far_leg - outline(near_leg) - front) | front | near_leg | a_far
    ink = (ink - (outline(a) - front)) | a
    pupil, holes = EYES[eye]
    ink -= {(EYE_AT[0] + x, EYE_AT[1] + hd + y) for x, y in holes}
    ink |= {(EYE_AT[0] + x, EYE_AT[1] + hd + y) for x, y in pupil}
    return ink


ASLEEP = {26: [(19, 28)], 27: [(13, 32)], 28: [(7, 34)], 29: [(1, 36)], 30: [(0, 38)], 31: [(6, 36), (38, 44)],
          32: [(13, 36), (38, 46)], 33: [(17, 35), (39, 47)], 34: [(19, 34), (40, 44)], 35: [(21, 23), (29, 33)]}


def asleep(breath=0):
    """Lying down, legs folded under, his neck laid forward and his head on
    the ground, eye shut."""
    ink = spans(ASLEEP)
    if breath:
        ink -= {(x, 26) for x in range(19, 29)}
    ink -= {(22, 34), (22, 33), (23, 32), (24, 31), (25, 31), (26, 31), (27, 32)}   # the folded thigh
    ink -= {(40, 32), (41, 33), (42, 33), (43, 32)}                                  # the eye, shut
    return ink


# ---------------------------------------------------------------- the season's hat
SEASONS = ['xmas', 'newyear', 'halloween']
# Each sits on his head, its bottom row on the head's top row (x 36 to 43).
HATS = {
    'xmas': ["WW............",
             "WWRR..........",
             "..RRRRR.......",
             "....RRRRRR....",
             ".....RRRRRRR..",
             "......WWWWWWWW"],
    'newyear': ["........Y.....",
                ".......YYY....",
                "........M.....",
                ".......AAA....",
                ".......MMM....",
                "......AAAAA...",
                "......MMMMM..."],
    'halloween': ["........GG....",
                  "......OOOOOO..",
                  ".....OOOOOOOO.",
                  ".....OYYOOYYO.",
                  ".....OOOOOOOO.",
                  ".....OYOYOYOO.",
                  "......OOOOOO.."],
}
HAT_COLOURS = {'W': INK, 'R': RED, 'Y': YELLOW, 'M': MAGENTA, 'A': AMBER, 'G': GREEN, 'O': ORANGE}


def hat(pic, season, dx, top, ink, flip=False):
    """The season's hat on a head whose top row is top, moved dx from where
    it is standing; flip tips it forward."""
    if not season:
        return
    rows = [r[::-1] for r in HATS[season]] if flip else HATS[season]
    colours = dict(HAT_COLOURS, W=ink)
    pic.put_map(arts(rows, 30 + dx, top - len(rows), colours))


# ---------------------------------------------------------------- what the scenes share
QUAVER = ["...###", "...#.#", "...#.#", "...#..", ".###..", "####..", ".##..."]
BEAMED = ["..######", "..#....#", "..#....#", "..#..###", "###.####", "###..##.", "##......"]


def note(pic, x, y, kind=0, colour=AMBER):
    pic.put(art(QUAVER if kind == 0 else BEAMED, x, y), colour, gap=True)


def headphones(pic, hd, colour=AMBER):
    """On his head: the cup over his ear, the band over the top."""
    cup = {(x, y + hd) for x in range(34, 37) for y in range(3, 7)}
    band = set(line((35, 2 + hd), (36, 0 + hd))) | set(line((36, 0 + hd), (40, -1 + hd))) | set(line((40, -1 + hd), (43, 1 + hd)))
    pic.put(band, GREY, gap=True)
    pic.put(cup, colour, gap=True)


def dancer(i, eye='happy', near=None, far=None, mouth=False):
    """Mimus dancing: up off the beat, down on it, stepping one foot then the other."""
    down = i % 2 == 1
    legs = 'crouch' if down else ('stepL' if i % 4 == 0 else 'stepR')
    return mimus(eye, mouth, bob=1 if down else 0, legs=legs, near=near, far=far, head_dy=1 if down else 0), down


# ---------------------------------------------------------------- 1 headphones
def scene_headphones(season, ink):
    out = []
    for i in range(4):
        p = Picture()
        m, down = dancer(i, 'closed', near='out' if down_of(i) else 'up', far='up' if down_of(i) else 'out')
        p.put(m, ink)
        hd = 1 if down else 0
        headphones(p, hd)
        hat(p, season, 0, 2 + hd - 2, ink)
        note(p, [52, 55, 50, 56][i], [8, 4, 2, 0][i] + hd)
        if i >= 2:
            note(p, 58, 12 - (i - 2) * 4, 1, CYAN)
        out.append(p)
    return out


def down_of(i):
    return i % 2 == 1


# ---------------------------------------------------------------- 2 DJ console
def scene_dj(season, ink):
    out = []
    for i in range(4):
        p = Picture()
        down = down_of(i)
        scratch = [0, 2, -1, 2][i]
        hand = (50 + scratch, 18 + (1 if down else 0))
        m = mimus('closed' if down else 'happy', False, bob=1 if down else 0, legs='crouch' if down else 'stand',
                  near=reach(hand), far=reach((46, 19 + (1 if down else 0))), head_dy=1 if down else 0)
        p.put(m, ink)
        hd = 1 if down else 0
        headphones(p, hd)
        hat(p, season, 0, hd, ink)
        # The console, its top at his chest, a platter at each end, lights and a crossfader between.
        top = 20
        body = {(x, y) for x in range(44, 83) for y in range(top + 1, 36)}
        p.put(body - {(x, y) for x in range(45, 82) for y in range(top + 2, 35)}, GREY, gap=True)
        p.put({(x, top) for x in range(43, 84)}, GREY)
        for cx in (52, 74):
            plate = disc(cx, top - 1.5, 6, 1.6)
            p.put(plate, AMBER, gap=True)
            turn = [(-4, 0), (0, -1), (4, 0), (0, 1)][(i + (0 if cx == 52 else 2)) % 4]
            p.put({(cx + turn[0], int(top - 1.5 + turn[1]))}, INK)
        lights = [MAGENTA, CYAN, GREEN, YELLOW, RED]
        for k, x in enumerate(range(47, 81, 7)):
            p.put({(x, 24), (x + 1, 24)}, lights[(k + i) % 5] if down or k % 2 == i % 2 else DARK)
        p.put({(x, 29) for x in range(56, 70)}, DARK)
        fader = 58 + (6 if down else 2)
        p.put({(fader, 28), (fader + 1, 28), (fader, 29), (fader + 1, 29), (fader, 30), (fader + 1, 30)}, INK)
        for x in (48, 51, 74, 77):
            p.put({(x, 32), (x, 33)}, AMBER if (x + i) % 2 else GREY)
        # his hand back on the platter
        p.put(arm_cells(reach(hand), 0, 0) & {(x, y) for x in range(44, 60) for y in range(10, top)}, ink)
        note(p, 76, [4, 1, 6, 3][i], i % 2)
        out.append(p)
    return out


# ---------------------------------------------------------------- 3 speakers
def speaker(p, x0, loud):
    p.put({(x, y) for x in range(x0, x0 + 17) for y in range(4, 36)
           if x in (x0, x0 + 16) or y in (4, 35)}, GREY, gap=True)
    p.put(set(ring(x0 + 8, 10, 2.5, 2.5, 6)), AMBER)
    r = 6.5 if loud else 5.2
    p.put(set(ring(x0 + 8, 24, r, r, 3)), AMBER)
    p.put(disc(x0 + 8, 24, 1.6 if loud else 1.1, 1.6 if loud else 1.1), AMBER)


def scene_speakers(season, ink):
    out = []
    for i in range(4):
        p = Picture()
        m, down = dancer(i, 'happy', near='up' if down_of(i) else 'out', far='out' if down_of(i) else 'up')
        p.put(m, ink)
        hat(p, season, 0, 2 + (1 if down else 0), ink)
        speaker(p, -22, down)
        speaker(p, 56, down)
        if down:
            # sound off the woofers, toward him
            for cx, inside in ((-14, lambda x: x > -5), (64, lambda x: x < 55)):
                for r in (11, 14):
                    p.put({c for c in ring(cx, 24, r, r, 2) if inside(c[0]) and abs(c[1] - 24) <= 6}, CYAN)
        out.append(p)
    return out


# ---------------------------------------------------------------- 4 saxophone
SAX = [".....##.....",
       "....##......",
       "...##.......",
       "..###.......",
       "..###.......",
       "..###.......",
       "..###.......",
       "..###.......",
       "..####......",
       "..####......",
       "..####......",
       "..####...##.",
       "...####.####",
       "...#########",
       "....#######.",
       ".....#####..",
       "......###..."]


def scene_sax(season, ink):
    out = []
    for i in range(4):
        p = Picture()
        down = down_of(i)
        b = 1 if down else 0
        # The sax hangs from his beak down in front of his chest, its bell turned up.
        sx, sy = 40, 6 + b
        low, high = (44, 17 + b), (46, 11 + b)
        m = mimus('closed', False, bob=b, legs='crouch' if down else ('stepL' if i == 0 else 'stepR'),
                  near=reach(low, (41, 21)), far=reach(high, (42, 16)), head_dy=0)
        p.put(m, ink)
        hat(p, season, 0, 2 + b, ink)
        p.put(art(SAX, sx, sy), GOLD, gap=True)
        p.put({(sx + 4, sy + 6), (sx + 4, sy + 8), (sx + 4, sy + 10)}, INK)
        p.put(arm_cells(reach(low, (41, 21))) & {(x, y) for x in range(41, 50) for y in range(0, 36)}, ink)
        p.put(arm_cells(reach(high, (42, 16)), -3, 1) & {(x, y) for x in range(41, 50) for y in range(0, 36)}, ink)
        note(p, 54, [10, 6, 2, 8][i], 0, AMBER)
        if i >= 2:
            note(p, 61, [0, 0, 4, 0][i], 1, CYAN)
        out.append(p)
    return out


# ---------------------------------------------------------------- 5 electric guitar
GUITAR = ["..........................HH",
          "........................HHH.",
          "......................NNN...",
          "....................NNN.....",
          "..................NNN.......",
          "................NNN.........",
          "..BBBB........NNN...........",
          ".BBBBBB.....NNN.............",
          "BBBBWWBBBBNNN...............",
          "BBBBWWWBBBBB................",
          "BBBBBBBBBBB.................",
          ".BBBBBBBBB..................",
          "..BBBBBB...................."]


def scene_guitar(season, ink):
    out = []
    for i in range(4):
        p = Picture()
        down = down_of(i)
        # On the beat his head goes down: a headbang.
        hd = 2 if down else 0
        strum = (40, 24 + (2 if down else -1))
        m = mimus('closed' if down else 'happy', down, bob=1 if down else 0, legs='crouch' if down else 'stepL',
                  near=reach(strum), far=reach((50, 18), (42, 17)), head_dy=hd - (1 if down else 0))
        p.put(m, ink)
        hat(p, season, 0, 2 + hd, ink)
        p.put_map(arts(GUITAR, 33, 14 + (1 if down else 0), {'B': RED, 'W': INK, 'N': WOOD, 'H': AMBER}), gap=True)
        p.put(arm_cells(reach(strum)) & {(x, y) for x in range(33, 48) for y in range(14, 30)}, ink)
        if down:
            p.put(set(line((60, 2), (63, 0))) | set(line((61, 5), (65, 4))) | set(line((60, 8), (64, 9))), YELLOW)
        out.append(p)
    return out


# ---------------------------------------------------------------- 6 drums
def scene_drums(season, ink):
    out = []
    for i in range(4):
        p = Picture()
        snare = down_of(i)      # the snare on the beat, the cymbal between
        hand = (46, 19) if snare else (50, 12)
        m = mimus('closed' if snare else 'happy', False, bob=1 if snare else 0, legs='crouch' if snare else 'stand',
                  near=reach(hand, (42, 20) if snare else (43, 15)), far='hold', head_dy=1 if snare else 0)
        p.put(m, ink)
        hat(p, season, 0, 2 + (1 if snare else 0), ink)
        # The bass drum face on, the snare at his chest, a cymbal on its stand.
        bass = disc(64, 27, 8, 8)
        p.put(bass, DARK, gap=True)
        p.put(set(ring(64, 27, 8, 8, 2)), AMBER)
        p.put(set(ring(64, 27, 3 if snare else 2, 3 if snare else 2, 8)), INK)
        p.put({(x, y) for x in range(45, 56) for y in (22, 23, 24, 25)}, RED, gap=True)
        p.put({(x, 21) for x in range(45, 56)}, INK)
        p.put(seg((50, 26), (50, 35)) | seg((47, 35), (53, 35)), GREY, gap=True)
        tilt = 0 if snare else 1
        p.put(set(line((52, 9 - tilt), (64, 9 + tilt))) | set(line((53, 10 - tilt), (63, 10 + tilt))), GOLD, gap=True)
        p.put(seg((58, 11), (58, 18)), GREY)
        # The stick from his hand.
        tip = (53, 21) if snare else (55, 9)
        p.put(set(line(hand, tip)), WOOD, gap=True)
        burst = [(-2, -2), (2, -2), (-3, 0), (3, 0)]
        at = (tip[0], tip[1] - 2) if snare else (tip[0] + 3, tip[1] - 2)
        p.put({(at[0] + dx, at[1] + dy) for dx, dy in burst}, YELLOW)
        out.append(p)
    return out


# ---------------------------------------------------------------- 7 microphone
def scene_microphone(season, ink):
    out = []
    for i in range(4):
        p = Picture()
        sing = down_of(i)
        legs = ['stepL', 'crouch', 'stepR', 'crouch'][i]
        m = mimus('closed' if sing else 'happy', sing, bob=1 if sing else 0, legs=legs,
                  near=reach((52, 19 + (1 if sing else 0))), far='out', head_dy=0)
        p.put(m, ink)
        hat(p, season, 0, 2 + (1 if sing else 0), ink)
        # The mic on its stand in front of his beak.
        p.put(disc(52, 5, 2.2, 2.2), GREY, gap=True)
        p.put({(51, 4), (53, 4), (52, 6)}, DARK)
        p.put(seg((52, 8), (52, 35)) | seg((48, 35), (56, 35)), GREY, gap=True)
        p.put(arm_cells(reach((52, 19 + (1 if sing else 0)))) & {(x, y) for x in range(44, 60) for y in range(10, 30)}, ink)
        if sing:
            note(p, 57, 2 - (i // 2) * 2, 1 if i == 1 else 0)
            note(p, 64, 8, 0, MAGENTA)
        else:
            note(p, 59, 0 - (i // 2) * 2, 0)
        out.append(p)
    return out


# ---------------------------------------------------------------- 8 disco ball
def scene_discoball(season, ink):
    out = []
    sparks = [[(-6, 24), (60, 20), (12, 32), (66, 30), (-8, 6), (62, 4)],
              [(-2, 30), (56, 26), (20, 33), (-10, 18), (-4, 2), (58, 12)],
              [(4, 22), (64, 26), (30, 33), (-8, 32), (0, 8), (66, 6)],
              [(8, 30), (58, 32), (24, 30), (-6, 14), (-10, 0), (54, 8)]]
    colours = [MAGENTA, CYAN, YELLOW, GREEN]
    for i in range(4):
        p = Picture()
        point = not down_of(i)
        # Off the beat, his arm up at the ball; on it, down.
        m, down = dancer(i, 'happy', near='up' if point else 'out', far='out', mouth=not point)
        p.put(m, ink)
        hat(p, season, 0, 2 + (1 if down else 0), ink)
        p.put(seg((54, -14), (54, -9)), GREY)
        ball = disc(54, -4, 4.5, 4.5)
        p.put({c for c in ball if (c[0] + c[1] + i) % 2 == 0}, INK, gap=True)
        p.put({c for c in ball if (c[0] + c[1] + i) % 2 == 1}, GREY)
        for k, (x, y) in enumerate(sparks[i]):
            c = colours[(k + i) % 4]
            p.put({(x, y - 1), (x - 1, y), (x + 1, y), (x, y + 1)} if (x + y) % 2 == 0 else {(x, y)}, c)
        out.append(p)
    return out


# ---------------------------------------------------------------- 9 keyboard
def scene_keyboard(season, ink):
    out = []
    for i in range(4):
        p = Picture()
        down = down_of(i)
        key = [50, 58, 54, 64][i]
        hand = (key, 18)
        m = mimus('closed' if down else 'happy', False, bob=1 if down else 0, legs='stand',
                  near=reach(hand), far=reach((key - 4, 19)), head_dy=1 if down else 0)
        p.put(m, ink)
        hat(p, season, 0, 2 + (1 if down else 0), ink)
        # A keyboard on its stand, black keys between the white, the one under his hand lit.
        kx, ky = 44, 19
        white = {(x, y) for x in range(kx, kx + 34) for y in (ky + 1, ky + 2)} - {(x, ky + 1) for x in range(kx + 2, kx + 34, 3)}
        p.put({(x, ky) for x in range(kx - 1, kx + 35)} | {(x, ky + 3) for x in range(kx - 1, kx + 35)}, GREY, gap=True)
        p.put(white, INK)
        p.put({(key, ky + 1), (key + 1, ky + 1), (key, ky + 2), (key + 1, ky + 2)}, AMBER)
        for lx in (kx + 4, kx + 29):
            p.put(seg((lx, ky + 4), (lx, 34)) | {(lx - 2, 35), (lx - 1, 35), (lx + 1, 35), (lx + 2, 35)}, GREY)
        p.put(arm_cells(reach(hand)) & {(x, y) for x in range(44, 80) for y in range(10, ky + 1)}, ink)
        note(p, 70, [6, 2, 8, 4][i] - 4, 1 if i == 2 else 0)
        out.append(p)
    return out


# ---------------------------------------------------------------- 10 boombox
BOOMBOX = ["......HHHHHHHHHH......",
           ".....H..........H.....",
           "AAAAAAAAAAAAAAAAAAAAAA",
           "A....................A",
           "A.....DDDDDDDDDD.....A",
           "A.....D........D.....A",
           "A.....DDDDDDDDDD.....A",
           "A....................A",
           "A....................A",
           "A....................A",
           "AAAAAAAAAAAAAAAAAAAAAA"]


def scene_boombox(season, ink):
    out = []
    walk = ['w0', 'w1', 'w2', 'w3']
    for i in range(4):
        p = Picture()
        down = down_of(i)
        bob = 0 if down else -1
        bx, by = 42, 9 + bob
        m = mimus('happy', not down, bob=bob, legs=walk[i], near=reach((bx + 7, by + 1), (43, 16)),
                  far=reach((bx + 4, by + 1), (40, 17)), head_dy=0)
        p.put(m, ink)
        hat(p, season, 0, 2 + bob, ink)
        box = arts(BOOMBOX, bx, by, {'A': AMBER, 'H': GREY, 'D': DARK})
        p.put_map(box, gap=True)
        r = 3.2 if down else 2.4
        for cx in (bx + 3.5, bx + 18.5):
            p.put(set(ring(cx, by + 7.5, r * 0.8, r, 6)), INK)
        p.put({(bx + 9 + (i % 2) * 2, by + 5), (bx + 12 - (i % 2) * 2, by + 5)}, AMBER)
        p.put(arm_cells(reach((bx + 7, by + 1), (43, 16))) & {(x, y) for x in range(40, 64) for y in range(by - 1, by + 3)}, ink)
        note(p, 66, [2, 0, 4, 1][i], i % 2)
        out.append(p)
    return out


# ---------------------------------------------------------------- 11 conductor
# The baton's tip in four-four, a frame a half-beat: the odd frames on the
# beat, down, left, right and up, the even ones on the way between.
BATON = [(52, 6), (52, 18), (48, 15), (45, 13), (51, 15), (59, 13), (55, 8), (52, 4)]


def conduct(p, i, ink, ox=0, oy=0, eye=None):
    tip = BATON[i % 8]
    hand = (44 + (tip[0] - 52) // 3, 15 + (tip[1] - 10) // 3)
    beat = i % 2 == 1
    m = mimus(eye or ('closed' if beat else 'happy'), False, bob=1 if beat else 0, legs='stand',
              near=reach(hand, (41, 19)), far='rest', head_dy=1 if beat and i % 8 == 1 else 0)
    p.put({(x + ox, y + oy) for x, y in m}, ink)
    p.put({(x + ox, y + oy) for x, y in line(hand, tip)}, INK, gap=True)
    p.put({(tip[0] + ox, tip[1] + oy)}, AMBER)
    return 1 if beat and i % 8 == 1 else 0


def scene_conductor(season, ink):
    out = []
    for i in range(8):
        p = Picture()
        hd = conduct(p, i, ink)
        hat(p, season, 0, 2 + (1 if i % 2 else 0) + hd, ink)
        # A music stand in front, its score lit.
        p.put({(x, y) for x in range(56, 70) for y in (16, 17, 18, 19)}, AMBER, gap=True)
        p.put({(x, 17) for x in range(58, 68, 2)} | {(x, 19) for x in range(57, 69, 3)}, DARK)
        p.put(seg((63, 20), (63, 35)) | seg((59, 35), (67, 35)), GREY, gap=True)
        note(p, 68, [4, 1, 6, 2, 5, 0, 7, 3][i], i % 3 == 1)
        out.append(p)
    return out


# ---------------------------------------------------------------- 12 orchestra
# A small Mimus, 16 cells by 12, facing left at the conductor.
MINI = [row[::-1] for row in [
    "..........###...",
    ".........######.",
    ".........###....",
    "..........##....",
    ".........##.....",
    "........###.....",
    "...##########...",
    "###########.....",
    "....#######.#...",
    ".....#...#..#...",
    ".....#...#......",
    "....##..##......",
]]


def mini(p, ox, oy, ink, bob=0):
    cells = {(ox + x, oy + y + (bob if y < 9 else 0)) for y, r in enumerate(MINI) for x, c in enumerate(r) if c == '#'}
    cells -= {(ox + 5, oy + 1 + bob)}
    p.put(cells, ink, gap=True)


# Their instruments, in front of a small Mimus at (ox, oy) in frame i.
def violin(p, ox, oy, i, b):
    p.put_map(arts(["..WW", ".WWW", "WWW.", "WW.."], ox - 2, oy + 3 + b, {'W': WOOD}), gap=True)
    d = (i % 2) * 3
    p.put(set(line((ox - 4 + d, oy + 9 + b), (ox + 3 + d, oy + 2 + b))), INK)


def cello(p, ox, oy, i, b):
    p.put_map(arts([".WW.", ".WW.", "WWWW", "WWWW", "WWWW", ".WW.", "..#."], ox - 4, oy + 4, {'W': WOOD, '#': GREY}), gap=True)
    p.put(seg((ox - 7, oy + 8 + i % 2), (ox + 1, oy + 8 + i % 2)), INK)


def flute(p, ox, oy, i, b):
    p.put(seg((ox - 8, oy + 3 + b), (ox + 1, oy + 3 + b)), INK, gap=True)
    p.put({(ox - 6, oy + 3 + b), (ox - 4, oy + 3 + b)}, DARK)


def clarinet(p, ox, oy, i, b):
    p.put(set(line((ox + 1, oy + 3 + b), (ox - 2, oy + 10 + b))), DARK, gap=True)
    p.put({(ox - 3, oy + 10 + b), (ox - 2, oy + 10 + b), (ox - 1, oy + 10 + b)}, GREY)


def trumpet(p, ox, oy, i, b):
    up = i % 2
    p.put(seg((ox - 6, oy + 2 + b - up), (ox + 1, oy + 2 + b - up)) | seg((ox - 7, oy + 1 + b - up), (ox - 7, oy + 3 + b - up)), GOLD, gap=True)


def trombone(p, ox, oy, i, b):
    out = 3 * (i % 2)
    slide = seg((ox - 7 - out, oy + 2 + b), (ox + 1, oy + 2 + b)) | seg((ox - 7 - out, oy + 4 + b), (ox - 2, oy + 4 + b))
    p.put(slide | seg((ox - 7 - out, oy + 2 + b), (ox - 7 - out, oy + 4 + b)) | seg((ox - 4, oy + 1 + b), (ox - 4, oy + 5 + b)), GOLD, gap=True)


def timpani(p, ox, oy, i, b):
    p.put_map(arts(["AAAAAAA", "AAAAAAA", ".AAAAA.", "..AAA..", "..G.G.."], ox - 8, oy + 7, {'A': ORANGE, 'G': GREY}), gap=True)
    stick = [(ox - 3, oy + 4), (ox - 1, oy + 6)] if i % 2 else [(ox - 5, oy + 3), (ox - 2, oy + 5)]
    p.put(set(line(*stick)), WOOD)


def horn(p, ox, oy, i, b):
    p.put(set(ring(ox - 3, oy + 6 + b, 3, 3, 10)) | {(ox - 3, oy + 6 + b)}, GOLD, gap=True)


def harp(p, ox, oy, i, b):
    frame = set(line((ox - 1, oy - 2), (ox - 1, oy + 11))) | set(line((ox - 1, oy - 2), (ox - 9, oy + 3))) | set(line((ox - 9, oy + 3), (ox - 9, oy + 11))) | seg((ox - 9, oy + 11), (ox - 1, oy + 11))
    p.put(frame, GOLD, gap=True)
    p.put({(x, y) for x in range(ox - 7, ox - 1, 2) for y in range(oy + 1 + (ox - 1 - x) // 2, oy + 11)}, INK if i % 2 else GREY)


def scene_orchestra(season, ink):
    """Mimus on a podium, conducting fifteen small ones on three tiers."""
    out = []
    tiers = [(4, 78, [harp, trumpet, trombone, trumpet, timpani]),
             (19, 72, [horn, clarinet, flute, flute, cello]),
             (34, 66, [violin, violin, violin, violin, cello])]
    for i in range(8):
        p = Picture()
        hd = conduct(p, i, ink, 0, 8)
        hat(p, season, 0, 10 + (1 if i % 2 else 0) + hd, ink)
        p.put({(x, y) for x in range(8, 40) for y in range(44, 49)} - {(x, y) for x in range(9, 39) for y in range(45, 48)}, AMBER, gap=True)
        for oy, x0, kinds in tiers:
            p.put({(x, oy + 12) for x in range(x0 - 10, 196)}, AMBER)
            for k, play in enumerate(kinds):
                ox, b = x0 + k * 24, (i + k) % 2
                mini(p, ox, oy, ink, bob=b)
                play(p, ox, oy, i, b)
        note(p, 86 + (i * 9) % 40, [0, -2, 1, -1, 0, -2, 1, -1][i] - 4, i % 3 == 0)
        note(p, 160 - (i * 7) % 30, [-1, 1, -2, 0, -1, 1, -2, 0][i] - 4, i % 3 == 1, CYAN)
        out.append(p)
    return out


# ---------------------------------------------------------------- asleep and running
Z_SMALL = [".###", "...#", "..#.", ".###"]
Z_BIG = ["#####", "...#.", "..#..", ".#...", "#####"]


def sprite_sleep(season, ink):
    out = []
    for i in range(4):
        p = Picture()
        p.put(asleep(i % 2), ink)
        # His head lies on the ground: the hat on it, tipped forward.
        hat(p, season, 2, 31, ink, flip=True)
        zs = [(Z_SMALL, 48, 26), (Z_SMALL, 52, 20), (Z_BIG, 56, 13)]
        for k, (z, x, y) in enumerate(zs):
            if (i + 4 - k) % 4 < 3:
                p.put(art(z, x, y - (i % 2)), LAVENDER, gap=True)
        out.append(p)
    return out


def sprite_run(season, ink):
    out = []
    for k in range(4):
        p = Picture()
        bob = -1 if k % 2 else 0
        p.put(mimus('dot', False, bob=bob, legs=run_legs(k, bob), near='hold', far='hold', head_dy=1), ink)
        hat(p, season, 0, 3 + bob, ink)
        out.append(p)
    return out


SCENES = [('headphones', scene_headphones), ('dj', scene_dj), ('speakers', scene_speakers), ('sax', scene_sax),
          ('guitar', scene_guitar), ('drums', scene_drums), ('microphone', scene_microphone),
          ('discoball', scene_discoball), ('keyboard', scene_keyboard), ('boombox', scene_boombox),
          ('conductor', scene_conductor), ('orchestra', scene_orchestra)]


# ---------------------------------------------------------------- GIFs
def bounds(pictures):
    xs = [x for p in pictures for (x, y) in p.c]
    ys = [y for p in pictures for (x, y) in p.c]
    return min(xs), min(ys), max(xs), max(ys)


def save(pictures, path, cell, box, ms):
    """The pictures as a GIF, each lit cell a square of cell - 1 px, the rest
    transparent. box is the cells it covers, the same for every season so
    each is drawn at one size."""
    x0, y0, x1, y1 = box
    w, h = (x1 - x0 + 3) * cell, (y1 - y0 + 3) * cell
    colours = sorted({c for p in pictures for c in p.c.values()})
    palette = [0, 0, 0] + [v for c in colours for v in c]
    index = {c: k + 1 for k, c in enumerate(colours)}
    frames = []
    for p in pictures:
        img = Image.new('P', (w, h), 0)
        img.putpalette(palette + [0] * (768 - len(palette)))
        for (x, y), c in p.c.items():
            X, Y = (x - x0 + 1) * cell, (y - y0 + 1) * cell
            img.paste(index[c], (X, Y, X + cell - 1, Y + cell - 1))
        frames.append(img)
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=ms, loop=0, disposal=2, transparency=0, optimize=False)


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'server', 'assets', 'screensavers', 'auror')
    seasons = [''] + SEASONS
    suffix = lambda s: '-' + s if s else ''
    for name, draw in SCENES:
        every = {s: draw(s, INK) for s in seasons}
        box = bounds([p for ps in every.values() for p in ps])
        for s, ps in every.items():
            save(ps, os.path.join(out, 'mimus-%s%s-dark.gif' % (name, suffix(s))), SAVER_CELL, box, BEAT)
    for name, draw, cell, ms, themes in (('sleep', sprite_sleep, SAVER_CELL, 700, {'': ('dark', 'light')}),
                                         ('run', sprite_run, HOME_CELL, 100, None)):
        every = {(s, t): draw(s, INK if t == 'dark' else INK_LIGHT) for s in seasons for t in ('dark', 'light')
                 if t == 'dark' or themes is None or s in themes}
        box = bounds([p for ps in every.values() for p in ps])
        for (s, t), ps in every.items():
            save(ps, os.path.join(out, 'mimus-%s%s-%s.gif' % (name, suffix(s), t)), cell, box, ms)
    print('%d scenes, asleep and running, each in %d seasons, in %s' % (len(SCENES), len(SEASONS), os.path.normpath(out)))


if __name__ == '__main__':
    main()
