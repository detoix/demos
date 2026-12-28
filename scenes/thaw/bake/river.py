"""Construct the editable metre grid along the river for the initial survey."""
import bpy
import sys
import numpy as np
from math import radians
from pathlib import Path

root = Path(sys.argv[-1])
rng = np.random.default_rng(907)
k = np.hypot(1, .62)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def axis(pairs):
    return np.concatenate([np.linspace(a, b, steps, endpoint=False)
                           for ((a, steps), (b, _)) in zip(pairs, pairs[1:])] + [[pairs[-1][0]]])


along = axis([(-230, 15), (-92, 40), (-40, 76), (-15, 223), (19, 45), (42, 28), (120, 10), (230, 0)])
across = axis([(-160, 18), (-36, 20), (-14, 31), (-5, 154), (14.4, 34), (22, 52), (25.5, 18),
               (31, 24), (55, 37), (140, 11), (220, 0)])
s, d = np.meshgrid(along, across)
x, z = (s + .62*d)/k, (.62*s - d)/k


def smooth(a, b, t):
    u = np.clip((t-a)/(b-a), 0, 1)
    return u*u*(3-2*u)


def noise(u, v, source=rng):
    field = source.uniform(-1, 1, (512, 512))
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    a, b = smooth(0, 1, u-i), smooth(0, 1, v-j)

    def row(y):
        return field[y % 512, i % 512]*(1-a) + field[y % 512, (i+1) % 512]*a

    return row(j)*(1-b) + row(j+1)*b


# A low snow terrace, a strip of leaf litter in the hollow, and a gravel spit.
n = noise(s*.36, d*.54)
lumps = .032*noise(s*1.6, d*1.9) + .018*noise(s*4.3, d*5)
# Turn the high terrace into a wooded hollow. Leave the surveyed opening
# and the wide gravel spit below it in the same frame.
meadow = smooth(-.25, -5, d)
# Give the new slopes their own noise sequence, keeping the opening snow intact.
upland_rng = np.random.default_rng(15361)
upland = noise(s*.056, d*.085, upland_rng)
swale = noise(s*.14, d*.172, upland_rng)
# Trail from the shingle past a break in the pasture rails toward the hut.
path = x - (2.05*np.sin(.318*z) - .166*z - 3.42*smooth(10,18,z))
width = .74 + .14*np.sin(z*1.35) + .13*swale
track = smooth(width+.57, width-.26, abs(path)) * smooth(.2, 2.4, z) * smooth(23, 16, z)
# The banks overlap in projection where the river swings out of sight.
bend = -4.15*smooth(22, 38, s) + 7.1*smooth(39, 68, s)
bend += 3.08*smooth(-31, -52, s) - 6.56*smooth(-54, -78, s)
channel = d - bend
rill = d + .27*np.sin(s*.8) + .26*n
bar = channel + 1.34*np.sin(.29*s) + .48*noise(s*.46, d*.39)
h = .68 - .19*smooth(1.7, 5, rill) - .34*smooth(5, 14.5, bar)
h += .065*n + .055*noise(s*.14, d*.18) + lumps
h += smooth(-2, -13, d)*(.75 + .38*n) + smooth(-12, -60, d)*2
h -= .74*smooth(17.1, 20.6, bar - .74*smooth(-9, 8, s))
# Erosion cuts into a till bank. Its broken upper edge rises upstream.
lip = 23.8 + .63*np.sin(.27*s) + .2*np.sin(1.2*s) + .17*noise(s*2, d*1.8)
lip += smooth(9, 22, s) * (1.05*np.sin(.45*s)+.58*swale)
q = channel-lip
top = 1.18 + .72*smooth(-9, 6, s) - .86*smooth(-13, -46, s) + .14*noise(s*.22, d*.15)
toe = -.47 + .77*smooth(-3.1, .2, q) + .13*n
# The steep face wears down to an irregular slope beyond the alders.
fan = smooth(23, 35, s)
top = top*(1-.59*fan) + fan*(.48*upland + .31*swale)
bluff = toe + (top-toe) * smooth(-.94, .08+fan*2.35, q)
# Scallops where the cap has slipped into the current. A narrow head
# opens onto a wider bench of gravel, offset a little downstream.
for centre, width, reach, loss in [(-21, 2.45, 2.6, .84), (-9, 1.12, 1.6, .68),
                                  (4, 2.32, 2.75, .91), (12, 1.66, 1.85, .62),
                                  (22, 1.54, 2.21, .79)]:
    apron = smooth(.2, -reach, q)
    edge = (s-centre + .58*apron + .17*n)/(width*(1+.42*apron))
    slip = loss*smooth(1.13, .12, abs(edge))*smooth(1.4, .18, q)
    ledge = .51*smooth(-reach, -.68, q) + .49*smooth(-.52, .94, q)
    slide = toe + (top-toe)*ledge + .11*swale
    bluff += slip*smooth(-reach-.3, -reach+.19, q)*(slide-bluff)
