"""Build the flood debris and pasture timber on the current terrain survey."""

from bisect import bisect_right
from math import cos, sin, tau, hypot
from pathlib import Path
from random import Random
import sys
import bpy
import numpy as np
from mathutils import Vector

scene_dir = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from assembly import collision_box, component, material, new_scene, place, save_scene
from snags import build_snags
from hut import build_hut

scene = new_scene("wood", "Driftwood and pasture")
# The Rust baker traces a single shared visibility atlas for all receivers.
def surface(key, srgb, roughness, density, radius, metalness=0):
    mat = material(key, srgb, roughness, metalness)
    mat["aez_visibility_density"] = density
    mat["aez_visibility_radius"] = radius
    return mat


finishes = {
    "timber": surface("timber", 0x725441, .78, 16., .8),
    "stone": surface("stone", 0x615f5a, .86, 15., .7),
    "snow": surface("snow", 0xd7e3f3, .81, 9., .5),
    "iron": surface("iron", 0x443832, .56, 23., .23, .76),
    "glass": surface("glass", 0x1f292e, .19, 9., .56),
    "driftwood": surface("driftwood", 0x654e3b, .89, 11., .34),
}
rng = Random(50126)
pick = rng.uniform
k = hypot(1, .62)

with (scene_dir.parents[1] / "target/thaw/terrace.bin").open("rb") as f:
    cols, rows = map(int, np.fromfile(f, "<u4", 2))
    along, across = np.fromfile(f, "<f4", cols), np.fromfile(f, "<f4", rows)
    elev = np.fromfile(f, "<i2", cols * rows).reshape((rows, cols)) / 1000


def bed(x, z):
    s, d = (x + .62*z)/k, (.62*x - z)/k
    i, j = bisect_right(along, s)-1, bisect_right(across, d)-1
    a = (s - along[i])/(along[i+1] - along[i])
    b = (d - across[j])/(across[j+1] - across[j])
    p, q = elev[j, i:i+2]
    r, t = elev[j+1, i:i+2]
    return p*(1-a-b) + q*a + r*b if a+b < 1 else t*(a+b-1) + q*(1-b) + r*(1-a)


def ground(x, z, offset):
    return Vector((x, -z, bed(x, z) + offset))


bark = Vector((.064, .043, .033))
heart = Vector((.267, .179, .104))
ash = Vector((.205, .167, .133))


class Bundle:
    def __init__(self, finish="driftwood"):
        self.finish = finish
        self.parts = {}
        self.vertices, self.faces, self.uv, self.paint = [], [], [], []
        self.boxes = []

    def part(self, finish):
        if finish == self.finish:
            return self
        if finish not in self.parts:
            self.parts[finish] = Bundle(finish)
        return self.parts[finish]

    def limb(self, points, radii, wood, n=6):
        # Transport the tangent frame down the stem to keep the grain continuous.
        side = (points[1] - points[0]).orthogonal().normalized()
        profile = [pick(.74, 1.18) for _ in range(n)]
        tones = [pick(.59, 1.38) for _ in range(n)]
        distance = pick(0, 7)
        # Wrap the stem within a single plank of the wood scan. Its long
        # axis follows the limb, with a different knot phase at each fork.
        lane = (int(23*distance) % 12 + .5)/12
        width = min(.063, tau * max(radii) * .44)
        for i, (p, r) in enumerate(zip(points, radii, strict=True)):
            tangent = (points[min(len(points)-1, i+1)] - points[max(0, i-1)]).normalized()
            up = tangent.cross(side).normalized()
            side = up.cross(tangent)
            start = len(self.vertices)
            previous = distance
            if i:
                distance += (p-points[i-1]).length
            for j in range(n):
                theta = tau*j/n
                radial = (cos(theta)*side + sin(theta)*up) * profile[j] * pick(.89, 1.09)
                split = tangent * pick(-.44, .68) if i == len(points)-1 else Vector()
                vertex = p + (radial + split)*r
                self.vertices.append(vertex)
                damp = max(.36, min(1., .42 + (vertex.z - bed(vertex.x, -vertex.y))*6))
                tone = wood.lerp(heart, .52 if i == len(points)-1 else 0)
                self.paint.append((*tone*(tones[j]*damp*pick(.82, 1.17)), 1.))
                if i:
                    a, b = start+j, start+(j+1)%n
                    self.faces.append((a-n, b-n, b, a))
                    u, v = lane + (.5-j/n)*width, lane + (.5-(j+1)/n)*width
                    self.uv.extend([(previous*.6, u), (previous*.6, v),
                                    (distance*.6, v), (distance*.6, u)])
            if i == 0 or i == len(points)-1:
                ring = list(range(n)) if i else list(reversed(range(n)))
                self.faces.append(tuple(start+j for j in ring))
                self.uv.extend((r*cos(tau*j/n), r*sin(tau*j/n)) for j in ring)

    def publish(self, name, parent=None):
        origin = self.vertices[0] if parent is None else parent.location
        data = component(name, [p-origin for p in self.vertices], self.faces,
                         finishes[self.finish], self.uv)
        layer = data.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
        for vertex, color in zip(layer.data, self.paint, strict=True):
            vertex.color = color
        obj = place(scene, name, data, origin if parent is None else (0, 0, 0), parent)
        for key, part in self.parts.items():
            part.publish(f"{name}-{key}", obj)
        for i, (center, half, angle, tag) in enumerate(self.boxes):
            box = collision_box(scene, obj, f"{name}-{tag}-{i}", center-origin, half)
            box.rotation_euler.z = angle
            box["aez_tag"] = tag


