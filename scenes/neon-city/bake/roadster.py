"""Export the car with a coarser copy of its opaque parts, for the road's reflection.

    blender -b -Y --factory-startup "$MX5_BLEND" --python bake/roadster.py

The .blend stays the only car to edit, and this never saves it. A reflected part is reduced until its surface
moves by its limit, loses the triangles that no mirrored camera of this scene can see, and takes its shading
from the full part.
"""
import time
from math import cos, pi, sin
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

OUTPUT = Path(__file__).resolve().parent.parent / 'public/MX5-Roadster.glb'
COPYRIGHT = (
    'Mazda MX-5 NB by Nieve5677, CC BY 4.0, simplified geometry and revised finishes. '
    'https://sketchfab.com/3d-models/mazda-mx-5-nb-07fa2ea039894c929805353ee03ec188 Adapted with open roof, '
    'new trim, blank plates, hoops and RPF1-inspired wheels. Independent doors and jamb geometry. '
    'Tan leather tonneau and folding windstopper. Finish matched visually to Black Cherry Mica.')
# Metres a surface may move. Clear-coated paint mirrors the street, so a small change already bends its
# highlights. Metal shows less of it, and rubber, leather and plastic hardly any.
PAINT, METAL, DULL = 0.001, 0.004, 0.008
# How far from a reduced corner its shading may come from.
REACH = 0.012
# The scene's camera range, mirrored below the road.
HEIGHTS, DISTANCES, VIEWS = (0.28, 1, 2.2, 3.8), (3.75, 5.5, 8), 40
# Left door, right door, windstopper: open or closed.
STATES = (0, 0, 0), (1, 0, 1), (0, 1, 0), (1, 1, 1)
SAMPLES = (1 / 3, 1 / 3, 1 / 3), (0.8, 0.1, 0.1), (0.1, 0.8, 0.1), (0.1, 0.1, 0.8)
LIFT = 0.0004


def finishes(part):
    return [slot.material.node_tree.nodes['Principled BSDF'].inputs for slot in part.material_slots]


def opaque(part):
    return all(not finish['Alpha'].is_linked and finish['Alpha'].default_value == 1 for finish in finishes(part))


def surface(mesh, matrix):
    mesh.calc_loop_triangles()
    return [matrix @ vertex.co for vertex in mesh.vertices], [tuple(t.vertices) for t in mesh.loop_triangles]


def farthest(points, triangles, tree):
    centres = [(points[a] + points[b] + points[c]) / 3 for a, b, c in triangles]
    return max(tree.find_nearest(point)[3] for point in points + centres)


def reduce(part, full, tree):
    """A copy with the fewest triangles that stay within the part's limit, measured both ways."""
    coat = max(finish['Coat Weight'].default_value for finish in finishes(part))
    roughness = min(finish['Roughness'].default_value for finish in finishes(part))
    limit = PAINT if coat > 0.95 else METAL if roughness < 0.37 else DULL
    copy = part.copy()
    copy.data = part.data.copy()
    copy.name = part.name + ' reflection'
    part.users_collection[0].objects.link(copy)
    decimate = copy.modifiers.new('Reduce', 'DECIMATE')
    decimate.use_collapse_triangulate = True

    def attempt(step):
        decimate.ratio = 2 ** (-step / 6)
        depsgraph = bpy.context.evaluated_depsgraph_get()
        mesh = bpy.data.meshes.new_from_object(copy.evaluated_get(depsgraph), depsgraph=depsgraph)
        shape = surface(mesh, part.matrix_world)
        if shape[1] and max(farthest(*full, BVHTree.FromPolygons(*shape)), farthest(*shape, tree)) <= limit:
            return mesh
        bpy.data.meshes.remove(mesh)

    low, high = 0, 42
    while low < high:
        middle = (low + high + 1) // 2
        mesh = attempt(middle)
        if mesh:
            low, best = middle, mesh
        else:
            high = middle - 1
    copy.modifiers.clear()
    if low:
        copy.data = best
    return copy


