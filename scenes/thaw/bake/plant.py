"""Make the linked winter stand, osier and sedge populations editable in Blender."""
import bpy
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from assembly import save_scene

root = Path(sys.argv[-1])
folder = Path(__file__).resolve().parents[1]
source = json.loads((root/"plants.json").read_text())
models = {}
scene = bpy.context.scene
for group in ["stand", "brush"]:
    col = bpy.data.collections.new("Winter canopy" if group == "stand" else "Riverbed understory")
    scene.collection.children.link(col)
    for i, record in enumerate(source[group]):
        tree = group == "stand"
        tile = record.get("tile")
        hero = record.get("hero")
        key = "Winter." + str(tile) if tree else record["type"]
        if key not in models:
            mesh = bpy.data.meshes.new(key)
            data = source["trees"][tile] if tree else source["ground"][key]
            p, faces = data["points"], data["indices"]
            points = [(p[j], -p[j+2], p[j+1]) for j in range(0, len(p), 3)]
            mesh.from_pydata(points, [], [faces[j:j+3] for j in range(0, len(faces), 3)])
            mesh.update()
            models[key] = mesh
        obj = bpy.data.objects.new(f"{group}.{i:05d}.{key}", models[key])
        col.objects.link(obj)
        obj["survey"] = json.dumps(record)
        obj.location = (record["x"], -record["z"], record["y"])
        h = record["h"]
        w = record.get("w", h)
        obj.scale = (w, w, h)
        obj.rotation_euler.z = record["yaw"]
        obj.display_type = "SOLID" if hero else "WIRE"

save_scene(folder / "authoring/River.blend")
