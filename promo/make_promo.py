import math, os, sys, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np

W, H = 960, 540
FPS = 12
DUR = 22.0
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("PROMO_OUT") or HERE
os.makedirs(OUT_DIR, exist_ok=True)
FRAMES_DIR = os.environ.get("PROMO_FRAMES") or os.path.join(tempfile.gettempdir(), "gh-login-promo-frames")
OUT_GIF = os.path.join(OUT_DIR, "gh-login-wizard-promo.gif")
OUT_MP4 = os.path.join(OUT_DIR, "gh-login-wizard-promo.mp4")
OUT_COVER = os.path.join(OUT_DIR, "gh-login-wizard-promo-cover.png")

TEXT = (230, 237, 243)
MUTED = (150, 165, 185)
DIM = (104, 120, 140)
SKY = (125, 211, 252)
GREEN = (134, 239, 172)
AMBER = (252, 211, 77)
RED = (252, 165, 165)
VIOLET = (167, 139, 250)
PANEL = (13, 19, 33)
PANEL2 = (17, 24, 40)
BORDER = (38, 51, 72)

def font(size, bold=False, mono=False, mono_cn=False):
    if mono_cn:
        return ImageFont.truetype("C:/Windows/Fonts/simsun.ttc", size)
    if mono:
        return ImageFont.truetype("C:/Windows/Fonts/consola.ttf", size)
    return ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc" if bold else "C:/Windows/Fonts/msyh.ttc", size)

F = {
    "mono": font(15, mono=True),
    "mono_s": font(12, mono=True),
    "mono_cn": font(14, mono_cn=True),
    "body": font(15),
    "body_b": font(15, bold=True),
    "small": font(13),
    "tiny": font(11),
    "h1": font(52, bold=True),
    "h2": font(24, bold=True),
    "h3": font(19, bold=True),
    "code": font(28, bold=True, mono=True),
    "key": font(13, bold=True),
}

def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))

def ease(x):
    x = clamp(x)
    return 1 - (1 - x) ** 3

def fade(t, start, dur=0.35):
    return ease((t - start) / dur) if dur > 0 else 1.0

def make_bg():
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    base = np.zeros((H, W, 3), dtype=np.float32)
    base[..., 0] = 6 + 6 * (yy / H)
    base[..., 1] = 10 + 8 * (yy / H)
    base[..., 2] = 18 + 14 * (yy / H)
    def glow(cx, cy, radius, color, strength):
        d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / radius
        g = np.clip(1 - d, 0, 1) ** 3 * strength
        for i in range(3):
            base[..., i] += g * color[i]
    glow(W * 0.18, H * 0.12, W * 0.8, (50, 40, 110), 0.55)
    glow(W * 0.88, H * 0.95, W * 0.7, (12, 70, 90), 0.35)
    img = Image.fromarray(base.clip(0, 255).astype(np.uint8), "RGB").convert("RGBA")
    d = ImageDraw.Draw(img)
    return img

BG = make_bg()

def tx(d, xy, s, f, color, a=255, anchor="la", dy=0):
    if a <= 0 or not s:
        return
    d.text((xy[0], xy[1] + dy), s, font=f, fill=color + (int(a),), anchor=anchor)

def rounded(d, box, r, fill, outline=None, width=1, a=255):
    d.rounded_rectangle(box, radius=r, fill=fill + (int(a),), outline=(outline + (int(a),)) if outline else None, width=width)

def window(img, title, step, a=255, box=(56, 40, 904, 468)):
    x0, y0, x1, y1 = box
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.rounded_rectangle((x0 + 10, y0 + 18, x1 + 10, y1 + 20), 18, fill=(0, 0, 0, 170))
    sh = sh.filter(ImageFilter.GaussianBlur(16))
    img.alpha_composite(sh)
    d = ImageDraw.Draw(img)
    rounded(d, box, 18, PANEL2 if False else PANEL, BORDER, 2, a)
    d.rounded_rectangle((x0, y0, x1, y0 + 44), 18, fill=(18, 26, 43, int(a)))
    d.rectangle((x0, y0 + 30, x1, y0 + 44), fill=(18, 26, 43, int(a)))
    for i, c in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]):
        d.ellipse((x0 + 18 + i * 18, y0 + 16, x0 + 28 + i * 18, y0 + 26), fill=c + (int(a),))
    tx(d, (x0 + 84, y0 + 11), title, font(16, bold=True), TEXT, a)
    if step:
        tx(d, (x1 - 24, y0 + 13), step, font(12), DIM, a, anchor="ra")
    d.line((x0 + 18, y0 + 44, x1 - 18, y0 + 44), fill=BORDER + (int(a),))
    return d

