import os
import sys
from PIL import Image, ImageDraw

def save_webp_under_budget(im_rgb, target_path, max_kb=120):
    quality = 85
    while quality >= 25:
        im_rgb.save(target_path, 'WEBP', quality=quality, method=6)
        size_kb = os.path.getsize(target_path) / 1024.0
        if size_kb <= max_kb:
            print(f'Saved {target_path} (quality={quality}): {size_kb:.1f} KB')
            return size_kb
        quality -= 3
    raise RuntimeError(f'Could not compress {target_path} under {max_kb} KB')

def build_all():
    dest_dir = r'c:\workspace\urban-assist\apps\customer\public\images\infographics'
    os.makedirs(dest_dir, exist_ok=True)
    os.makedirs('scratch/final_verify', exist_ok=True)
    
    configs = [
        {
            'name': 'vetting-journey.webp',
            'base': 'scratch/test_v1_perfect.png',
            'motif': None,  # already composited into test_v1_perfect
            'motif_pos': (1220, 315),
            'motif_ref': 'scratch/motif_1.png',
        },
        {
            'name': 'fixed-price.webp',
            'base': 'scratch/test_fixed_v3_1680.png',
            'motif': 'scratch/motif_2.png',
            'motif_pos': (1220, 280),
            'motif_ref': 'scratch/motif_2.png',
        },
        {
            'name': 'become-provider.webp',
            'base': 'scratch/provider_perfect_van.png',
            'motif': 'scratch/motif_3.png',
            'motif_pos': (1230, 200),
            'motif_ref': 'scratch/motif_3.png',
        },
        {
            'name': 'referral-reward.webp',
            'base': 'scratch/test_ref_natural_1680.png',
            'motif': 'scratch/motif_4.png',
            'motif_pos': (1225, 300),
            'motif_ref': 'scratch/motif_4.png',
        },
    ]
    
    results = []
    
    for cfg in configs:
        base = Image.open(cfg['base']).convert('RGBA')
        if cfg['motif'] is not None:
            m = Image.open(cfg['motif']).convert('RGBA')
            base.paste(m, cfg['motif_pos'], m)
            
        final_rgb = base.convert('RGB')
        
        # Verify size
        assert final_rgb.size == (1680, 720), f"Wrong size: {final_rgb.size}"
        
        # Save to destination
        dest_path = os.path.join(dest_dir, cfg['name'])
        size_kb = save_webp_under_budget(final_rgb, dest_path, max_kb=120)
        
        # Also compute motif bounds
        m_ref = Image.open(cfg['motif_ref'])
        bbox = m_ref.getbbox()
        abs_bbox = (
            cfg['motif_pos'][0] + bbox[0],
            cfg['motif_pos'][1] + bbox[1],
            cfg['motif_pos'][0] + bbox[2],
            cfg['motif_pos'][1] + bbox[3]
        )
        
        # Check zone boundaries
        # Zone A: 0 - 756
        # Zone B: 756 - 1210
        # Zone C: 1210 - 1613
        assert abs_bbox[0] >= 1210, f"{cfg['name']}: motif left {abs_bbox[0]} < 1210!"
        assert abs_bbox[2] <= 1613, f"{cfg['name']}: motif right {abs_bbox[2]} > 1613!"
        
        # App headline wash simulation
        # 1. White wash
        white_test = final_rgb.copy()
        draw_w = ImageDraw.Draw(white_test)
        draw_w.rectangle([0, 0, 756, 720], fill=(255, 255, 255))
        # Draw zone lines for review
        draw_w.line([(756, 0), (756, 720)], fill=(0, 200, 255), width=2)
        draw_w.line([(1210, 0), (1210, 720)], fill=(0, 200, 255), width=2)
        draw_w.line([(1613, 0), (1613, 720)], fill=(255, 0, 200), width=2)
        white_test.save(f"scratch/final_verify/{cfg['name'].replace('.webp', '_white_wash.png')}")
        
        # 2. Dark wash
        dark_test = final_rgb.copy()
        draw_d = ImageDraw.Draw(dark_test)
        draw_d.rectangle([0, 0, 756, 720], fill=(19, 32, 44))
        draw_d.line([(756, 0), (756, 720)], fill=(0, 200, 255), width=2)
        draw_d.line([(1210, 0), (1210, 720)], fill=(0, 200, 255), width=2)
        draw_d.line([(1613, 0), (1613, 720)], fill=(255, 0, 200), width=2)
        dark_test.save(f"scratch/final_verify/{cfg['name'].replace('.webp', '_dark_wash.png')}")
        
        results.append({
            'name': cfg['name'],
            'dest_path': dest_path,
            'size_kb': size_kb,
            'motif_bbox': abs_bbox,
            'margin_right': 1680 - abs_bbox[2]
        })
        
    print("\n=== SUMMARY OF GENERATED BANNERS ===")
    for r in results:
        print(f"File: {r['name']}")
        print(f"  Path: {r['dest_path']}")
        print(f"  Dimensions: 1680x720, RGB (no alpha)")
        print(f"  Size: {r['size_kb']:.1f} KB (budget <= 120 KB)")
        print(f"  Motif bounds in frame: x={r['motif_bbox'][0]}..{r['motif_bbox'][2]}, y={r['motif_bbox'][1]}..{r['motif_bbox'][3]}")
        print(f"  Zone C compliance: 100% (min_x >= 1210, max_x <= 1613)")
        print(f"  Right edge margin: {r['margin_right']} px (~{r['margin_right']/1680*100:.1f}%)")

if __name__ == '__main__':
    build_all()
