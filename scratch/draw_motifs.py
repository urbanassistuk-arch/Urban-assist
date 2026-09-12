import math
from PIL import Image, ImageDraw

# Brand palette colors
EMBER_DEEP = (200, 69, 24, 255)       # #C84518
INK_DARK = (19, 32, 44, 220)          # Soft ink-tinted dark disc with subtle transparency
INK_BORDER = (9, 38, 52, 180)         # Scrim tone
WHITE = (255, 255, 255, 255)

SCALE = 4  # 4x supersampling for crisp vector rendering

def create_circle_node(draw, cx, cy, r, border_color=EMBER_DEEP, fill_color=INK_DARK, border_w=3.5*SCALE):
    # Draw filled circle
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill_color, outline=border_color, width=int(border_w))

def draw_dotted_line(draw, x1, y1, x2, y2, color=EMBER_DEEP, width=3*SCALE, dash_len=8*SCALE, gap_len=8*SCALE):
    dx = x2 - x1
    dy = y2 - y1
    dist = math.hypot(dx, dy)
    if dist == 0:
        return
    ux = dx / dist
    uy = dy / dist
    
    curr = 0
    while curr < dist:
        end = min(curr + dash_len, dist)
        sx = x1 + ux * curr
        sy = y1 + uy * curr
        ex = x1 + ux * end
        ey = y1 + uy * end
        draw.line([(sx, sy), (ex, ey)], fill=color, width=int(width))
        curr += dash_len + gap_len

def draw_arrow_head(draw, tip_x, tip_y, angle, color=EMBER_DEEP, size=12*SCALE, width=3*SCALE):
    # Arrow pointing at angle (radians)
    left_angle = angle + math.radians(145)
    right_angle = angle - math.radians(145)
    
    lx = tip_x + size * math.cos(left_angle)
    ly = tip_y + size * math.sin(left_angle)
    rx = tip_x + size * math.cos(right_angle)
    ry = tip_y + size * math.sin(right_angle)
    
    draw.line([(lx, ly), (tip_x, tip_y)], fill=color, width=int(width))
    draw.line([(rx, ry), (tip_x, tip_y)], fill=color, width=int(width))

# --- ICONS ---
def draw_id_card_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=2.8*SCALE):
    # Card outline
    w, h = 34 * SCALE, 24 * SCALE
    x0, y0 = cx - w/2, cy - h/2
    draw.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius=3*SCALE, outline=color, width=int(stroke_w))
    # Head & shoulders on left
    hx, hy = x0 + 10*SCALE, cy - 3*SCALE
    hr = 4*SCALE
    draw.ellipse([hx - hr, hy - hr, hx + hr, hy + hr], outline=color, width=int(stroke_w))
    # Shoulder arc
    draw.arc([hx - 7*SCALE, hy + 2*SCALE, hx + 7*SCALE, hy + 12*SCALE], start=190, end=350, fill=color, width=int(stroke_w))
    # Lines on right
    lx0, lx1 = x0 + 19*SCALE, x0 + w - 5*SCALE
    draw.line([(lx0, cy - 5*SCALE), (lx1, cy - 5*SCALE)], fill=color, width=int(stroke_w))
    draw.line([(lx0, cy), (lx1, cy)], fill=color, width=int(stroke_w))
    draw.line([(lx0, cy + 5*SCALE), (lx0 + 8*SCALE, cy + 5*SCALE)], fill=color, width=int(stroke_w))

def draw_document_tick_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=2.8*SCALE):
    # Document outline with fold
    w, h = 26 * SCALE, 32 * SCALE
    x0, y0 = cx - w/2, cy - h/2
    fold = 7 * SCALE
    pts = [
        (x0, y0),
        (x0 + w - fold, y0),
        (x0 + w, y0 + fold),
        (x0 + w, y0 + h),
        (x0, y0 + h),
        (x0, y0)
    ]
    draw.line(pts, fill=color, width=int(stroke_w))
    # Fold lines
    draw.line([(x0 + w - fold, y0), (x0 + w - fold, y0 + fold), (x0 + w, y0 + fold)], fill=color, width=int(stroke_w))
    # Tick mark
    tx, ty = cx - 1*SCALE, cy + 4*SCALE
    draw.line([(tx - 6*SCALE, ty - 1*SCALE), (tx - 1*SCALE, ty + 5*SCALE)], fill=color, width=int(stroke_w*1.1))
    draw.line([(tx - 1*SCALE, ty + 5*SCALE), (tx + 8*SCALE, ty - 6*SCALE)], fill=color, width=int(stroke_w*1.1))

def draw_shield_check_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=2.8*SCALE):
    w, h = 28 * SCALE, 32 * SCALE
    x0, y0 = cx - w/2, cy - h/2 - 2*SCALE
    # Shield shape points
    pts = [
        (x0, y0),
        (x0 + w, y0),
        (x0 + w, y0 + h * 0.5),
        (cx, y0 + h),
        (x0, y0 + h * 0.5),
        (x0, y0)
    ]
    draw.line(pts, fill=color, width=int(stroke_w))
    # Checkmark inside
    tx, ty = cx - 1*SCALE, cy + 1*SCALE
    draw.line([(tx - 5*SCALE, ty - 1*SCALE), (tx - 1*SCALE, ty + 4*SCALE)], fill=color, width=int(stroke_w*1.1))
    draw.line([(tx - 1*SCALE, ty + 4*SCALE), (tx + 7*SCALE, ty - 6*SCALE)], fill=color, width=int(stroke_w*1.1))

