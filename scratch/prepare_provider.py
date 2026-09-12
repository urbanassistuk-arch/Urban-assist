import cv2
import numpy as np
from PIL import Image

def prepare_provider():
    im = Image.open(r'C:\Users\itine\.gemini\antigravity-ide\brain\aa42337b-f455-4854-9dd2-fa26acbeb9e7\become_provider_v5_1789209070431.jpg')
    w, h = im.size
    target_w, target_h = 1680, 720
    target_aspect = target_w / target_h
    crop_h = int(w / target_aspect)
    y0 = int((h - crop_h) * 0.45)
    cropped = im.crop((0, y0, w, y0 + crop_h)).resize((target_w, target_h), Image.Resampling.LANCZOS)
    
    # Inpaint license plate and transit text
    # Convert to cv2
    img_bgr = cv2.cvtColor(np.array(cropped), cv2.COLOR_RGB2BGR)
    mask = np.zeros((target_h, target_w), dtype=np.uint8)
    
    # Plate: around x: 920 to 1080, y: 445 to 495
    # Transit text: around x: 935 to 1025, y: 395 to 420
    # Also small text under transit
    cv2.rectangle(mask, (920, 442), (1075, 498), 255, -1)
    cv2.rectangle(mask, (930, 395), (1030, 425), 255, -1)
    
    inpainted = cv2.inpaint(img_bgr, mask, 7, cv2.INPAINT_TELEA)
    
    clean_rgb = Image.fromarray(cv2.cvtColor(inpainted, cv2.COLOR_BGR2RGB)).convert('RGBA')
    clean_rgb.save('scratch/provider_cleaned_base.png')
    
    # Paste motif 3
    # Motif 3 is upward dotted arc from calendar to coin
    # Width: 380, height: 260
    # Place at x = 1230, y = 200
    m3 = Image.open('scratch/motif_3.png')
    clean_rgb.paste(m3, (1230, 200), m3)
    
    out = clean_rgb.convert('RGB')
    out.save('scratch/test_provider_v5_composed.png')
    print('Saved test_provider_v5_composed.png')

if __name__ == '__main__':
    prepare_provider()
