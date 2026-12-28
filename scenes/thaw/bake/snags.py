"""One flood-thrown alder on the shingle and one still clinging to the cut."""
from math import hypot, sin, cos, tau
from random import Random
from mathutils import Vector


def build_snags(Bundle, bed):
    rng = Random(90638)
    pick = rng.uniform
    k = hypot(1, .62)
    along = Vector((1/k, -.62/k, 0))
    across = Vector((.62/k, 1/k, 0))
    up = Vector((0, 0, 1))
    bark = Vector((.061, .041, .033))
    split = Vector((.295, .218, .147))
    silver = Vector((.208, .181, .155))
    snow = Vector((.71, .8, .91))

    def foot(s, d, offset=0):
        v = along*s + across*d
        v.z = bed(v.x, -v.y) + offset
        return v

    def lay(p, clearance):
        p.z = max(p.z, bed(p.x, -p.y) + clearance)
        return p

    def limb(points, widths, colour, sides=5, broken=False):
        wood.limb(points, widths, colour, sides)
        # Keep the light cut end only on torn limbs. Live shoots taper to dark tips.
        if not broken:
            wood.paint[-sides:] = [(*colour*pick(.8, 1.1), 1.) for _ in range(sides)]

    def path(origin, steps, colour, sides=8, broken=False):
        points = [origin + along*s + across*d + up*h for s, d, h, r in steps]
        limb(points, [r for s, d, h, r in steps], colour, sides, broken)
        return points

    def dusting(stem, widths):
        # Flatten the strip along the upper surface of the bole.
        cap = wood.part("snow")
        start = len(cap.vertices)
        ridge = [p + up*r*.91 for p, r in zip(stem, widths, strict=True)]
        cap.limb(ridge, [r*(.15 if j in (0, len(ridge)-1) else .74)
                         for j, r in enumerate(widths)], snow, 7)
        shade = [pick(.8, 1.1) for _ in range(7)]
        for i, p in enumerate(cap.vertices[start:]):
            p.z = .35*p.z + .65*ridge[i//7].z
            cap.paint[start+i] = (*snow*(pick(.79, 1.08)*shade[i%7]), 1.)

    # The windthrow lies on a diagonal through the snow. The raised fan of
    # roots crosses its axis, with individual tips curling back into the bank.
    wood = Bundle()
    butt = foot(-23.9, 9.02, .54)
    bole = path(butt, [
        (.21, -.09, -.05, .32), (0, 0, 0, .48), (-.41, .18, -.03, .35),
        (-1.09, .39, -.13, .3), (-1.99, .83, -.28, .254), (-2.82, 1.34, -.29, .226),
        (-3.82, 1.63, -.32, .195), (-4.33, 1.79, -.35, .177), (-5.06, 2.19, -.44, .145),
        (-5.67, 2.52, -.53, .132), (-6.39, 2.98, -.66, .104), (-7.23, 3.19, -.68, .07)
    ], silver, 12, True)
    dusting(bole[2:6], [.356, .3, .252, .218])
    dusting(bole[6:9], [.195, .17, .144])
    for i in range(14):
        angle = tau*i/14 + pick(-.18, .18)
        reach = pick(.98, 1.84)
        radial = (across*.9 + along*.39)*cos(angle) + up*sin(angle)
        pull = along*pick(-.21, .63) - across*.19
        line = [butt]
        for j in range(1, 6):
            t = j/5
            v = butt + radial*(t*reach) + pull*(t*t) + along*(.16*sin(t*4.2 + angle))
            v += Vector([pick(-.094, .094) for _ in range(3)])
            line.append(lay(v, .056 - .02*j))
        size = pick(.092, .19)
        limb(line, [size*r for r in (1.45, 1.1, .73, .48, .3, .085)], bark*pick(.56, 1.74), 6, True)
        for j in (2, 4):
            p = line[j]
            side = pull + Vector([pick(-.6, .6) for _ in range(3)])
            side.z -= .35
            points = [p, lay(p + side*.38 + radial*.18, .025), lay(p + side*.66 + radial*.27, .02),
                      lay(p + side*.7 + radial*.32 - up*.23, 0)]
            limb(points, [.049, .029, .016, .006], bark*pick(.58, 1.5), 4)
        if radial.z > .18:
            dusting(line[1:4], [size, size*.84, size*.54])
    # Broken crust and clods in the root ball.
    for i in range(10):
        a = i*tau/10
        ray = (across*.92 + along*.38)*cos(a) + up*sin(a)
        v = butt + ray*pick(.21, .52)
        limb([v - along*.28, v, v + along*.19], [.24, .32, .21], bark*pick(.36, 1.1), 6)
    for j, side, lift, length in [(3, -1, .97, .87), (5, 1, .61, .8), (6, -1, .16, 1.9),
                                   (7, -1, 1.53, 1.21), (8, 1, .55, .91), (9, -1, .05, 2.1),
                                   (10, -1, .82, 1.18), (11, 1, .12, .65)]:
        p = bole[j]
        axis = along*(-length) + across*(side*length*.7) + up*lift
        line = [p]
        for t in (.15, .41, .55, .83, 1):
            v = p + axis*t + across*pick(-.085, .085) + up*(.14*sin(4*t))
            line.append(lay(v, .021))
        limb(line, [.121, .084, .067, .055, .029, .014], silver*pick(.52, 1.13), 6, True)
        for v in line[2:5]:
            tip = axis*.31 + across*pick(-.36, .36) + up*pick(.14, .49)
            limb([v, v + tip*.45, v + tip*.75 - along*.066, v + tip], [.03, .022, .011, .005], split, 4)
    for j in (4, 7, 10):
        p = bole[j]
        for i in range(4):
            r = across*pick(-.095, .095) + up*pick(.024, .106)
            limb([p + r, p + r*1.35 - along*.17, p + r*1.55 - along*pick(.31, .55)],
                 [.037, .025, .004], split, 4, True)
    wood.publish("windthrow")

    # An undercut river tree. Heavy roots are suspended in the washout,
    # other roots follow ledges until the ends disappear into the gravel.
    wood = Bundle()
    heel = foot(19.2, 23.3, .23)
    for i in range(11):
        ds = (i-5)*.4
        reach = pick(.55, 1.35)
        line = [heel]
        for j in range(1, 8):
            t = j/7
            p = foot(19.2 + ds*t + pick(-.097, .097), 23.3 - reach*t + pick(-.08, .08))
            p.z = max(p.z + .14 - .022*j, heel.z - t*(1.38 + .33*t) + .21*sin(5*t))
            line.append(p)
        limb(line, [.196, .16, .122, .089, .054, .038, .022, .012], bark*pick(.65, 1.27), 6)
        for p in (line[2], line[4]):
            step = along*pick(-.16, .16) - across*.07 - up*pick(.11, .26)
            limb([p, p + step, p + step*2 + across*.065, p + step*3 + across*.079],
                 [.046, .022, .014, .006], bark*.6, 4)

    trunk = path(heel, [
        (.06, .23, -.41, .38), (0, 0, .02, .44), (.06, -.24, .55, .31),
        (.13, -.81, .89, .267), (.3, -1.32, 1.44, .24), (.4, -1.62, 1.77, .23),
        (.27, -2.13, 2.52, .177), (.12, -2.53, 2.91, .158), (.03, -2.78, 3.6, .128),
        (.12, -2.84, 4.12, .111), (.08, -3.09, 4.86, .073), (.19, -3.17, 5.68, .049),
        (.25, -3.04, 6.28, .028), (.17, -3.17, 6.83, .009)
    ], bark, 10)
    dusting(trunk[2:5], [.29, .25, .23])

    def fork(p, axis, radius, depth):
        # Stagger laterals around each main axis. The endpoints of live
        # twigs turn up toward the light even on a horizontal branch.
        steps = (3, 5, 7)[depth]
        bend = axis.orthogonal().normalized()
        line = [p]
        for j in range(1, steps+1):
            t = j/steps
            v = p + axis*t + up*axis.length*(t*t - t)*.33
            v += (across*pick(-.053, .053) + along*pick(-.061, .061) + bend*.063*sin(5*t))*axis.length
            line.append(v)
        limb(line, [radius*(1-.91*j/steps) + .003 for j in range(steps+1)],
             bark*pick(.57, 1.1), (3, 4, 6)[depth])
        if depth:
            a = pick(0, tau)
            for i in range(2, steps, 2 if depth == 1 else 1):
                a += pick(1.97, 2.73)
                sweep = along*cos(a) + across*sin(a)
                direction = axis.normalized()*.58 + sweep*pick(.38, .95) + up*pick(.4, 1.12)
                length = axis.length*pick(.35, .69)*(1 - .41*i/steps)
                fork(line[i], direction.normalized()*length, radius*(.48 - .29*i/steps), depth-1)

    for i, s, d, h, r in [
        (4, 1.81, .12, 3.97, .127), (5, -1.66, -.98, 2.96, .119),
        (6, .94, -2.71, 1.47, .101), (7, -.94, -2.29, .24, .093),
        (8, 1.5, .47, 2.26, .086), (9, -1.09, .98, 2.12, .064),
        (10, .16, -1.04, 1.42, .047), (11, .49, .63, 1.24, .033),
        (12, -.77, -.41, .82, .023)
    ]:
        fork(trunk[i], along*s + across*d + up*h, r, 2 if i <= 10 else 1)
    wood.publish("cut-alder")
