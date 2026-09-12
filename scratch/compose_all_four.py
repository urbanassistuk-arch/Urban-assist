import os
import math
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

SCALE = 4
NODE_R = 36 * SCALE  # 72px diameter at 1x
EMBER_DEEP = (200, 69, 24, 255)  # #C84518
INK_DARK = (19, 32, 44, 225)     # #13202C
WHITE = (255, 255, 255, 255)

# --- MOTIF DRAWING FUNCTIONS ---

def create_circle_node(draw, cx, cy, r, border_color=EMBER_DEEP, fill_color=INK_DARK, border_w=3.5*SCALE):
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

def draw_arrow_head(draw, tip_x, tip_y, angle, color=EMBER_DEEP, size=11*SCALE, width=3*SCALE):
    left_angle = angle + math.radians(145)
    right_angle = angle - math.radians(145)
    lx = tip_x + size * math.cos(left_angle)
    ly = tip_y + size * math.sin(left_angle)
    rx = tip_x + size * math.cos(right_angle)
    ry = tip_y + size * math.sin(right_angle)
    draw.line([(lx, ly), (tip_x, tip_y)], fill=color, width=int(width))
    draw.line([(rx, ry), (tip_x, tip_y)], fill=color, width=int(width))

def draw_id_card_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=2.8*SCALE):
    w, h = 34 * SCALE, 24 * SCALE
    x0, y0 = cx - w/2, cy - h/2
    draw.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius=3*SCALE, outline=color, width=int(stroke_w))
    hx, hy = x0 + 10*SCALE, cy - 3*SCALE
    hr = 4*SCALE
    draw.ellipse([hx - hr, hy - hr, hx + hr, hy + hr], outline=color, width=int(stroke_w))
    draw.arc([hx - 7*SCALE, hy + 2*SCALE, hx + 7*SCALE, hy + 12*SCALE], start=190, end=350, fill=color, width=int(stroke_w))
    lx0, lx1 = x0 + 19*SCALE, x0 + w - 5*SCALE
    draw.line([(lx0, cy - 5*SCALE), (lx1, cy - 5*SCALE)], fill=color, width=int(stroke_w))
    draw.line([(lx0, cy), (lx1, cy)], fill=color, width=int(stroke_w))
    draw.line([(lx0, cy + 5*SCALE), (lx0 + 8*SCALE, cy + 5*SCALE)], fill=color, width=int(stroke_w))

def draw_document_tick_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=2.8*SCALE):
    w, h = 26 * SCALE, 32 * SCALE
    x0, y0 = cx - w/2, cy - h/2
    fold = 7 * SCALE
    pts = [
        (x0, y0), (x0 + w - fold, y0), (x0 + w, y0 + fold),
        (x0 + w, y0 + h), (x0, y0 + h), (x0, y0)
    ]
    draw.line(pts, fill=color, width=int(stroke_w))
    draw.line([(x0 + w - fold, y0), (x0 + w - fold, y0 + fold), (x0 + w, y0 + fold)], fill=color, width=int(stroke_w))
    tx, ty = cx - 1*SCALE, cy + 4*SCALE
    draw.line([(tx - 6*SCALE, ty - 1*SCALE), (tx - 1*SCALE, ty + 5*SCALE)], fill=color, width=int(stroke_w*1.1))
    draw.line([(tx - 1*SCALE, ty + 5*SCALE), (tx + 8*SCALE, ty - 6*SCALE)], fill=color, width=int(stroke_w*1.1))

def draw_shield_check_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=2.8*SCALE):
    w, h = 28 * SCALE, 32 * SCALE
    x0, y0 = cx - w/2, cy - h/2 - 2*SCALE
    pts = [
        (x0, y0), (x0 + w, y0), (x0 + w, y0 + h * 0.5),
        (cx, y0 + h), (x0, y0 + h * 0.5), (x0, y0)
    ]
    draw.line(pts, fill=color, width=int(stroke_w))
    tx, ty = cx - 1*SCALE, cy + 1*SCALE
    draw.line([(tx - 5*SCALE, ty - 1*SCALE), (tx - 1*SCALE, ty + 4*SCALE)], fill=color, width=int(stroke_w*1.1))
    draw.line([(tx - 1*SCALE, ty + 4*SCALE), (tx + 7*SCALE, ty - 6*SCALE)], fill=color, width=int(stroke_w*1.1))

