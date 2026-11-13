import struct
import zipfile
import sys
import xml.etree.ElementTree as ET

CHUNK_XML = 0x0003
CHUNK_STRING_POOL = 0x0001
CHUNK_RES_MAP = 0x0180
CHUNK_START_NAMESPACE = 0x0100
CHUNK_END_NAMESPACE = 0x0101
CHUNK_START_TAG = 0x0102
CHUNK_END_TAG = 0x0103
CHUNK_TEXT = 0x0104

TYPE_NULL = 0
TYPE_REFERENCE = 1
TYPE_ATTRIBUTE = 2
TYPE_STRING = 3
TYPE_FLOAT = 4
TYPE_DIMENSION = 5
TYPE_FRACTION = 6
TYPE_INT_DEC = 16
TYPE_INT_HEX = 17
TYPE_INT_BOOLEAN = 18

class AXMLParser:
    def __init__(self, data):
        self.data = data
        self.cursor = 0
        self.strings = []

    def parse_string_pool(self, offset):
        magic, header_size, chunk_size, string_count, style_count, flags, strings_start, styles_start = struct.unpack_from('<HHIIIIII', self.data, offset)
        is_utf8 = bool(flags & (1 << 8))
        string_offsets = struct.unpack_from(f'<{string_count}I', self.data, offset + 28)
        
        strings = []
        strings_base = offset + strings_start
        for s_off in string_offsets:
            p = strings_base + s_off
            if is_utf8:
                # UTF-8: 1 or 2 bytes char count, 1 or 2 bytes byte length
                char_len = self.data[p]
                p += 1
                if char_len & 0x80:
                    char_len = ((char_len & 0x7F) << 8) | self.data[p]
                    p += 1
                byte_len = self.data[p]
                p += 1
                if byte_len & 0x80:
                    byte_len = ((byte_len & 0x7F) << 8) | self.data[p]
                    p += 1
                val = self.data[p:p+byte_len].decode('utf-8', errors='replace')
                strings.append(val)
            else:
                # UTF-16
                char_len = struct.unpack_from('<H', self.data, p)[0]
                p += 2
                if char_len & 0x8000:
                    char_len = ((char_len & 0x7FFF) << 16) | struct.unpack_from('<H', self.data, p)[0]
                    p += 2
                byte_len = char_len * 2
                val = self.data[p:p+byte_len].decode('utf-16le', errors='replace')
                strings.append(val)
        return strings, offset + chunk_size

    def parse(self):
        magic, header_size, chunk_size = struct.unpack_from('<HHI', self.data, 0)
        offset = 8
        elements = []
        stack = []
        root = None

        while offset < len(self.data):
            chunk_type, chunk_header_size, chunk_size = struct.unpack_from('<HHI', self.data, offset)
            if chunk_type == CHUNK_STRING_POOL:
                self.strings, next_offset = self.parse_string_pool(offset)
                offset = next_offset
            elif chunk_type == CHUNK_RES_MAP:
                offset += chunk_size
            elif chunk_type == CHUNK_START_NAMESPACE:
                offset += chunk_size
            elif chunk_type == CHUNK_END_NAMESPACE:
                offset += chunk_size
            elif chunk_type == CHUNK_START_TAG:
                line_no, comment, ns, name_idx, attr_start, attr_size, attr_count, id_idx, class_idx, style_idx = struct.unpack_from('<IIIIHHHHHH', self.data, offset + 8)
                tag_name = self.strings[name_idx] if name_idx < len(self.strings) else f"tag_{name_idx}"
                elem = ET.Element(tag_name)
                
                # Parse attributes
                attr_offset = offset + 16 + attr_start
                for _ in range(attr_count):
                    a_ns, a_name_idx, a_val_idx, a_size, a_res0, a_type, a_data = struct.unpack_from('<IIIHBBI', self.data, attr_offset)
                    a_name = self.strings[a_name_idx] if a_name_idx < len(self.strings) else f"attr_{a_name_idx}"
                    # sanitize attribute name for XML ElementTree
                    a_name = a_name.replace(':', '_').replace(' ', '_')
                    
                    if a_val_idx != 0xFFFFFFFF and a_val_idx < len(self.strings):
                        a_val = self.strings[a_val_idx]
                    elif a_type == TYPE_STRING:
                        a_val = self.strings[a_data] if a_data < len(self.strings) else str(a_data)
                    elif a_type == TYPE_INT_BOOLEAN:
                        a_val = "true" if a_data != 0 else "false"
                    elif a_type in (TYPE_INT_DEC, TYPE_REFERENCE):
                        a_val = str(a_data)
                    elif a_type == TYPE_INT_HEX:
                        a_val = hex(a_data)
                    else:
                        a_val = str(a_data)
                    
                    elem.set(a_name, a_val)
                    attr_offset += 20
                
                if stack:
                    stack[-1].append(elem)
                else:
                    root = elem
                stack.append(elem)
                offset += chunk_size
            elif chunk_type == CHUNK_END_TAG:
                if stack:
                    stack.pop()
                offset += chunk_size
            elif chunk_type == CHUNK_TEXT:
                offset += chunk_size
            else:
                offset += chunk_size
        return root

if __name__ == "__main__":
    apk_path = r"c:\workspace\urban-assist\Urban-Company-apk-for-reverse engineering\base.apk"
    with zipfile.ZipFile(apk_path, 'r') as z:
        manifest_data = z.read("AndroidManifest.xml")
    parser = AXMLParser(manifest_data)
    root = parser.parse()
    if root is not None:
        xml_str = ET.tostring(root, encoding='utf-8').decode('utf-8')
        print(f"Successfully decoded AndroidManifest.xml: {len(xml_str):,} chars")
        with open(r"c:\workspace\urban-assist\.agents\teamwork\explorer_survey_1\decompiled_manifest.xml", "w", encoding="utf-8") as f:
            f.write(xml_str)
        print("Written to decompiled_manifest.xml")
    else:
        print("Failed to decode root element")
