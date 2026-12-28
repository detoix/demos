"""Read the Blender terrain and linked planting transforms in engine coordinates."""
import bpy
import json
import sys
import numpy as np
from pathlib import Path

root = Path(sys.argv[-1])
scene = bpy.context.scene
bank = next(o for o in scene.objects if "grid" in o)
cols, rows = bank["grid"]
mesh = bank.data
points = np.empty((rows * cols, 3), "f")
mesh.vertices.foreach_get("co", points.ravel())
melt = np.empty(rows * cols, "f")
mesh.attributes["snow"].data.foreach_get("value", melt)
k = np.hypot(1, .62)
along = ((points[:, 0] - .62*points[:, 1])/k).reshape(rows, cols)
across = ((.62*points[:, 0] + points[:, 1])/k).reshape(rows, cols)
if not (np.allclose(along, along[0], atol=.0001) and np.allclose(across, across[:, :1], atol=.0001)):
    raise ValueError("Keep the terrace grid aligned. Sculpt on the vertical axis.")
with (root/"terrace.bin").open("wb") as file:
    np.array([cols, rows], "<u4").tofile(file)
    along[0].astype("<f4").tofile(file)
    across[:, 0].astype("<f4").tofile(file)
    np.rint(points[:, 2]*1000).astype("<i2").tofile(file)
    np.rint(np.clip(melt, 0, 1)*255).astype("u1").tofile(file)

stand, brush = [], []
for obj in sorted(scene.objects, key=lambda o: o.name):
    if "survey" not in obj:
        continue
    rec = json.loads(obj["survey"])
    x, y, z = obj.location
    rec.update(x=x, y=z, z=-y, yaw=obj.rotation_euler.z, h=obj.scale.z)
    if "tile" in rec:
        rec.update(w=obj.scale.x, radius=float(np.hypot(x, y)))
        stand.append(rec)
    else:
        brush.append(rec)
(root/"plants.json").write_text(json.dumps(dict(stand=stand, brush=brush)))