def keycap(d, x, y, key, label, a=255):
    w = d.textlength(key, font=F["key"]) + 14
    rounded(d, (x, y - 12, x + w, y + 6), 6, (40, 54, 74), None, 0, a)
    tx(d, (x + 7, y - 9), key, F["key"], TEXT, a)
    tx(d, (x + w + 7, y - 9), label, F["small"], MUTED, a)
    return x + w + 7 + d.textlength(label, font=F["small"])

def grad_title(img, xy, s, f, c1, c2, a=255, anchor="la"):
    mask = Image.new("L", (W, H), 0)
    md = ImageDraw.Draw(mask)
    md.text(xy, s, font=f, fill=int(a), anchor=anchor)
    if not mask.getbbox():
        return
    xs = np.linspace(0, 1, W, dtype=np.float32)[None, :]
    grad = np.zeros((H, W, 3), dtype=np.uint8)
    for i in range(3):
        grad[..., i] = (c1[i] + (c2[i] - c1[i]) * xs).astype(np.uint8)
    layer = Image.fromarray(grad, "RGB").convert("RGBA")
    layer.putalpha(mask)
    img.alpha_composite(layer)

def caption(img, s, a):
    d = ImageDraw.Draw(img)
    tx(d, (W / 2, 508), s, font(14), MUTED, a, anchor="ma")

def scene_hook(t):
    a = fade(t, 0.0, 0.5)
    d = ImageDraw.Draw(IMG)
    cmd = "gh auth login --hostname github.com"
    n = int(len(cmd) * clamp((t - 0.15) / 0.7))
    tx(d, (W / 2, 150), "$ " + cmd[:n], F["mono"], SKY, a, anchor="ma")
    if t > 0.95:
        a2 = fade(t, 0.95, 0.3)
        tx(d, (W / 2, 196), "error connecting to github.com: tls: handshake failure", F["small"], RED, a2, anchor="ma")
    if t > 1.35:
        a3 = fade(t, 1.35, 0.4)
        tx(d, (W / 2, 258), "先别急着怀疑自己", F["h2"], TEXT, a3, anchor="ma")
        tx(d, (W / 2, 292), "国内直连 GitHub，经常就卡在握手这一下。", F["body"], MUTED, a3, anchor="ma")

def scene_title(t):
    a = fade(t, 0.0, 0.5)
    for i in range(6):
        r = 120 + i * 12
        a2 = int(18 * a)
        d = ImageDraw.Draw(IMG)
        d.ellipse((W / 2 - r, 235 - r * 0.6, W / 2 + r, 235 + r * 0.6), outline=(125, 211, 252, a2), width=1)
    grad_title(IMG, (W / 2, 190), "gh 登录向导", F["h1"], VIOLET, SKY, a, anchor="ma")
    d = ImageDraw.Draw(IMG)
    tx(d, (W / 2, 262), "给第一次用命令行的你", F["h3"], TEXT, fade(t, 0.25), anchor="ma")
    tx(d, (W / 2, 300), "中国宝宝版 · 每一步都有中文解释", F["small"], MUTED, fade(t, 0.4), anchor="ma")
    chips = ["体检", "中文解释", "失败兜底"]
    total = sum(d.textlength(c, font=F["small"]) + 30 for c in chips) + 18 * (len(chips) - 1)
    x = W / 2 - total / 2
    ca = fade(t, 0.6)
    for c in chips:
        w = d.textlength(c, font=F["small"]) + 30
        rounded(d, (x, 344, x + w, 376), 16, (28, 40, 60), BORDER, 1, ca)
        tx(d, (x + w / 2, 351), c, F["small"], SKY, ca, anchor="ma")
        x += w + 18

