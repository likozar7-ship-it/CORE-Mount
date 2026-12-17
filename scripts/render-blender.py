import bpy, math, sys, os
from mathutils import Vector

OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/user/render/out'
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 96
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.render.film_transparent = False

world = bpy.data.worlds.new('W'); scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.002, 0.002, 0.002, 1)

def mat(name, color, metallic=0.0, rough=0.5, emit=None, strength=0, aniso=0.0, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    if aniso: b.inputs['Anisotropic'].default_value = aniso
    if coat: b.inputs['Coat Weight'].default_value = coat
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = strength
    return m

ALU = mat('alu', (0.80, 0.82, 0.84), 1.0, 0.22, aniso=0.6)
DARK = mat('dark', (0.015, 0.016, 0.017), 0.0, 0.35, coat=0.6)
GRAPH = mat('graphite', (0.05, 0.055, 0.06), 1.0, 0.35)
TEAL = mat('teal', (0.27, 0.9, 0.84), 0.0, 0.3, emit=(0.27, 0.9, 0.84), strength=6)
FLOOR = mat('floor', (0.003, 0.003, 0.003), 0.0, 0.26)
SCREEN = mat('screen', (0.0, 0.0, 0.0), 0.0, 0.08, emit=(0.02, 0.09, 0.085), strength=0.45)
GLASSB = mat('phoneback', (0.02, 0.02, 0.022), 0.6, 0.25, coat=1.0)

def bevel(o, w=0.01, seg=4):
    m = o.modifiers.new('b', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth()
    return o

def cyl(r, d, loc, rot=(0, 0, 0), m=None, verts=128, name='c'):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name
    if m: o.data.materials.append(m)
    return o

root = bpy.data.objects.new('Mount', None); scene.collection.objects.link(root)
def parent(o): o.parent = root; return o

# Base escritorio
parent(bevel(cyl(0.34, 0.05, (0, 0, 0.025), m=ALU, name='base'), 0.018, 5))
parent(bevel(cyl(0.30, 0.004, (0, 0, 0.051), m=GRAPH, name='base_top'), 0.002, 2))
parent(bevel(cyl(0.035, 0.62, (0, 0, 0.36), m=ALU, name='neck'), 0.01, 3))
parent(bevel(cyl(0.05, 0.05, (0, 0, 0.07), m=ALU, name='collar'), 0.012, 3))
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.085, segments=64, ring_count=32, location=(0, 0, 0.70))
ball = bpy.context.object; ball.data.materials.append(ALU); bpy.ops.object.shade_smooth(); parent(ball)

# Cabezal magnético (mirando a -Y)
tilt = math.radians(8)
head = bpy.data.objects.new('Head', None); scene.collection.objects.link(head)
head.location = (0, -0.1, 0.78); head.rotation_euler = (math.radians(90) - tilt, 0, 0); head.parent = root
def hp(o): o.parent = head; return o
hp(bevel(cyl(0.44, 0.09, (0, 0, 0), m=ALU, name='rim'), 0.03, 6))
hp(bevel(cyl(0.405, 0.02, (0, 0, 0.046), m=DARK, name='face'), 0.008, 4))
bpy.ops.mesh.primitive_torus_add(major_radius=0.30, minor_radius=0.0045, major_segments=192, minor_segments=12, location=(0, 0, 0.057))
ring = bpy.context.object; ring.data.materials.append(TEAL); hp(ring)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.37, 0.054)); led = bpy.context.object
led.scale = (0.03, 0.012, 0.004); led.data.materials.append(TEAL); hp(led)
hp(bevel(cyl(0.11, 0.08, (0, 0, -0.07), m=ALU, name='socket'), 0.02, 4))

# Móvil opcional
phone = bpy.data.objects.new('Phone', None); scene.collection.objects.link(phone); phone.parent = head
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.0, 0.105)); body = bpy.context.object
body.scale = (1.56, 0.74, 0.075); body.data.materials.append(GLASSB); bevel(body, 0.035, 8); body.parent = phone
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.0, 0.1435)); scr = bpy.context.object
scr.scale = (1.52, 0.70, 0.002); scr.data.materials.append(SCREEN); bevel(scr, 0.03, 6); scr.parent = phone

# Suelo
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0)); fl = bpy.context.object; fl.data.materials.append(FLOOR)

def area(name, loc, size, energy, color=(1, 1, 1), target=(0, 0, 0.6)):
    l = bpy.data.lights.new(name, 'AREA'); l.size = size; l.energy = energy; l.color = color
    o = bpy.data.objects.new(name, l); scene.collection.objects.link(o); o.location = loc
    d = Vector(target) - Vector(loc); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return o

area('key', (-1.8, -1.6, 3.4), 2.2, 260)
area('top', (0, -0.3, 3.4), 1.4, 120)
area('rimL', (-2.0, 1.8, 2.6), 1.0, 200, target=(0, 0, 0.8))
area('rimR', (2.0, 1.6, 2.4), 1.0, 170, (0.45, 1.0, 0.95), target=(0, 0, 0.8))
area('fill', (2.4, -2.6, 2.4), 3.0, 18)

cam_data = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cam_data); scene.collection.objects.link(cam); scene.camera = cam
def shoot(name, loc, target, lens, res, show_phone=False, dof=None):
    for o in [phone, *phone.children]: o.hide_render = not show_phone
    cam.location = loc
    d = Vector(target) - Vector(loc); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam_data.lens = lens
    cam_data.dof.use_dof = bool(dof)
    if dof: cam_data.dof.focus_distance = d.length; cam_data.dof.aperture_fstop = dof
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('rendered', name, flush=True)

shots = sys.argv[3].split(',') if len(sys.argv) > 3 else ['hero', 'cara', 'perfil', 'movil']
if 'herocut' in shots:
    scene.render.film_transparent = True; fl.is_shadow_catcher = True
    shoot('hero-cut', (0.9, -4.2, 1.25), (0, 0, 0.55), 62, (1000, 1250))
    scene.render.film_transparent = False; fl.is_shadow_catcher = False
if 'hero' in shots: shoot('hero', (0.9, -4.2, 1.25), (0, 0, 0.55), 62, (1200, 1500))
if 'cara' in shots: shoot('cara', (1.3, -2.3, 1.35), (0, -0.1, 0.74), 80, (1600, 1200), dof=4.0)
if 'perfil' in shots: shoot('perfil', (4.4, -0.6, 0.9), (0, -0.05, 0.52), 82, (1600, 1200))
if 'movil' in shots: shoot('movil', (-1.7, -4.4, 1.6), (0, -0.1, 0.72), 62, (1600, 1200), show_phone=True)