def draw_price_tag_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=2.8*SCALE):
    w, h = 26 * SCALE, 30 * SCALE
    x0, y0 = cx - w/2, cy - h/2
    cut = 9 * SCALE
    pts = [
        (x0 + cut, y0), (x0 + w, y0), (x0 + w, y0 + h),
        (x0, y0 + h), (x0, y0 + cut), (x0 + cut, y0)
    ]
    draw.line(pts, fill=color, width=int(stroke_w))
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
    zigzag = 4 * SCALE
    pts = [
        (x0, y0), (x0 + w, y0), (x0 + w, y0 + h),
        (x0 + w * 0.75, y0 + h - zigzag), (x0 + w * 0.5, y0 + h),
        (x0 + w * 0.25, y0 + h - zigzag), (x0, y0 + h), (x0, y0)
    ]
    draw.line(pts, fill=color, width=int(stroke_w))
    draw.line([(cx - 7*SCALE, cy - 7*SCALE), (cx + 7*SCALE, cy - 7*SCALE)], fill=color, width=int(stroke_w))
    draw.line([(cx - 7*SCALE, cy - 1*SCALE), (cx + 7*SCALE, cy - 1*SCALE)], fill=color, width=int(stroke_w))
    draw.line([(cx - 7*SCALE, cy + 5*SCALE), (cx + 3*SCALE, cy + 5*SCALE)], fill=color, width=int(stroke_w))

def draw_calendar_icon(draw, cx, cy, color=EMBER_DEEP, stroke_w=2.8*SCALE):
    w, h = 30 * SCALE, 28 * SCALE
    x0, y0 = cx - w/2, cy - h/2 + 2*SCALE
    draw.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius=3*SCALE, outline=color, width=int(stroke_w))
    draw.line([(x0 + 7*SCALE, y0 - 3*SCALE), (x0 + 7*SCALE, y0 + 2*SCALE)], fill=color, width=int(stroke_w))
    draw.line([(x0 + w - 7*SCALE, y0 - 3*SCALE), (x0 + w - 7*SCALE, y0 + 2*SCALE)], fill=color, width=int(stroke_w))
    draw.line([(x0, y0 + 8*SCALE), (x0 + w, y0 + 8*SCALE)], fill=color, width=int(stroke_w*0.9))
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
    draw.rounded_rectangle([x0 + 2*SCALE, y0 + lid_h, x0 + w - 2*SCALE, y0 + h], radius=2*SCALE, outline=color, width=int(stroke_w))
    draw.rounded_rectangle([x0, y0, x0 + w, y0 + lid_h], radius=2*SCALE, outline=color, width=int(stroke_w))
    draw.line([(cx, y0), (cx, y0 + h)], fill=color, width=int(stroke_w))
    bw, bh = 7 * SCALE, 5 * SCALE
    draw.arc([cx - bw, y0 - bh, cx, y0 + 2*SCALE], start=160, end=380, fill=color, width=int(stroke_w))
    draw.arc([cx, y0 - bh, cx + bw, y0 + 2*SCALE], start=160, end=380, fill=color, width=int(stroke_w))