def draw_price_tag_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=2.8*SCALE):
    # Tag shape angled
    w, h = 26 * SCALE, 30 * SCALE
    x0, y0 = cx - w/2, cy - h/2
    cut = 9 * SCALE
    pts = [
        (x0 + cut, y0),
        (x0 + w, y0),
        (x0 + w, y0 + h),
        (x0, y0 + h),
        (x0, y0 + cut),
        (x0 + cut, y0)
    ]
    draw.line(pts, fill=color, width=int(stroke_w))
    # Hole
    hx, hy = x0 + 7*SCALE, y0 + 7*SCALE
    hr = 3*SCALE
    draw.ellipse([hx - hr, hy - hr, hx + hr, hy + hr], fill=color)

def draw_equals_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=3.2*SCALE):
    w = 22 * SCALE
    gap = 4.5 * SCALE
    draw.line([(cx - w/2, cy - gap), (cx + w/2, cy - gap)], fill=color, width=int(stroke_w))
    draw.line([(cx - w/2, cy + gap), (cx + w/2, cy + gap)], fill=color, width=int(stroke_w))

def draw_receipt_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=2.8*SCALE):
    w, h = 24 * SCALE, 32 * SCALE
    x0, y0 = cx - w/2, cy - h/2
    # Serrated bottom
    zigzag = 4 * SCALE
    pts = [
        (x0, y0),
        (x0 + w, y0),
        (x0 + w, y0 + h),
        (x0 + w * 0.75, y0 + h - zigzag),
        (x0 + w * 0.5, y0 + h),
        (x0 + w * 0.25, y0 + h - zigzag),
        (x0, y0 + h),
        (x0, y0)
    ]
    draw.line(pts, fill=color, width=int(stroke_w))
    # 3 horizontal receipt lines
    draw.line([(cx - 7*SCALE, cy - 7*SCALE), (cx + 7*SCALE, cy - 7*SCALE)], fill=color, width=int(stroke_w))
    draw.line([(cx - 7*SCALE, cy - 1*SCALE), (cx + 7*SCALE, cy - 1*SCALE)], fill=color, width=int(stroke_w))
    draw.line([(cx - 7*SCALE, cy + 5*SCALE), (cx + 3*SCALE, cy + 5*SCALE)], fill=color, width=int(stroke_w))

def draw_calendar_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=2.8*SCALE):
    w, h = 30 * SCALE, 28 * SCALE
    x0, y0 = cx - w/2, cy - h/2 + 2*SCALE
    draw.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius=3*SCALE, outline=color, width=int(stroke_w))
    # Rings on top
    r_w = 2*SCALE
    draw.line([(x0 + 7*SCALE, y0 - 3*SCALE), (x0 + 7*SCALE, y0 + 2*SCALE)], fill=color, width=int(stroke_w))
    draw.line([(x0 + w - 7*SCALE, y0 - 3*SCALE), (x0 + w - 7*SCALE, y0 + 2*SCALE)], fill=color, width=int(stroke_w))
    # Header bar
    draw.line([(x0, y0 + 8*SCALE), (x0 + w, y0 + 8*SCALE)], fill=color, width=int(stroke_w*0.9))
    # Grid dots
    for r in range(2):
        for c in range(3):
            gx = x0 + 7*SCALE + c * 8*SCALE
            gy = y0 + 14*SCALE + r * 7*SCALE
            draw.rectangle([gx - 1*SCALE, gy - 1*SCALE, gx + 1*SCALE, gy + 1*SCALE], fill=color)

def draw_coin_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=2.8*SCALE):
    r1 = 15 * SCALE
    r2 = 10 * SCALE
    r3 = 4 * SCALE
    draw.ellipse([cx - r1, cy - r1, cx + r1, cy + r1], outline=color, width=int(stroke_w))
    draw.ellipse([cx - r2, cy - r2, cx + r2, cy + r2], outline=color, width=int(stroke_w*0.8))
    draw.ellipse([cx - r3, cy - r3, cx + r3, cy + r3], fill=color)

def draw_gift_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=2.8*SCALE):
    w, h = 30 * SCALE, 28 * SCALE
    x0, y0 = cx - w/2, cy - h/2 + 3*SCALE
    lid_h = 7 * SCALE
    # Box body
    draw.rounded_rectangle([x0 + 2*SCALE, y0 + lid_h, x0 + w - 2*SCALE, y0 + h], radius=2*SCALE, outline=color, width=int(stroke_w))
    # Lid
    draw.rounded_rectangle([x0, y0, x0 + w, y0 + lid_h], radius=2*SCALE, outline=color, width=int(stroke_w))
    # Vertical ribbon
    draw.line([(cx, y0), (cx, y0 + h)], fill=color, width=int(stroke_w))
    # Bow on top
    bw, bh = 7 * SCALE, 5 * SCALE
    draw.arc([cx - bw, y0 - bh, cx, y0 + 2*SCALE], start=160, end=380, fill=color, width=int(stroke_w))
    draw.arc([cx, y0 - bh, cx + bw, y0 + 2*SCALE], start=160, end=380, fill=color, width=int(stroke_w))