bluff += .05*noise(s*4, d*6) + .08*n
bluff += smooth(.45, 17, q)*(.32 + .46*noise(s*.07, d*.1)) + smooth(17, 100, q)*1.6
h = np.where(channel < 19, h, h + (bluff-h)*smooth(19, 21, channel))
# A stepped outwash fan upstream and a low gravel island at its foot.
h += .84*np.exp(-((s-14.4)/4.3)**2 - ((d-25.3)/2.8)**2)
h += .48*np.exp(-((s-28.0)/4.8)**2 - ((d-16.88)/.87)**2)
# Break up the cut where the valley narrows, then fan out beyond the turn.
h += fan*smooth(22, 27, d)*(.33 + .53*swale)
h += smooth(67, 121, abs(s)) * (1.72 + .72*upland)
h += smooth(14, 36, s) * smooth(18, 12, d) * (.66+.34*upland)
h += smooth(-24,-49,s) * smooth(16, 8, d) * (.62+.43*upland)
h += smooth(26, 47, d) * smooth(7, 42, s) * (2.9 + 1.79*upland)
h += meadow * (.3*upland + .17*swale + .07*n) * (1-.7*track)
h += smooth(-18,-62,d) * (3.2 + 3.6*upland + 2.4*np.sin(.134*s))
h += 1.5*np.exp(-((x-13)/8.5)**2 - ((z-14)/6)**2)
h += .7*np.exp(-((x+15)/5.7)**2 - ((z-1.6)/5.5)**2)
# Level the stone plinth and settle the path a little below the snow.
pad = smooth(7.5, 4.65, np.hypot(x+6.5,z-21))
h = h*(1-pad) + (1.89 + .08*n)*pad - .075*track
# Mask retains sub-texel gradients for broken, slightly raised snow margins.
crust = .30*noise(s*.8, d*1.36) + .245*noise(s*2.85, d*4.3) + .085*n
cover = .96 - .82*smooth(2, 3.9, rill) + .61*smooth(4.9, 7.8, rill) - .8*smooth(9.7, 12.4, bar - 3.2*smooth(-11, -21, s))
cover += .31*smooth(-5, -12, s)*smooth(5, 9, d)
cover = np.where(d > 18, .16 + .49*smooth(-.2, .15, q)*smooth(3.2, .68, q), cover)
cover = np.clip(cover + crust, 0, 1)
# Open patches of tawny pasture break up the snow. Old packed tracks
# melt first. The track is baked into the same mask as the wind scour.
drifts = .78 + .38*upland + .34*swale + .32*n + .55*crust
cover += (np.clip(drifts, .04, 1) - cover)*meadow
cover -= .46*track + .25*track*np.cos(7*path) + .17*track*swale
cover -= .46*pad
cover += smooth(16, 32, s)*smooth(17.2, 13.6, channel)*(.65 + .44*swale)
cover += fan*smooth(.1, 2.8, q)*(.34+.36*n)
cover += smooth(8,21,s) * smooth(21,26,d) * .28*upland
cover = np.clip(cover, 0, 1)
# Wind packs snow in low rolls along the valley. Keep a separate noise
# stream so this relief never resamples the vegetation or gravel.
snow = smooth(.28, .96, cover)
h += .075*snow
roll = noise(.39*s, 1.13*d + .42*n, np.random.default_rng(855))
load = smooth(-.64, .79, roll + .45*swale)
drift = .084*load
# Snow caught behind the pasture rails, tapering away at the gate.
west = z+3 - (x+16)*11.3/13.1
east = z-9 - (x-1.4)*7/14.6
rail = smooth(-2.8, -4, x)*smooth(-17, -15, x)*smooth(1.65, .12, abs(west-.45))
rail += smooth(1.4, 2.8, x)*smooth(17, 15, x)*smooth(1.65, .12, abs(east-.45))
# The broken snow shelf above the shingle and over the opposite cut.
rim = smooth(1.45, .2, abs(rill-2)) + smooth(1.5, .15, abs(q-.42))
drift += (.052 + .046*load)*(rail + rim)
# Press the worn strips into the path and heap snow along its shoulders.
trail = smooth(.2, 2.4, z)*smooth(23, 16, z)
shoulder = smooth(.74, .1, abs(abs(path)-width-.48))
drift += trail*shoulder*(.046 + .043*load)
rut = smooth(.42, .07, abs(path)) + .66*smooth(.34, .05, abs(abs(path)-.88))
dry = smooth(.12, .32, h)*smooth(18., 15., channel) + smooth(.66, .96, h)*smooth(21., 23., channel)
h += dry*(1-pad)*smooth(.33, 1.35, np.hypot(x, z))*(snow*drift*(1-track) - .035*track*rut)
h += (0.76 - h[np.argmin(abs(across)), np.argmin(abs(along))])*smooth(3, 0, np.hypot(x, z))

