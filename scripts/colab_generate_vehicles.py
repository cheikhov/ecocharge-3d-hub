"""
Google Colab T4 GPU Pipeline for generating optimized PBR 3D GLB models
for the ECOCHARGE E-Bike and E-Scooter bays.

Run in Google Colab (T4 GPU runtime) in 3 lightweight stages so 12.7 GB CPU RAM
never overflows:
  Stage 1: Compile Hunyuan3D-2 CUDA extensions & generate clean 512px studio refs (SDXL-Turbo + u2netp)
  Stage 2: Generate 3D meshes via Hunyuan3D-2mini-Turbo & bake PBR textures via Hunyuan3DPaintPipeline
  Stage 3: Normalize, ground-align (min_y = 0, front +Z), decimate (<18k tris), compress textures (512px JPEG),
           and export ebike.glb + escooter.glb
"""

STAGE_1_CODE = r"""
!pip install -q trimesh pygltflib rembg onnxruntime fast_simplification diffusers transformers accelerate einops omegaconf ninja pybind11 scikit-image opencv-python-headless pytorch-lightning xatlas
!rm -rf Hunyuan3D-2 && git clone --depth 1 https://github.com/Tencent/Hunyuan3D-2.git
!cd Hunyuan3D-2/hy3dgen/texgen/custom_rasterizer && python setup.py install -q
!cd Hunyuan3D-2/hy3dgen/texgen/differentiable_renderer && python setup.py build_ext --inplace -q

with open("Hunyuan3D-2/hy3dgen/shapegen/postprocessors.py", "w") as f:
    f.write("""import trimesh
import numpy as np

def _largest_components(mesh, min_ratio=0.05):
    parts = mesh.split(only_watertight=False)
    if len(parts) <= 1:
        return mesh
    max_v = max(len(p.vertices) for p in parts)
    keep = [p for p in parts if len(p.vertices) >= max_v * min_ratio]
    return trimesh.util.concatenate(keep) if keep else parts[0]

class FloaterRemover:
    def __call__(self, mesh):
        return _largest_components(mesh, 0.04)

class DegenerateFaceRemover:
    def __call__(self, mesh):
        if hasattr(mesh, "update_faces"):
            mesh.update_faces(mesh.nondegenerate_faces())
            mesh.remove_unreferenced_vertices()
        return mesh

class FaceReducer:
    def __call__(self, mesh, max_facenum=18000):
        if len(mesh.faces) <= max_facenum:
            return mesh
        try:
            import fast_simplification
            ratio = 1.0 - (max_facenum / max(len(mesh.faces), 1))
            v, f = fast_simplification.simplify(
                np.asarray(mesh.vertices, dtype=np.float32),
                np.asarray(mesh.faces, dtype=np.int32),
                target_reduction=min(max(ratio, 0.05), 0.96),
            )
            return trimesh.Trimesh(vertices=v, faces=f, process=True)
        except Exception:
            return mesh