def render_motif_overlay(motif_num, width=400, height=120):
    im = Image.new('RGBA', (width * SCALE, height * SCALE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    
    if motif_num == 1:
        # ID -> document with tick -> shield check
        cy = (height // 2) * SCALE
        cx1 = 50 * SCALE
        cx2 = 200 * SCALE
        cx3 = 350 * SCALE
        
        dm_line1_start = cx1 + NODE_R + 5*SCALE
        dm_line1_end = cx2 - NODE_R - 15*SCALE
        draw_dotted_line(draw, dm_line1_start, cy, dm_line1_end, cy)
        draw_arrow_head(draw, cx2 - NODE_R - 5*SCALE, cy, 0)
        
        dm_line2_start = cx2 + NODE_R + 5*SCALE
        dm_line2_end = cx3 - NODE_R - 15*SCALE
        draw_dotted_line(draw, dm_line2_start, cy, dm_line2_end, cy)
        draw_arrow_head(draw, cx3 - NODE_R - 5*SCALE, cy, 0)
        
        create_circle_node(draw, cx1, cy, NODE_R)
        draw_id_card_icon(draw, cx1, cy)
        create_circle_node(draw, cx2, cy, NODE_R)
        draw_document_tick_icon(draw, cx2, cy)
        create_circle_node(draw, cx3, cy, NODE_R)
        draw_shield_check_icon(draw, cx3, cy)
        
    elif motif_num == 2:
        # price-tag -> equals -> receipt
        cy = (height // 2) * SCALE
        cx1 = 50 * SCALE
        cx2 = 200 * SCALE
        cx3 = 350 * SCALE
        
        draw_dotted_line(draw, cx1 + NODE_R + 5*SCALE, cy, cx2 - NODE_R - 5*SCALE, cy)
        draw_dotted_line(draw, cx2 + NODE_R + 5*SCALE, cy, cx3 - NODE_R - 5*SCALE, cy)
        
        create_circle_node(draw, cx1, cy, NODE_R)
        draw_price_tag_icon(draw, cx1, cy)
        create_circle_node(draw, cx2, cy, NODE_R)
        draw_equals_icon(draw, cx2, cy)
        create_circle_node(draw, cx3, cy, NODE_R)
        draw_receipt_icon(draw, cx3, cy)
        
    elif motif_num == 3:
        # upward dotted arc with calendar and coin
        cx1 = 50 * SCALE
        cy1 = (height - 50) * SCALE
        cx2 = (width - 50) * SCALE
        cy2 = 50 * SCALE
        
        p0 = (cx1 + NODE_R + 5*SCALE, cy1)
        p2 = (cx2 - NODE_R * 0.7, cy2 + NODE_R * 0.7)
        p1 = (cx1 + (width - 150)*SCALE*0.4, cy1)
        
        steps = 40
        pts = []
        for i in range(steps + 1):
            t = i / steps
            bx = (1 - t)**2 * p0[0] + 2 * (1 - t) * t * p1[0] + t**2 * p2[0]
            by = (1 - t)**2 * p0[1] + 2 * (1 - t) * t * p1[1] + t**2 * p2[1]
            pts.append((bx, by))
        
        dash_len = 8 * SCALE
        gap_len = 8 * SCALE
        drawing = True
        curr_len = 0
        for i in range(len(pts) - 1):
            x_a, y_a = pts[i]
            x_b, y_b = pts[i+1]
            seg_len = math.hypot(x_b - x_a, y_b - y_a)
            if drawing:
                draw.line([(x_a, y_a), (x_b, y_b)], fill=EMBER_DEEP, width=int(3*SCALE))
            curr_len += seg_len
            if drawing and curr_len >= dash_len:
                drawing = False
                curr_len = 0
            elif not drawing and curr_len >= gap_len:
                drawing = True
                curr_len = 0
                
        tangent_angle = math.atan2(p2[1] - p1[1], p2[0] - p1[0])
        draw_arrow_head(draw, p2[0] - 2*SCALE, p2[1] + 2*SCALE, tangent_angle)
        
        create_circle_node(draw, cx1, cy1, NODE_R)
        draw_calendar_icon(draw, cx1, cy1)
        create_circle_node(draw, cx2, cy2, NODE_R)
        draw_coin_icon(draw, cx2, cy2)
        
    elif motif_num == 4:
        # Gift with two-way dotted arrows
        cx = (width // 2) * SCALE
        cy = (height // 2) * SCALE
        
        left_tip = 20 * SCALE
        draw_dotted_line(draw, left_tip + 10*SCALE, cy, cx - NODE_R - 5*SCALE, cy)
        draw_arrow_head(draw, left_tip, cy, math.pi)
        
        right_tip = (width - 20) * SCALE
        draw_dotted_line(draw, cx + NODE_R + 5*SCALE, cy, right_tip - 10*SCALE, cy)
        draw_arrow_head(draw, right_tip, cy, 0)
        
        create_circle_node(draw, cx, cy, NODE_R)
        draw_gift_icon(draw, cx, cy)
        
    return im.resize((width, height), Image.Resampling.LANCZOS)

# Helper function to crop 16:9 to 21:9 (1680x720)
def crop_to_21_9(im, target_w=1680, target_h=720, y_offset_ratio=0.5):
    # im is 1376x768
    w, h = im.size
    target_aspect = target_w / target_h  # 2.3333
    crop_h = int(w / target_aspect)
    max_y = h - crop_h
    y0 = int(max_y * y_offset_ratio)
    im_cropped = im.crop((0, y0, w, y0 + crop_h))
    return im_cropped.resize((target_w, target_h), Image.Resampling.LANCZOS)

def save_webp_under_budget(im_rgb, target_path, max_kb=120):
    quality = 82
    while quality >= 30:
        im_rgb.save(target_path, 'WEBP', quality=quality, method=6)
        size_kb = os.path.getsize(target_path) / 1024.0
        if size_kb <= max_kb:
            print(f'Saved {target_path} at quality {quality}: {size_kb:.1f} KB')
            return
        quality -= 4
    print(f'Warning: {target_path} reached {size_kb:.1f} KB at quality {quality}')