def scene_doctor(t):
    a = fade(t, 0.0, 0.4)
    d = window(IMG, "体检", "第 1 步 / 共 4 步", a)
    x0, y0 = 56, 40
    tx(d, (x0 + 30, y0 + 66), "先看看这台电脑准备得怎么样…", F["body_b"], TEXT, a)
    rows = [
        ("√", "gh 命令", "2.105.0", GREEN),
        ("√", "git 命令", "2.56.1", GREEN),
        ("√", "DNS 解析", "20.205.243.166", GREEN),
        ("√", "TCP 443 连接", "43ms", GREEN),
        ("×", "HTTPS 握手", "ECONNRESET", RED),
        ("!", "代理设置", "本机 7890 未设环境变量", AMBER),
    ]
    for i, (mark, label, detail, color) in enumerate(rows):
        ra = fade(t, 0.35 + i * 0.3, 0.25)
        if ra <= 0:
            continue
        y = y0 + 108 + i * 27
        tx(d, (x0 + 34, y), mark, font(15, bold=True), color, ra)
        tx(d, (x0 + 58, y), label, F["body"], TEXT, ra)
        tx(d, (x0 + 210, y), detail, F["body"], MUTED, ra)
    ba = fade(t, 2.45, 0.4)
    if ba > 0:
        box = (x0 + 30, y0 + 282, 904 - 30, y0 + 356)
        rounded(d, box, 12, (28, 22, 12), AMBER, 1, ba)
        tx(d, (x0 + 48, y0 + 298), "能摸到 GitHub，握手没走完就断了。", F["body"], AMBER, ba)
        tx(d, (x0 + 48, y0 + 324), "按 p 走本机代理，或按回车改用令牌。", F["body"], MUTED, ba)
    caption(IMG, "先分清是 DNS、TCP 还是握手断的。", fade(t, 2.9))

def scene_code(t):
    a = fade(t, 0.0, 0.4)
    d = window(IMG, "该你了", "第 3 步 / 共 4 步", a)
    x0, y0 = 56, 40
    tx(d, (x0 + 30, y0 + 64), "gh 把设备码拿回来了。15 分钟内有效，只能用一次。", F["body"], MUTED, a)
    ba = fade(t, 0.35, 0.4)
    box = (x0 + 190, y0 + 100, 904 - 190, y0 + 190)
    rounded(d, box, 12, (30, 24, 12), AMBER, 2, ba)
    code = "A 4 F 8  -  5 4 D D"
    n = int(len(code) * clamp((t - 0.5) / 0.8))
    tx(d, (W / 2, y0 + 122), code[:n], F["code"], AMBER, ba, anchor="ma")
    tx(d, (W / 2, y0 + 162), "已复制到剪贴板，直接 Ctrl+V", F["small"], MUTED, fade(t, 1.0), anchor="ma")
    steps = [
        "1   打开 github.com/login/device",
        "2   输入设备码，点 Continue",
        "3   点 Authorize github，回来按回车",
    ]
    for i, s in enumerate(steps):
        sa = fade(t, 1.15 + i * 0.3, 0.3)
        tx(d, (x0 + 60, y0 + 218 + i * 28), s, F["body"], TEXT, sa)
    tx(d, (x0 + 60, y0 + 316), "网页上的英文，它会一句句对照。", F["small"], SKY, fade(t, 2.1))
    caption(IMG, "8 位码放大、复制；网页英文逐句翻译。", fade(t, 2.5))

def scene_error(t):
    a = fade(t, 0.0, 0.4)
    d = window(IMG, "出了点问题", "第 3 步 / 共 4 步", a)
    x0, y0 = 56, 40
    tx(d, (x0 + 30, y0 + 60), "error connecting to github.com: tls: handshake failure", F["mono_s"], DIM, fade(t, 0.2))
    tx(d, (x0 + 30, y0 + 88), "连不上 GitHub：握手被掐断", F["h3"], AMBER, fade(t, 0.35))
    tx(d, (x0 + 30, y0 + 126), "能连到服务器，但加密握手没走完就断了。", F["body"], MUTED, fade(t, 0.5))
    tx(d, (x0 + 30, y0 + 152), "国内直连常这样，不是你操作错了。", F["body"], MUTED, fade(t, 0.6))
    ka = fade(t, 0.95)
    x = x0 + 30
    for k, l in [("p", "走本机代理"), ("t", "改用令牌"), ("回车", "再试一次")]:
        x = keycap(d, x, y0 + 214, k, l, ka) + 22
    tx(d, (x0 + 30, y0 + 256), "同样的报错，翻译成人话，再给三步能做的事。", F["small"], SKY, fade(t, 1.3))
    caption(IMG, "报错不是终点，是下一步的线索。", fade(t, 1.8))