MeshSimplifier = FaceReducer
""")

import types, sys, os, torch, gc
if "pymeshlab" not in sys.modules:
    sys.modules["pymeshlab"] = types.ModuleType("pymeshlab")

from diffusers import AutoPipelineForText2Image
from rembg import remove, new_session
from PIL import Image

sys.path.insert(0, os.path.abspath("Hunyuan3D-2"))
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline
from hy3dgen.texgen import Hunyuan3DPaintPipeline
print("IMPORTS_OK:", torch.cuda.get_device_name(0))

pipe = AutoPipelineForText2Image.from_pretrained(
    "stabilityai/sdxl-turbo", torch_dtype=torch.float16, variant="fp16"
).to("cuda")
rembg_sess = new_session("u2netp")

def make_ref(prompt, neg, out_path, seed):
    img = pipe(
        prompt=prompt,
        negative_prompt=neg,
        num_inference_steps=4,
        guidance_scale=0.0,
        height=512,
        width=512,
        generator=torch.Generator("cuda").manual_seed(seed),
    ).images[0]
    rgba = remove(img, session=rembg_sess)
    rgba.save(out_path)
    print("Saved", out_path, rgba.size)

make_ref(
    "Clean 3D product render of a modern sleek electric urban mountain bike, matte black titanium and emerald green hydroformed frame, integrated downtube battery, thick knobby black tires, front suspension fork, hydraulic disc brakes, handlebars, saddle, isolated centered on pure solid white background, full vehicle visible, studio lighting",
    "person, rider, human, shadow, ground, cropped, partial wheel, text, blurry",
    "bike_ref.png",
    42,
)

make_ref(
    "Clean 3D product render of a modern sleek urban electric kick scooter, matte dark charcoal aluminum deck with bright green LED edge accent, upright angled steering column with handlebar display and brake lever, chunky black wheels, suspension fork, isolated centered on pure solid white background, full scooter visible, studio lighting",
    "person, rider, human, shadow, ground, cropped, partial wheel, text, blurry",
    "scooter_ref.png",
    77,
)

del pipe, rembg_sess
gc.collect()
torch.cuda.empty_cache()
print("STEP1_DONE")
"""

