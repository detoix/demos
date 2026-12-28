"""Podhale pasture shelter. Dimensions are in metres, with +Y facing the trail."""
from math import atan2, cos, sin, radians, tau
from random import Random

from mathutils import Vector


def build_hut(Bundle, bed):
    mesh = Bundle("timber")
    pick = Random(48613).uniform
    hardware = Random(9516).uniform
    drift = Random(60133).uniform
    grain = Random(27301)
    split = Random(88323).uniform
    yaw = radians(15)
    across, front, up = Vector((cos(yaw), sin(yaw), 0)), Vector((-sin(yaw), cos(yaw), 0)), Vector((0, 0, 1))
    base = Vector((-6.5, -21, bed(-6.5, 21)))
    oak = Vector((.136, .087, .055))
    pine = Vector((.216, .153, .105))
    old = Vector((.112, .094, .081))
    slate = Vector((.087, .086, .083))
    inside = Vector((.009, .008, .007))
    snow = Vector((.67, .765, .89))

    def world(p):
        return base + across*p.x + front*p.y + up*p.z

    def face(points, colour, axis=None, light=None, finish="timber", offset=None, uv=None):
        # Split each arris for hard normals. UV0 follows the batten or log grain.
        points = list(map(Vector, points))
        tangent = (points[1] - points[0]).normalized()
        normal = tangent.cross(points[-1] - points[0]).normalized()
        v = tangent if axis is None else axis
        u = normal.cross(v)
        # Select one of the scan's twelve planks per beam face. Keep each
        # edge inside the wood so a texture seam cannot cut across the log.
        part = mesh.part(finish)
        if offset is None:
            offset = (hardware if finish == "iron" else pick)(0, 4)
        first = len(part.vertices)
        span = [u.dot(p) for p in points]
        left, right = min(span), max(span)
        if finish == "timber" and uv is None:
            # The conspicuous knots on boards 2, 3, 6 and 11 repeat several
            # times along a wall. Save these for the short pieces and end cuts.
            along = [v.dot(p) for p in points]
            length = max(along)-min(along)
            long = length > 1.5
            board = grain.choice((0, 1, 4, 5, 7, 8, 9, 10)) if long else grain.randrange(12)
            lane = (board+.5)/12
            scale = grain.uniform(.046, .059) / max(.15, right-left)
            speed = grain.uniform(.31, .49) if long else grain.uniform(.47, .76)
            speed *= grain.choice((-1, 1))
            skew = grain.uniform(-.011, .011) / max(.2, length)
            middle = .5*(max(along)+min(along))
            uv = [(offset+x*speed, lane-(y-.5*(left+right))*scale + (x-middle)*skew)
                  for x, y in zip(along, span)]
        for i, p in enumerate(points):
            pos = world(p)
            part.vertices.append(pos)
            tone = colour * (light[i] if light else 1)
            if finish in ("stone", "timber") and p.z < 1:
                damp = max(0, min(1, 1 - (pos.z - bed(pos.x, -pos.y)) * 3.8))
                tone = tone.lerp(Vector((.054, .05, .037)), .34*damp) * (1 - .41*damp)
            part.paint.append((*tone, 1.))
            part.uv.append(uv[i] if uv else (offset + span[i], v.dot(p)))
        part.faces.append(tuple(range(first, len(part.vertices))))

    def cut_end(rim, colour, side, top):
        # Crop the curved growth lines around a knot in the 512px deck scan.
        # Turn the crop with the check so the sawn end has its own grain.
        cx, cy = grain.choice(((72, 151), (234, 151), (418, 151), (282, 106), (457, 106), (68, 492)))
        angle = pick(0, tau)
        center = sum(rim, Vector()) / len(rim)
        right = side*cos(angle) + top*sin(angle)
        vertical = top*cos(angle) - side*sin(angle)
        radius = max((p-center).length for p in rim)
        pith = center + right*split(-.24, .24)*radius + vertical*split(-.15, .15)*radius
        def coords(p):
            d = (p-pith)/radius
            return ((cx + 28*right.dot(d))/512, (cy + 12*vertical.dot(d))/512)

        # A drying check tapers into the heartwood. Split the face itself
        # so the fine dark wedge cannot flicker against the cut surface.
        check = grain.randrange(len(rim)) if split(0, 1) < .46 else -1
        for i, b in enumerate(rim):
            a = rim[i-1]
            if i == check:
                t = split(.17, .71)
                edge = [a, a.lerp(b, t), a.lerp(b, t+split(.054, .123)), b]
            else:
                edge = [a, b]
            for j, (start, end) in enumerate(zip(edge, edge[1:])):
                points = [pith, start, end]
                shade = .13 if j == 1 else 1.
                face(points, colour*shade, light=[1., .77, .77], uv=list(map(coords, points)), offset=0)

    def beam(start, end, width, height, colour, scribed=False, finish="timber"):
        axis = (Vector(end) - Vector(start)).normalized()
        side = axis.cross(up).normalized() if abs(axis.z) < .99 else Vector((1, 0, 0))
        outer = axis.cross(side)
        section = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        if scribed:
            section = [(-.68, -1), (.68, -1), (1, -.73), (1, .74),
                       (.72, 1), (-.68, 1), (-1, .73), (-1, -.69)]
        offsets = [side*(w*width/2) + outer*(h*height/2) for w, h in section]
        lo = [Vector(start)+d for d in offsets]
        hi = [Vector(end)+d for d in offsets]
        variation = hardware if finish == "iron" else pick
        for j in range(len(offsets)):
            shade = (.61 if scribed and j % 4 == 1 else 1) * variation(.86, 1.06)
            face([lo[j-1], lo[j], hi[j], hi[j-1]], colour*shade, axis, finish=finish)
        if scribed:
            endgrain = colour.lerp(pine, .35)
            cut_end(lo[::-1], endgrain, side, outer)
            cut_end(hi, endgrain, side, outer)
        else:
            face(lo[::-1], colour, finish=finish)
            face(hi, colour, finish=finish)

    # Dry-laid stone sill, partially buried on the uphill side.
    for sign in (-1, 1):
        for i in range(10):
            x = -2.46 + .492*i
            beam((x, sign*3.3, -.185), (x+.505, sign*3.3, -.185),
                 pick(.29, .41), pick(.56, .64), slate*pick(.52, 1.1), finish="stone")
        for i in range(14):
            y = -3.27 + .466*i
            beam((sign*2.3, y, -.19), (sign*2.3, y+.478, -.19),
                 pick(.28, .4), pick(.56, .66), slate*pick(.51, .95), finish="stone")

    # The courses rest on continuous dark packing. Uneven blocks still
    # stand proud, while the gaps show mortar rather than daylight.
    for sign in (-1, 1):
        for x, y, dx, dy in [(2.34*sign, 0, 0, 3.39*sign), (0, 3.33*sign, -2.37*sign, 0)]:
            face([(x+dx, y+dy, -.58), (x-dx, y-dy, -.58),
                  (x-dx, y-dy, .24), (x+dx, y+dy, .24)][::-1],
                 slate*.58, finish="stone", offset=.22)
    # Notched courses. Short returns interlock at the corners. The jambs
    # interrupt the front wall and a narrow light opens over the woodpile.
    for i in range(11):
        z = .219 + .205*i
        shade = 1 - .22*(i == 0) - .47*(i/10)**4
        for sign in (-1, 1):
            y = 3.3*sign
            span = pick(2.51, 2.67)
            front_logs = [(-span, -.89), (.31, span)] if sign == 1 and i < 9 else [(-span, span)]
            for left, right in front_logs:
                beam((left, y, z), (right, y, z), pick(.201, .23), .209,
                     oak.lerp(old, pick(0, .9))*shade*pick(.74, 1.25), True)
            x = sign*2.3
            length = pick(3.55, 3.67)
            sidings = [(-length, .99), (1.85, length)] if sign == 1 and 5 <= i <= 7 else [(-length, length)]
            for back, tip in sidings:
                beam((x, back, z+.097), (x, tip, z+.097), pick(.2, .23), .209,
                     pine.lerp(old, pick(.4, 1))*shade*pick(.56, 1.12), True)

    # Vertical sawn boards with an open smoke vent under the ridge.
    for sign in (-1, 1):
        y = 3.34*sign
        # Dark backing boards close the triangle between the sawn ends and roof.
        triangle = [(-2.51, 3.25*sign, 2.3), (0, 3.25*sign, 5.3), (2.51, 3.25*sign, 2.3)]
        face(triangle if sign > 0 else triangle[::-1], old*.41)
        for j in range(-13, 14):
            x = j*.172
            h = 5.29 - 1.15*(abs(x)+.05)
            beam((x, y, 2.29), (x, y, min(3.65, h) if abs(j) <= 1 else h),
                 .17, .082, old*pick(.56, 1.3))
        beam((-2.54, sign*3.42, 2.325), (2.54, sign*3.42, 2.325), .13, .157, oak*.58)
        beam((0, sign*3.22, 3.58), (0, sign*3.22, 4.93), .61, .09, inside)
        for x in (-1, 1):
            beam((x*.28, sign*3.408, 3.6), (x*.28, sign*3.408, 4.94), .057, .065, oak*.7)
        beam((-.336, sign*3.41, 3.64), (.336, sign*3.41, 3.64), .13, .062, pine*.74)

    # Shallow, faceted sun rays on the front gable below the smoke vent.
    hub = Vector((0, 3.376, 2.48))
    for j in range(13):
        angle = (j+.5)*tau/26
        ray = Vector((cos(angle), 0, sin(angle)))
        wing = Vector((-sin(angle), 0, cos(angle))) * .048
        crest = hub + ray*.39 + Vector((0, .044, 0))
        tip = hub + ray*(.76 if j%2 == 0 else .63)
        rim = [hub + ray*.123, hub + ray*.47 + wing, tip, hub + ray*.47 - wing]
        for i in range(4):
            face([rim[i-1], rim[i], crest], pine*(.95 if i in (1, 2) else .52), ray, offset=j*.27)

    # Recessed opening, heavy door hung a hand's breadth out of square.
    beam((-.29, 3.12, .07), (-.29, 3.12, 2), 1.38, .08, inside)
    for x in (-.87, .29):
        beam((x, 3.4, .11), (x, 3.4, 2.1), .15, .16, old*1.12)
    beam((-.99, 3.42, 1.995), (.41, 3.42, 1.995), .2, .15, oak*.83)
    beam((-.98, 3.5, .102), (.4, 3.5, .102), .42, .145, old)
    beam((-1.03, 3.85, -.009), (.43, 3.85, -.009), .36, .143, slate*1.2, finish="stone")
    for j in range(6):
        x, y = -.711+.143*j, 3.36+.027*j
        beam((x, y, .17), (x, y, 1.925), .14, .062, oak*pick(.53, .88))
    for z in (.39, 1.71):
        beam((-.8, 3.4, z), (.09, 3.566, z), .043, .092, pine*.62)
    beam((-.753, 3.424, .435), (.027, 3.57, 1.674), .043, .082, oak*.88)
    beam((2.29, 1.42, 1.135), (2.29, 1.42, 1.91), .06, .94, Vector((.014, .022, .027)), finish="glass")
    for y in (.987, 1.42, 1.853):
        beam((2.42, y, 1.17), (2.42, y, 1.89), .11, .047 if y == 1.42 else .1, old)
    for z in (1.22, 1.84):
        beam((2.44, .901, z), (2.44, 1.94, z), .17, .086, oak)

    # Forged hinge straps follow the skew of the door. Their pins are
    # fixed on the left jamb. The latch projects beyond the opposite edge.
    iron = Vector((.082, .063, .052))
    for z in (.39, 1.71):
        beam((-.861, 3.445, z), (-.41, 3.529, z), .017, .045, iron, finish="iron")
        beam((-.85, 3.45, z-.066), (-.85, 3.45, z+.066), .042, .046, iron, finish="iron")
        for x in (-.731, -.49):
            y = 3.445 + .186*(x+.861)
            beam((x, y+.006, z), (x, y+.016, z), .021, .021, iron*1.8, finish="iron")
    beam((-.14, 3.575, 1.01), (.272, 3.59, 1.01), .036, .032, iron, finish="iron")
    beam((-.108, 3.556, .97), (-.108, 3.556, 1.054), .05, .091, iron, finish="iron")

    # Stacked short split logs, rough bark and pale cut ends.
    for row in range(7):
        for j in range(15-row//2):
            radius = pick(.064, .079)
            y = -1.65 + j*.142 + .063*(row//2) + .05*(row%2) + split(-.008, .008)
            z = .028 + row*.118 + pick(-.009, .009)
            x = pick(2.76, 2.885)
            start = pick(0, tau)
            # A broad axe face on one or two sides, bark on the curved back.
            # The cut planes are slightly oblique where the saw ran out.
            flats = grain.choice((0, 1, 1, 2))
            slope = split(-.16, .16)
            rim = []
            for k in range(6):
                angle = start+k*tau/6
                r = radius * (split(.55, .72) if k < flats else split(.92, 1.13))
                dy, dz = r*cos(angle), r*sin(angle)
                rim.append(Vector((x+slope*dz, y+dy, z+dz)))
            wood = pine.lerp(old, split(.04, .59))*pick(.88, 1.8)
            cut_end(rim, wood, Vector((0, 1, 0)), Vector((slope, 0, 1)).normalized())
            for k in range(6):
                a, b = rim[k-1], rim[k]
                if row == 6 or j == 0 or j == 14-row//2 or max(a[2], b[2]) > z:
                    tone = pine*.68 if flats and k <= flats else oak*split(.32, .62)
                    face([b, a, (2.35, *a[1:]), (2.35, *b[1:])], tone, Vector((1, 0, 0)),
                         light=[1., 1., .54, .54])

    # A thin drift bridges the top logs with a rolled edge over the cut ends.
    def snow_strip(rows, reverse=False, soil=None):
        cap = mesh.part("snow")
        start = len(cap.vertices)
        width = len(rows[0])
        for j, row in enumerate(rows):
            for i, (p, shade) in enumerate(row):
                cap.vertices.append(world(Vector(p)))
                colour = snow*shade if soil is None else soil.lerp(snow, shade)
                cap.paint.append((*colour, 1.))
                if i and j:
                    v = start + j*width+i
                    face_ids = (v-width-1, v-width, v, v-1)
                    cap.faces.append(face_ids[::-1] if reverse else face_ids)
                    cap.uv.extend(((k-start) % width, (k-start) // width) for k in cap.faces[-1])

    pile = []
    for j in range(34):
        t = j/33
        y = -1.5 + 1.66*t
        thaw = max(0, sin(19*t+.6))**4
        outer = 2.85 + .035*sin(j*.91) + drift(-.021, .021) - .105*thaw
        h = .831 + .046*sin(t*4.12) + .037*sin(t*10) + drift(-.017, .017)
        h -= .12*(2*t-1)**8
        h -= .038*thaw
        lip = .096 + .036*sin(31*t) + .014*sin(51*t)
        pile.append([((2.44, y, .724), .67), ((2.61, y, h+.034), .91),
                     ((outer-.06, y, h+.019), .97-.1*thaw), ((outer, y, h-.017), .89-.14*thaw),
                     ((outer-.045, y, h-lip), .56)])
    snow_strip(pile)

    # Follow the woodpile's returns explicitly. Bridging from the logs to the
    # recessed wall would stretch a sheet of snow over the inside corners.
    soil = Vector((.068, .051, .038))
    for x, y, dx, dy, depth in [(2.38, -3.48, 0, 1.77, .23), (2.38, -1.71, .44, 0, .16),
                                (2.82, -1.71, 0, 2.12, .17), (2.82, .41, -.44, 0, .16),
                                (2.38, .41, 0, 3.1, .24), (-2.38, 3.47, 0, -6.94, .2),
                                (-2.39, -3.4, 4.77, 0, .23), (2.43, 3.41, -1.91, 0, .2),
                                (-1.24, 3.41, -1.19, 0, .16)]:
        ledge = []
        outward = Vector((dy, -dx, 0)).normalized()
        length = abs(dx)+abs(dy)
        steps = round(length / (.046 if x > 2.3 else .105))
        for j in range(steps+1):
            t = j/steps
            p = Vector((x+t*dx, y+t*dy, 0))
            s = t*length
            size = .64 + .32*sin(5*s+x) + .22*sin(14*s+y) + drift(-.16, .16)
            size = max(.06, size) * min(1, .1+9*s, .1+9*(length-s))
            row = []
            # Sink thin patches beneath the sampled terrain. Debris darkens
            # the last few centimetres as the crust melts down into the soil.
            for d, lift, tone in [(-.14, -.1, .13), (.23, .42, .62), (.52, .31, .76),
                                  (.84, .19, .56), (1.11, .065, .24), (1.31, -.09, .04)]:
                q = p+outward*(d*size*depth)
                w = world(q)
                height = lift*size*depth + drift(-.008, .008) - .009
                q.z = bed(w.x, -w.y)-base.z + height
                shade = tone*min(1, .34+size) + drift(-.12, .12)
                row.append((q, max(0, min(shade, 35*height+.07))))
            ledge.append(row)
        snow_strip(ledge, soil=soil)

    # Shingle courses descend from the ridge. Uneven butts and a darker
    # head on every shingle let each lap catch light at a distance.
    for side in (-1, 1):
        def roof(x, y, lift=0):
            return Vector((side*x, y, 5.31 - 1.15*x + lift))

        def cover(points, colour, light=None):
            if side < 0:
                points = points[::-1]
                if light:
                    light = light[::-1]
            face(points, colour, light=light)

        cover([roof(0, -3.96), roof(3, -3.96), roof(3, 4.16), roof(0, 4.16)], old*.35)
        cover([roof(0, 4.16, -.045), roof(3, 4.16, -.045), roof(3, -3.96, -.045),
               roof(0, -3.96, -.045)], oak*.25)
        for row in range(14):
            x = 3*row/14
            y = -3.96
            while y < 4.16:
                nxt = min(4.16, y+pick(.16, .263))
                if nxt > 4.1:
                    nxt = 4.16
                edge = x + 3/14 + pick(-.012, .012)
                cover([roof(x, y, .012), roof(edge, y, .045), roof(edge, nxt, .045), roof(x, nxt, .012)],
                      slate.lerp(oak, pick(.04, .39))*pick(.63, 1.32), [.41, 1, .97, .44])
                y = nxt
        for y in (-3.95, 4.12):
            beam(roof(0, y, -.068), roof(3.05, y, -.068), .126, .16, pine*.72)
            beam(roof(-.23, y, .02), roof(.48, y, .02), .14, .124, old*.83)
        beam(roof(2.97, -3.94, -.061), roof(2.97, 4.141, -.061), .102, .16, old)
        for j in range(12):
            y = -3.76 + .694*j
            beam(roof(2.04, y, -.16), roof(2.96, y, -.16), .104, .12, oak*.55)

        # Share the snow vertices along both axes. Wind rounds the crown,
        # then the sheet thins into a shaded, irregular lip above the shingles.
        rows = []
        for j in range(61):
            y = -3.94 + 8.04*j/60
            edge = 2.05 + .41*sin(1.42*y+side) + .25*sin(2.44*y-.7*side)
            edge += .078*sin(5.3*y+side) + pick(-.043, .043)
            edge = min(2.94, edge - .36*(abs(j-30)/30)**5)
            # Narrow channels follow the slope down into dark, wet scallops.
            thaw = max(0, .64*sin(11*y+side) + .36*sin(3.1*y+side))**2
            edge -= .23*thaw
            rise = .194 + .042*sin(y*1.63) + pick(-.009, .009) - .057*thaw
            rows.append([(roof(0, y, .21+.031*sin(y)), 1.),
                         (roof(.43*edge, y, rise+.056), .98-.05*thaw),
                         (roof(.72*edge, y, rise+.024), .97-.09*thaw),
                         (roof(edge-.19, y, rise), .94-.13*thaw),
                         (roof(edge-.042, y, .077+.38*rise), .91-.19*thaw),
                         (roof(edge+.012, y, .091-.028*thaw), .76-.16*thaw),
                         (roof(edge-.014, y, .012), .53)])
        snow_strip(rows, reverse=side < 0)
        # Close the ends facing the gables so the cap reads as a volume.
        for row, sign in ((rows[0], -1), (rows[-1], 1)):
            for (p, _), (q, _) in zip(row, row[1:-1]):
                ends = [p, q, roof(abs(q.x), q.y, .015), roof(abs(p.x), p.y, .015)]
                if sign*side < 0:
                    ends.reverse()
                face(ends, snow*.74, finish="snow", offset=0)
    # Match the wall courses, door brace, first tread and stack of split logs.
    mesh.boxes.extend([
        (world(Vector((0, 0, 1.56))), (2.49, 3.49, 1.94), yaw, "walls"),
        (world(Vector((-.29, 3.5, 1.04))), (.62, .08, .96), yaw, "door"),
        (world(Vector((-.29, 3.78, -.03))), (.72, .25, .12), yaw, "step"),
        (world(Vector((2.61, -.66, .33))), (.27, 1.07, .46), yaw, "logs"),
    ])
    mesh.publish("pasture-hut")

    # Two irregular lengths of split rail along the pasture lip. Their ends
    # lean away from the footpath and are braced on the meadow side.
    def local(x, z):
        d = Vector((x, -z, bed(x, z))) - base
        return Vector((d.dot(across), d.dot(front), d.z))

    for name, count, start, end in [
        ("west", 8, (-16, -3), (-2.9, 8.3)),
        ("east", 7, (1.4, 9), (16, 16)),
    ]:
        mesh = Bundle("timber")
        posts = []
        gate = count if name == "west" else 0
        for j in range(count+1):
            t = j/count
            x, z = (s + t*(e-s) for s, e in zip(start, end))
            if 0 < j < count:
                x += pick(-.12, .12)
                z += pick(-.2, .2)
            foot = local(x, z)
            tilt = Vector((pick(-.13, .11), pick(-.09, .11), pick(.92, 1.16)))
            if j == gate:
                tilt = Vector((.035, .006, 1.27))
            if j == 4:
                tilt += Vector((.21, -.18, -.35))
            head = foot + tilt
            w = .162 if j == gate else pick(.098, .138)
            beam(foot-up*.23, head, w, w*.85, old*pick(.52, 1.17), True)
            if j % 4:
                beam(head-up*.014, head+up*pick(.016, .041), w, w*.93, snow*.91, finish="snow")
            posts.append((foot, tilt))

        for j, ((p, t), (q, u)) in enumerate(zip(posts, posts[1:])):
            # Bridge the actual post feet, leaving the gate clear.
            span = q - p
            high = max(p.z + t.z, q.z + u.z)
            low = min(p.z, q.z) - .18
            center = (p+q)*.5
            center.z = (low+high)*.5
            half = (span.xy.length*.5 + .08, .12, (high-low)*.5)
            mesh.boxes.append((world(center), half, yaw + atan2(span.y, span.x), "rail"))
            axis = span.normalized()
            offset = axis.cross(up).normalized() * (-.076 if j % 2 else .076)
            for level in (.355, .786):
                if j == 2 and level < .4:
                    continue
                a = p + t*level + offset - axis*pick(.09, .19)
                b = q + u*level + offset + axis*pick(.09, .19)
                if j == (3 if name == "west" else 5) and level > .4:
                    b = a.lerp(b, .84)
                    b.z = p.z + .064
                beam(a, b, .053, pick(.085, .118), old.lerp(oak, pick(0, .66))*pick(.72, 1.35))
                if level > .4 and j != 2:
                    beam(a.lerp(b, pick(.04, .42))+up*.057, a.lerp(b, pick(.59, .95))+up*.057,
                         .061, .031, snow*.88, finish="snow")
            if j == gate or j+1 == gate:
                foot, tilt = posts[gate]
                other = q if j == gate else p
                beam(foot+tilt*.74, foot.lerp(other, .56)-up*.08, .083, .091, oak*.68)
        mesh.publish("pasture-" + name)
