import os
from PIL import Image, ImageDraw

def check_compositions():
    base_imgs = {
        'vetting-journey': ('scratch/test_v1_shifted.png', 'scratch/motif_1.png', 1215, 300),
        'fixed-price': ('scratch/test_fixed_base_1680.png', 'scratch/motif_2.png', 1215, 300),
        'become-provider': ('scratch/test_provider_base_1680.png', 'scratch/motif_3.png', 1230, 220),
        'referral-reward': ('scratch/test_referral_base_1680.png', 'scratch/motif_4.png', 1230, 300),
    }
    
    os.makedirs('scratch/verify', exist_ok=True)
    
    for name, (base_path, motif_path, px, py) in base_imgs.items():
        base = Image.open(base_path).convert('RGBA')
        motif = Image.open(motif_path).convert('RGBA')
        
        # Composite
        composed = base.copy()
        composed.alpha_composite(motif, (px, py))
        composed_rgb = composed.convert('RGB')
        composed_rgb.save(f'scratch/verify/{name}_composed.png')
        
        # Bounding box of motif on final canvas
        motif_bbox = motif.getbbox()
        abs_bbox = (px + motif_bbox[0], py + motif_bbox[1], px + motif_bbox[2], py + motif_bbox[3])
        print(f'{name}: absolute motif bounds in frame = {abs_bbox}')
        print(f'  Zone C required: x in [1210, 1613]')
        assert abs_bbox[0] >= 1210, f'{name} motif left edge {abs_bbox[0]} < 1210!'
        assert abs_bbox[2] <= 1613, f'{name} motif right edge {abs_bbox[2]} > 1613!'
        
        # Test app headline wash coverage check:
        # Cover left 45% (0 to 756) with solid white
        white_test = composed_rgb.copy()
        draw_w = ImageDraw.Draw(white_test)
        draw_w.rectangle([0, 0, 756, 720], fill=(255, 255, 255))
        white_test.save(f'scratch/verify/{name}_white_wash.png')
        
        # Cover left 45% (0 to 756) with solid dark
        dark_test = composed_rgb.copy()
        draw_d = ImageDraw.Draw(dark_test)
        draw_d.rectangle([0, 0, 756, 720], fill=(19, 32, 44))
        dark_test.save(f'scratch/verify/{name}_dark_wash.png')

if __name__ == '__main__':
    check_compositions()