STAGE_2_CODE = r"""
import sys, os, gc, torch, trimesh
import numpy as np
from PIL import Image
from IPython.display import display

sys.path.insert(0, os.path.abspath("Hunyuan3D-2"))
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline, FloaterRemover, DegenerateFaceRemover, FaceReducer
from hy3dgen.texgen import Hunyuan3DPaintPipeline

# 0. Show reference images so we can verify cleanliness before 3D lifting
combo = Image.new("RGBA", (1024, 512), (240, 244, 248, 255))
b_img = Image.open("bike_ref.png")
s_img = Image.open("scooter_ref.png")
combo.paste(b_img, (0, 0), b_img)
combo.paste(s_img, (512, 0), s_img)
combo.save("refs_preview.png")
display(combo)

# 1. Stage 2A: GPU Shape Generation via Hunyuan3D-2mini-Turbo
shape_pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
    "tencent/Hunyuan3D-2mini",
    subfolder="hunyuan3d-dit-v2-mini-turbo",
    use_safetensors=True,
    device="cuda",
)

cleaner = FloaterRemover()
degen = DegenerateFaceRemover()
reducer = FaceReducer()

for name, img in [("bike", b_img), ("scooter", s_img)]:
    mesh = shape_pipe(
        image=img,
        num_inference_steps=10,
        octree_resolution=320,
        num_chunks=20000,
        generator=torch.manual_seed(42),
    )[0]
    mesh = cleaner(mesh)
    mesh = degen(mesh)
    mesh = reducer(mesh, max_facenum=18000)
    mesh.export(f"{name}_shape.glb")
    print(f"Saved {name}_shape.glb -> faces:", len(mesh.faces))

del shape_pipe
gc.collect()
torch.cuda.empty_cache()

# 2. Stage 2B: Fast FP16 Paint Weights + Multi-View PBR Texture Synthesis
import os
os.environ["HF_HUB_DISABLE_XET"] = "1"
os.environ["HF_HUB_ENABLE_HF_TRANSFER"] = "1"
from huggingface_hub import HfApi, hf_hub_download, snapshot_download

base = "/content/hy3d_weights"
os.makedirs(base, exist_ok=True)
delight_snap = snapshot_download("tencent/Hunyuan3D-2", allow_patterns=["hunyuan3d-delight-v2-0/*"])
os.system(f"ln -sfn {delight_snap}/hunyuan3d-delight-v2-0 {base}/hunyuan3d-delight-v2-0")
for f in HfApi().list_repo_files("tencent/Hunyuan3D-2"):
    if f.startswith("hunyuan3d-paint-v2-0-turbo/") and f != "hunyuan3d-paint-v2-0-turbo/unet/diffusion_pytorch_model.safetensors":
        hf_hub_download("tencent/Hunyuan3D-2", filename=f, local_dir=base)

mv_path = "Hunyuan3D-2/hy3dgen/texgen/utils/multiview_utils.py"
mv_txt = open(mv_path).read()
if "trust_remote_code=True" not in mv_txt:
    mv_txt = mv_txt.replace(
        "custom_pipeline=custom_pipeline_path, torch_dtype=torch.float16)",
        "custom_pipeline=custom_pipeline_path, torch_dtype=torch.float16, trust_remote_code=True, use_safetensors=True, low_cpu_mem_usage=True)",
    )
    open(mv_path, "w").write(mv_txt)

from safetensors.torch import save_file
paint_root = f"{base}/hunyuan3d-paint-v2-0-turbo"
for rel_bin, rel_st in [
    ("unet/diffusion_pytorch_model.bin", "unet/diffusion_pytorch_model.safetensors"),
    ("text_encoder/pytorch_model.bin", "text_encoder/model.safetensors"),
    ("vae/diffusion_pytorch_model.bin", "vae/diffusion_pytorch_model.safetensors"),
]:
    bp = os.path.join(paint_root, rel_bin)
    sp = os.path.join(paint_root, rel_st)
    if os.path.exists(bp) and not os.path.exists(sp):
        sd = torch.load(bp, map_location="cpu", mmap=True, weights_only=True)
        sd = {k: (v.half() if v.is_floating_point() else v).contiguous() for k, v in sd.items()}
        save_file(sd, sp)
        del sd; gc.collect()
        os.remove(bp)

for mpath in [
    "Hunyuan3D-2/hy3dgen/texgen/hunyuanpaint/unet/modules.py",
    os.path.join(paint_root, "unet/modules.py"),
]:
    if os.path.exists(mpath):
        txt = open(mpath).read()
        txt = txt.replace(
            "os.path.join(pretrained_model_name_or_path, 'diffusion_pytorch_model.bin')",
            "os.path.join(pretrained_model_name_or_path, 'diffusion_pytorch_model.safetensors' if os.path.exists(os.path.join(pretrained_model_name_or_path, 'diffusion_pytorch_model.safetensors')) else 'diffusion_pytorch_model.bin')",
        ).replace(
            "torch.load(unet_ckpt_path, map_location='cpu', weights_only=True)",
            "(__import__('safetensors.torch', fromlist=['load_file']).load_file(unet_ckpt_path, device='cpu') if unet_ckpt_path.endswith('.safetensors') else torch.load(unet_ckpt_path, map_location='cpu', weights_only=True))",
        )
        open(mpath, "w").write(txt)

from hy3dgen.texgen.pipelines import Hunyuan3DTexGenConfig, Hunyuan3DPaintPipeline
from hy3dgen.texgen.utils.dehighlight_utils import Light_Shadow_Remover
from hy3dgen.texgen.utils.multiview_utils import Multiview_Diffusion_Net

cfg = Hunyuan3DTexGenConfig(
    f"{base}/hunyuan3d-delight-v2-0",
    f"{base}/hunyuan3d-paint-v2-0-turbo",
    "hunyuan3d-paint-v2-0-turbo",
)
cfg.render_size = 1024
cfg.texture_size = 1024

# Sequential Pass 1 (Delight) then Pass 2 (Multiview Paint) keeps CPU RAM < 6 GB
delight = Light_Shadow_Remover(cfg)
def _recenter(im, border_ratio=0.2):
    alpha = np.array(im)[:, :, 3]
    nz = np.argwhere(alpha > 0)
    r0, c0 = nz.min(axis=0); r1, c1 = nz.max(axis=0)
    crop = im.crop((c0, r0, c1 + 1, r1 + 1))
    w, h = crop.size
    bw, bh = int(w * border_ratio), int(h * border_ratio)
    sq = max(w + 2 * bw, h + 2 * bh)
    out = Image.new("RGBA", (sq, sq), (255, 255, 255, 0))
    out.paste(crop, ((sq - (w + 2 * bw)) // 2 + bw, (sq - (h + 2 * bh)) // 2 + bh))
    return out

for name, img in [("bike", b_img), ("scooter", s_img)]:
    delight(_recenter(img)).save(f"{name}_delight.png")
del delight; gc.collect(); torch.cuda.empty_cache()

class SeqPaintPipeline(Hunyuan3DPaintPipeline):
    def load_models(self):
        torch.cuda.empty_cache()
        self.models["delight_model"] = lambda img: img
        self.models["multiview_model"] = Multiview_Diffusion_Net(self.config)

paint_pipe = SeqPaintPipeline(cfg)

for name in ["bike", "scooter"]:
    m = trimesh.load(f"{name}_shape.glb", force="mesh")
    textured = paint_pipe(m, image=Image.open(f"{name}_delight.png"))
    textured.export(f"{name}_textured.glb")
    print(f"Saved {name}_textured.glb")

del paint_pipe
gc.collect()
torch.cuda.empty_cache()
print("STEP2_DONE")
"""