def seen_from_below(copies, hinges):
    """Which triangles a mirrored camera can see, with the doors and the windstopper open and closed."""
    shapes = [surface(copy.data, copy.matrix_world) for copy in copies]
    seen = [[False] * len(triangles) for _, triangles in shapes]
    for number, state in enumerate(STATES):
        poses = {hinge: turned for (hinge, turned), opened in zip(hinges, state) if opened}
        points, triangles, owners = [], [], []
        for i, (copy, (own, faces)) in enumerate(zip(copies, shapes)):
            pose, first = poses.get(copy.parent), len(points)
            points += [pose @ point for point in own] if pose else own
            triangles += [tuple(first + v for v in face) for face in faces]
            owners += [(i, j) for j in range(len(faces))]
        car = BVHTree.FromPolygons(points, triangles)
        eyes = []
        for view in range(number * VIEWS, (number + 1) * VIEWS):
            angle, distance = view * pi * (3 - 5 ** 0.5), DISTANCES[view % 3]
            eyes.append(Vector((distance * sin(angle), distance * cos(angle), -HEIGHTS[view % 4])))
        for (i, j), corners in zip(owners, triangles):
            if not seen[i][j]:
                seen[i][j] = visible(car, eyes, *(points[v] for v in corners))
    return seen


def visible(car, eyes, a, b, c):
    normal = (b - a).cross(c - a).normalized()
    small = max((b - a).length, (c - b).length, (a - c).length) < 0.015
    samples = [a * u + b * v + c * w for u, v, w in SAMPLES[:1 if small else None]]
    for eye in eyes:
        side = LIFT if normal.dot(eye - a) > 0 else -LIFT
        for sample in samples:
            start = sample + normal * side
            toward = eye - start
            if car.ray_cast(start, toward, toward.length)[0] is None:
                return True
    return False


def keep(copy, seen):
    faces = {t.polygon_index for t, visible in zip(copy.data.loop_triangles, seen) if visible}
    shape = bmesh.new()
    shape.from_mesh(copy.data)
    bmesh.ops.delete(shape, geom=[face for face in shape.faces if face.index not in faces], context='FACES')
    shape.to_mesh(copy.data)
    shape.free()


def take_normals(copy, part, full, tree):
    """Shade each corner like the full part nearby, where that faces the same way as the reduced triangle."""
    points, triangles = full
    turn = part.matrix_world.to_3x3()
    back = turn.inverted()
    source, mesh = part.data, copy.data
    corners = [[(turn @ source.corner_normals[loop].vector).normalized() for loop in t.loops] for t in source.loop_triangles]

    def shading(position):
        for point, _, index, distance in tree.find_nearest_range(position, REACH):
            normal = barycentric_transform(point, *(points[v] for v in triangles[index]), *corners[index])
            yield normal.normalized(), distance

    positions, coarse = surface(mesh, part.matrix_world)
    near = [list(shading(position)) for position in positions]
    normals = [None] * len(mesh.loops)
    for triangle, vertices in zip(mesh.loop_triangles, coarse):
        a, b, c = (positions[v] for v in vertices)
        facing = (b - a).cross(c - a).normalized()
        for loop, vertex in zip(triangle.loops, vertices):
            # Direction before distance: a corner on a panel's rim must not spread the rim's rounding over the panel.
            normal, _ = max(near[vertex], key=lambda found: found[0].dot(facing) - found[1])
            normals[loop] = (back @ normal).normalized()
    mesh.normals_split_custom_set(normals)


def bake():
    started = time.time()
    scene = bpy.context.scene
    scene.frame_set(61)
    opened = {name: bpy.data.objects[name].matrix_world.copy() for name in ('Door.L', 'Door.R', 'Windstopper')}
    scene.frame_set(1)
    hinges = [(bpy.data.objects[name], turned @ bpy.data.objects[name].matrix_world.inverted()) for name, turned in opened.items()]
    parts = [part for part in bpy.data.objects if part.type == 'MESH' and opaque(part)]
    full = [surface(part.data, part.matrix_world) for part in parts]
    trees = [BVHTree.FromPolygons(*shape) for shape in full]
    copies = [reduce(*each) for each in zip(parts, full, trees)]
    reduced = sum(len(surface(copy.data, Matrix())[1]) for copy in copies)
    times = [time.time() - started]
    for copy, seen in zip(copies, seen_from_below(copies, hinges)):
        keep(copy, seen)
    times.append(time.time() - started)
    kept = 0
    for copy, *source in zip(copies, parts, full, trees):
        if copy.data.polygons:
            take_normals(copy, *source)
            kept += len(copy.data.loop_triangles)
        else:
            bpy.data.objects.remove(copy)
    print(f'BAKE {sum(len(shape[1]) for shape in full)} opaque triangles, reduced to {reduced}, {kept} of them seen from below', [round(t) for t in (*times, time.time() - started)])
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT), export_copyright=COPYRIGHT, export_anim_slide_to_zero=True)


if __name__ == '__main__':
    bake()
