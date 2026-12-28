"""Editable Blender objects with the stable IDs that the batch exporter reads."""

import sys

import bpy


def new_scene(key, name):
    """Create one editable scene in a dedicated factory-startup process."""
    if not bpy.app.background or "--factory-startup" not in sys.argv or bpy.data.filepath:
        raise RuntimeError("Start a fresh background process with --factory-startup and no input file")
    startup = bpy.context.scene
    if len(bpy.data.scenes) != 1 or startup.get("aez_id"):
        raise RuntimeError("A recipe requires its own background process")
    scene = bpy.data.scenes.new(name)
    scene["aez_id"] = key
    bpy.context.window.scene = scene
    bpy.data.scenes.remove(startup)
    # The factory cube's unused material can reference the local brush library.
    bpy.data.orphans_purge(do_recursive=True)
    return scene


def save_scene(path):
    """Keep the author's home directory out of saved file browser panels."""
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type == "FILE_BROWSER" and space.params:
                    # Blender serializes the whole buffer, including bytes after the terminator.
                    space.params.directory = b"/" * len(space.params.directory)
                    space.params.directory = b"//"
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


def material(key, srgb, roughness, metalness):
    def linear(channel):
        c = channel / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    mat = bpy.data.materials.new(key)
    mat["aez_id"] = key
    mat.diffuse_color = [linear((srgb >> i) & 255) for i in (16, 8, 0)] + [1]
    mat.roughness = roughness
    mat.metallic = metalness
    inputs = mat.node_tree.nodes["Principled BSDF"].inputs
    inputs["Base Color"].default_value = mat.diffuse_color
    inputs["Roughness"].default_value = roughness
    inputs["Metallic"].default_value = metalness
    return mat


def component(key, points, faces, mat, uv):
    """A smooth mesh with one material. The UV list is per face corner."""
    data = bpy.data.meshes.new(key)
    data["aez_id"] = key
    data.from_pydata(points, [], faces, shade_flat=False)
    if data.validate():
        raise ValueError(f"{key}: invalid source topology")
    data.materials.append(mat)
    layer = data.uv_layers.new(name="UV0", do_init=False)
    for corner, coords in zip(layer.uv, uv, strict=True):
        corner.vector = coords
    data.update()
    return data


def place(scene, key, data, location, parent=None):
    obj = bpy.data.objects.new(key, data)
    obj["aez_id"] = key
    obj.parent = parent
    obj.location = location
    scene.collection.objects.link(obj)
    return obj


def collision_box(scene, parent, key, center, half):
    obj = place(scene, key, None, center, parent)
    obj["aez_role"] = "collider"
    obj.empty_display_type = "CUBE"
    obj.empty_display_size = 1
    obj.scale = half
    return obj