def scene_done(t):
    a = fade(t, 0.0, 0.4)
    d = window(IMG, "完成", "第 4 步 / 共 4 步", a)
    tx(d, (W / 2, 132), "√ 登录成功", F["h2"], GREEN, fade(t, 0.2), anchor="ma")
    tx(d, (W / 2, 176), "@octocat-cn", font(18, bold=True, mono=True), TEXT, fade(t, 0.35), anchor="ma")
    cmds = [
        "gh repo create 我的项目 --public --source=. --push",
        "git clone https://github.com/用户名/仓库名.git",
        "gh auth login --hostname github.com",
    ]
    for i, c in enumerate(cmds):
        ca = fade(t, 0.55 + i * 0.2, 0.3)
        tx(d, (100, 226 + i * 30), c, F["mono_cn"], SKY, ca)
    chips = ["零依赖", "不写系统", "不传数据"]
    d2 = ImageDraw.Draw(IMG)
    total = sum(d2.textlength(c, font=F["small"]) + 30 for c in chips) + 16 * 2
    x = W / 2 - total / 2
    ca = fade(t, 1.35)
    for c in chips:
        w = d2.textlength(c, font=F["small"]) + 30
        rounded(d2, (x, 330, x + w, 360), 15, (22, 36, 34), (54, 90, 80), 1, ca)
        tx(d2, (x + w / 2, 336), c, F["small"], GREEN, ca, anchor="ma")
        x += w + 16
    caption(IMG, "登录完，顺手把 git 提交署名也配好。", fade(t, 1.6))

def scene_end(t):
    a = fade(t, 0.0, 0.5)
    grad_title(IMG, (W / 2, 170), "gh 登录向导", F["h1"], VIOLET, SKY, a, anchor="ma")
    d = ImageDraw.Draw(IMG)
    tx(d, (W / 2, 246), "双击 启动.cmd", font(26, bold=True), TEXT, fade(t, 0.3), anchor="ma")
    tx(d, (W / 2, 300), "体检 · 中文解释 · 失败兜底 · 一个文件夹", F["body"], MUTED, fade(t, 0.5), anchor="ma")
    tx(d, (W / 2, 352), "MIT 许可  ·  非官方  ·  与 GitHub, Inc. 无关联", F["tiny"], DIM, fade(t, 0.7), anchor="ma")

SCENES = [
    (0.0, 2.2, scene_hook),
    (2.2, 4.6, scene_title),
    (4.6, 9.1, scene_doctor),
    (9.1, 13.5, scene_code),
    (13.5, 17.1, scene_error),
    (17.1, 20.3, scene_done),
    (20.3, 22.0, scene_end),
]

def render(t):
    global IMG
    IMG = BG.copy()
    for start, end, fn in SCENES:
        if start <= t < end:
            fn(t - start)
            break
    else:
        if t >= SCENES[-1][1]:
            SCENES[-1][2](t - SCENES[-1][0])
    return IMG.convert("RGB")

def main():
    clips = []
    arg = sys.argv[1] if len(sys.argv) > 1 else "gif"
    frames_dir = FRAMES_DIR
    os.makedirs(frames_dir, exist_ok=True)
    n = int(DUR * FPS)
    raw = []
    for i in range(n):
        im = render(i / FPS)
        im.save(os.path.join(frames_dir, "%04d.png" % i))
        if i in (int(3.2 * FPS), int(6.5 * FPS), int(11.0 * FPS), int(15.0 * FPS), int(18.5 * FPS), int(21.0 * FPS)):
            im.save(os.path.join(FRAMES_DIR, "preview-%05.1f.png" % (i / FPS)))
    print("rendered", n, "frames")
    ff = None
    vendor = os.path.join(HERE, "_vendor")
    if os.path.isdir(vendor):
        sys.path.insert(0, vendor)
        try:
            import imageio_ffmpeg
            ff = imageio_ffmpeg.get_ffmpeg_exe()
        except Exception:
            ff = None
    if ff and arg in ("mp4", "both"):
        cmd = [ff, "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "%dx%d" % (W, H), "-r", str(FPS),
               "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", OUT_MP4]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        for i in range(n):
            im = Image.open(os.path.join(frames_dir, "%04d.png" % i)).convert("RGB")
            proc.stdin.write(im.tobytes())
        proc.stdin.close()
        proc.wait()
        print("wrote", OUT_MP4)
    if arg in ("gif", "both"):
        frames = []
        for i in range(n):
            im = Image.open(os.path.join(frames_dir, "%04d.png" % i)).convert("RGB")
            frames.append(im.quantize(colors=64, method=Image.MEDIANCUT, dither=Image.NONE))
        frames[0].save(OUT_GIF, save_all=True, append_images=frames[1:], duration=int(1000 / FPS), loop=0, optimize=True, disposal=2)
        print("wrote", OUT_GIF, os.path.getsize(OUT_GIF) // 1024, "KB")
    Image.open(os.path.join(frames_dir, "%04d.png" % int(3.2 * FPS))).save(OUT_COVER)

if __name__ == "__main__":
    main()