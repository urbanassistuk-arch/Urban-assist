from PIL import Image, ImageDraw
import sys
import os
import math

sys.path.append(r'c:\workspace\urban-assist\scratch')
import draw_motifs as dm

SCALE = 4
NODE_R = 36 * SCALE  # 72px diameter

def render_motif_1():
    # 3 nodes: ID card -> document with tick -> shield with checkmark
    # Width ~400px, height ~120px
    w_out, h_out = 400, 120
    im = Image.new('RGBA', (w_out * SCALE, h_out * SCALE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    
    cy = (h_out // 2) * SCALE
    cx1 = 50 * SCALE
    cx2 = 200 * SCALE
    cx3 = 350 * SCALE
    
    # Dotted lines with arrow
    # Line 1: from cx1 + NODE_R to cx2 - NODE_R
    dm.draw_dotted_line(draw, cx1 + NODE_R + 5*SCALE, cy, cx2 - NODE_R - 15*SCALE, cy)
    dm.draw_arrow_head(draw, cx2 - NODE_R - 5*SCALE, cy, 0)
    
    # Line 2: from cx2 + NODE_R to cx3 - NODE_R
    dm.draw_dotted_line(draw, cx2 + NODE_R + 5*SCALE, cy, cx3 - NODE_R - 15*SCALE, cy)
    dm.draw_arrow_head(draw, cx3 - NODE_R - 5*SCALE, cy, 0)
    
    # Draw nodes
    dm.create_circle_node(draw, cx1, cy, NODE_R)
    dm.draw_id_card_icon(draw, cx1, cy)
    
    dm.create_circle_node(draw, cx2, cy, NODE_R)
    dm.draw_document_tick_icon(draw, cx2, cy)
    
    dm.create_circle_node(draw, cx3, cy, NODE_R)
    dm.draw_shield_check_icon(draw, cx3, cy)
    
    out = im.resize((w_out, h_out), Image.Resampling.LANCZOS)
    out.save(r'c:\workspace\urban-assist\scratch\motif_1.png')
    print('Motif 1 rendered')

def render_motif_2():
    # price-tag -> equals sign -> receipt
    w_out, h_out = 400, 120
    im = Image.new('RGBA', (w_out * SCALE, h_out * SCALE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    
    cy = (h_out // 2) * SCALE
    cx1 = 50 * SCALE
    cx2 = 200 * SCALE
    cx3 = 350 * SCALE
    
    dm.draw_dotted_line(draw, cx1 + NODE_R + 5*SCALE, cy, cx2 - NODE_R - 5*SCALE, cy)
    dm.draw_dotted_line(draw, cx2 + NODE_R + 5*SCALE, cy, cx3 - NODE_R - 5*SCALE, cy)
    
    dm.create_circle_node(draw, cx1, cy, NODE_R)
    dm.draw_price_tag_icon(draw, cx1, cy)
    
    dm.create_circle_node(draw, cx2, cy, NODE_R)
    dm.draw_equals_icon(draw, cx2, cy)
    
    dm.create_circle_node(draw, cx3, cy, NODE_R)
    dm.draw_receipt_icon(draw, cx3, cy)
    
    out = im.resize((w_out, h_out), Image.Resampling.LANCZOS)
    out.save(r'c:\workspace\urban-assist\scratch\motif_2.png')
    print('Motif 2 rendered')

def render_motif_3():
    # A gentle upward dotted arc with a calendar node and a coin node on it
    w_out, h_out = 380, 260
    im = Image.new('RGBA', (w_out * SCALE, h_out * SCALE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    
    # Calendar at lower left, coin at upper right
    cx1 = 50 * SCALE
    cy1 = 200 * SCALE
    
    cx2 = 320 * SCALE
    cy2 = 60 * SCALE
    
    # Gentle upward arc: quadratic bezier or arc from (cx1, cy1) to (cx2, cy2)
    # Control point: (cx1 + 140*SCALE, cy1 - 20*SCALE)
    p0 = (cx1 + NODE_R + 5*SCALE, cy1)
    p2 = (cx2 - NODE_R * 0.7, cy2 + NODE_R * 0.7)
    p1 = (cx1 + 130*SCALE, cy1)
    
    # Draw dotted bezier
    steps = 40
    pts = []
    for i in range(steps + 1):
        t = i / steps
        bx = (1 - t)**2 * p0[0] + 2 * (1 - t) * t * p1[0] + t**2 * p2[0]
        by = (1 - t)**2 * p0[1] + 2 * (1 - t) * t * p1[1] + t**2 * p2[1]
        pts.append((bx, by))
    
    # Draw dashed line along curve
    dash_len = 8 * SCALE
    gap_len = 8 * SCALE
    drawing = True
    curr_len = 0
    for i in range(len(pts) - 1):
        x_a, y_a = pts[i]
        x_b, y_b = pts[i+1]
        seg_len = math.hypot(x_b - x_a, y_b - y_a)
        if drawing:
            draw.line([(x_a, y_a), (x_b, y_b)], fill=dm.EMBER_DEEP, width=int(3*SCALE))
        curr_len += seg_len
        if drawing and curr_len >= dash_len:
            drawing = False
            curr_len = 0
        elif not drawing and curr_len >= gap_len:
            drawing = True
            curr_len = 0
            
    # Arrowhead at end of arc pointing towards node 2
    # Tangent at t=1: derivative is 2(p2 - p1)
    tangent_angle = math.atan2(p2[1] - p1[1], p2[0] - p1[0])
    dm.draw_arrow_head(draw, p2[0] - 2*SCALE, p2[1] + 2*SCALE, tangent_angle)
    
    # Draw nodes
    dm.create_circle_node(draw, cx1, cy1, NODE_R)
    dm.draw_calendar_icon(draw, cx1, cy1)
    
    dm.create_circle_node(draw, cx2, cy2, NODE_R)
    dm.draw_coin_icon(draw, cx2, cy2)
    
    out = im.resize((w_out, h_out), Image.Resampling.LANCZOS)
    out.save(r'c:\workspace\urban-assist\scratch\motif_3.png')
    print('Motif 3 rendered')

def render_motif_4():
    # A gift icon with two-way dotted arrows running out to each side
    w_out, h_out = 380, 120
    im = Image.new('RGBA', (w_out * SCALE, h_out * SCALE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    
    cx = (w_out // 2) * SCALE
    cy = (h_out // 2) * SCALE
    
    # Left dotted arrow: from cx - NODE_R - 5*SCALE to left margin (e.g. 20*SCALE)
    left_tip = 20 * SCALE
    dm.draw_dotted_line(draw, left_tip + 10*SCALE, cy, cx - NODE_R - 5*SCALE, cy)
    dm.draw_arrow_head(draw, left_tip, cy, math.pi)  # pointing left
    
    # Right dotted arrow: from cx + NODE_R + 5*SCALE to right margin
    right_tip = (w_out - 20) * SCALE
    dm.draw_dotted_line(draw, cx + NODE_R + 5*SCALE, cy, right_tip - 10*SCALE, cy)
    dm.draw_arrow_head(draw, right_tip, cy, 0)  # pointing right
    
    # Center node: Gift
    dm.create_circle_node(draw, cx, cy, NODE_R)
    dm.draw_gift_icon(draw, cx, cy)
    
    out = im.resize((w_out, h_out), Image.Resampling.LANCZOS)
    out.save(r'c:\workspace\urban-assist\scratch\motif_4.png')
    print('Motif 4 rendered')

if __name__ == '__main__':
    render_motif_1()
    render_motif_2()
    render_motif_3()
    render_motif_4()