STAGE_3_CODE = r"""
import io, os, math, trimesh, pygltflib, numpy as np
from PIL import Image
from google.colab import files

def normalize_and_compress(in_path, out_path, rot_y_deg, target_len_z, tex_res=512, jpeg_q=88):
    m = trimesh.load(in_path, force="mesh")
    m.apply_transform(trimesh.transformations.rotation_matrix(math.radians(rot_y_deg), [0, 1, 0]))
    s = target_len_z / (m.bounds[1, 2] - m.bounds[0, 2])
    m.apply_transform(trimesh.transformations.scale_matrix(s))
    cx = 0.5 * (m.bounds[0, 0] + m.bounds[1, 0])
    cz = 0.5 * (m.bounds[0, 2] + m.bounds[1, 2])
    my = m.bounds[0, 1]
    m.apply_transform(trimesh.transformations.translation_matrix([-cx, -my, -cz]))

    tmp_path = "_tmp_" + out_path
    m.export(tmp_path)

    gltf = pygltflib.GLTF2().load(tmp_path)
    blob = bytes(gltf.binary_blob())
    new_blob = bytearray()
    bv_map = {}

    if gltf.images and gltf.images[0].bufferView is not None:
        img0 = gltf.images[0]
        bv = gltf.bufferViews[img0.bufferView]
        off = bv.byteOffset or 0
        raw = blob[off : off + bv.byteLength]
        pil_img = Image.open(io.BytesIO(raw)).convert("RGB").resize((tex_res, tex_res), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        pil_img.save(buf, format="JPEG", quality=jpeg_q, optimize=True)
        bv_map[img0.bufferView] = buf.getvalue()
        img0.mimeType = "image/jpeg"

    for idx, bv in enumerate(gltf.bufferViews):
        while len(new_blob) % 4 != 0:
            new_blob.append(0)
        new_off = len(new_blob)
        old_off = bv.byteOffset or 0
        chunk = bv_map[idx] if idx in bv_map else blob[old_off : old_off + bv.byteLength]
        new_blob.extend(chunk)
        bv.byteOffset = new_off
        bv.byteLength = len(chunk)

    while len(new_blob) % 4 != 0:
        new_blob.append(0)
    gltf.buffers[0].byteLength = len(new_blob)
    gltf.set_binary_blob(bytes(new_blob))
    gltf.save_binary(out_path)
    os.remove(tmp_path)
    print(f"FINAL {out_path}: {os.path.getsize(out_path)/1024:.1f} KB")

normalize_and_compress("bike_textured.glb", "ebike.glb", rot_y_deg=-90.0, target_len_z=1.48)
normalize_and_compress("scooter_textured.glb", "escooter.glb", rot_y_deg=90.0, target_len_z=1.10)
files.download("ebike.glb")
files.download("escooter.glb")
print("STAGE3_DONE")
"""