rows, cols = s.shape
idx = np.arange(s.size, dtype=np.int32).reshape(s.shape)[:-1, :-1].ravel()
quads = np.stack((idx, idx+1, idx+cols+1, idx+cols), axis=1)
mesh = bpy.data.meshes.new("Meltwater terrace")
mesh.from_pydata(np.stack((x, -z, h), axis=-1).reshape(-1, 3).tolist(), [], quads.tolist())
mesh.attributes.new("snow", "FLOAT", "POINT").data.foreach_set("value", cover.astype("f").ravel())
mesh.update()
bank = bpy.data.objects.new("Snow · gravel · cut bank", mesh)
scene.collection.objects.link(bank)
material = bpy.data.materials.new("Thaw")
if material.node_tree is None:
    material.use_nodes = True
nodes = material.node_tree.nodes
mix = nodes.new("ShaderNodeValToRGB")
mix.color_ramp.elements[0].color = (.12, .095, .075, 1)
mix.color_ramp.elements[1].color = (.71, .8, .97, 1)
mask = nodes.new("ShaderNodeAttribute")
mask.attribute_name = "snow"
material.node_tree.links.new(mask.outputs["Fac"], mix.inputs[0])
material.node_tree.links.new(mix.outputs[0], nodes.get("Principled BSDF").inputs[0])
mesh.materials.append(material)

bpy.ops.mesh.primitive_plane_add(location=(.62*20/k, 20/k, 0), rotation=(0, 0, -np.arctan(.62)))
stream = bpy.context.object
stream.name = "Current"
stream.scale = (210, 8, 1)
water = bpy.data.materials.new("Glacial green")
water.diffuse_color = (.08, .19, .18, 1)
stream.data.materials.append(water)
bpy.ops.object.camera_add(location=(0, 0, 2.38), rotation=(radians(85.3), 0, 0))
scene.camera = bpy.context.object
scene.camera.name = "1000016466 · first frame"
scene.camera.data.sensor_fit = 'VERTICAL'
scene.camera.data.angle = radians(45)
scene.camera.data.clip_end = 450
scene.render.resolution_x, scene.render.resolution_y = 1280, 720
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new("Overcast")
scene.world.color = (.55, .66, .78)

bank["grid"] = [cols, rows]
scene.render.filepath = "//preview"
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(root/"bank.blend"), compress=True)