# Flared wet root plate, a broken alder trunk pointing upstream and
# splintered roots reaching back through the gaps between cobbles.
snag = Bundle()
hub = ground(4.29, -16.72, .175)
snag.limb([hub + Vector(v) for v in [(-.23,.04,.05),(-.08,.04,.09),(.06,0,.06),
           (.18,-.07,.03),(.4,-.17,-.017),(.67,-.32,-.068),(.95,-.5,-.075)]],
          [.13,.245,.224,.141,.097,.083,.061], bark, 15)
for i in range(19):
    a = tau*i/19
    reach = pick(.43, .87)
    lift = pick(.36, .76) if i % 3 == 1 else pick(.03,.44)
    points = [hub]
    for j in range(1, 7):
        t = j/6
        x = hub.x + (cos(a)*reach-.15)*t + pick(-.042,.042)
        z = -hub.y + sin(a)*reach*t + pick(-.031,.031)
        y = max(bed(x,z)+.007, hub.z + t*(lift-.17) + .11*sin(4*t+i*.82) + pick(-.032,.032))
        points.append(Vector((x, -z, y)))
    r = pick(.034,.091)
    snag.limb(points, [r*f for f in (1.3,1,.76,.59,.4,.21,.115)], bark*pick(.75,1.8), 7)
    for j in (2,4,5):
        phase = a + pick(-1.5,1.5)
        p = points[j]
        length = pick(.13,.41)
        line = [p]
        for m in range(1,5):
            out = p + Vector((cos(phase), -sin(phase), pick(-.55,.65))) * (length*m/4)
            out.z = max(out.z, bed(out.x,-out.y))
            line.append(out)
        snag.limb(line, [.016,.013,.008,.006,.003], bark*pick(.82,2.1), 4)
snag.publish("alder-root")

# The flood deposits broken poles roughly parallel to the flow.
def pole(name, x, z, yaw, length, radius, tone):
    bundle = Bundle()
    points = []
    for i in range(11):
        t = length*i/10
        x1 = x + t*cos(yaw) + radius*pick(-.41,.4)
        z1 = z + t*sin(yaw) + radius*pick(-.3,.3)
        points.append(ground(x1, z1, radius*(.75 + .52*sin(i*.5))))
    bundle.limb(points, [radius*(1-.056*i) for i in range(11)], tone, 8)
    for i in (3,6,9):
        p = points[i]
        a = yaw + (-1)**i * pick(.56,1.18)
        branch = [p]
        for j in range(1,5):
            u = j*length*pick(.045,.07)
            q = ground(p.x + u*cos(a), -p.y + u*sin(a), radius*(1+j*.35))
            q.z += pick(-.52,.83)*radius
            branch.append(q)
        bundle.limb(branch, [radius*f for f in (.56,.41,.32,.21,.12)], tone, 5)
    bundle.publish(name)


for i, (x,z,angle,length,r) in enumerate([
    (-19.4,-30.8,.4,2.35,.078), (-8.3,-24.3,.53,1.85,.047),
    (10.3,-14.5,.58,1.37,.05), (7.2,-11.2,.9,1.12,.038),
    (-3.22,-7.41,.57,1.4,.021), (2.65,-9.6,.37,.79,.016),
    (-1.84,-11.3,-.03,.96,.019), (-2.43,-3.46,.65,.78,.013),
    (3.4,-4.59,1.24,.65,.012), (4.71,-14.92,.76,1.15,.027),
    (6.34,-16.1,.44,.69,.018), (-4.2,-17.35,.63,1.9,.041),
]):
    pole(f"pole-{i:02}", x, z, angle, length, r, ash*pick(.61,1.14) if i % 3 else bark*1.6)

build_hut(Bundle, bed)
build_snags(Bundle, bed)

save_scene(scene_dir / "authoring/wood.blend")
