"""Visually transcribed text embedded in the N4-01 reference illustration (PDF page 16).

The source bitmap combines troubleshooting instructions and a keyboard drawing. Keep only
the actual drawing as an image. Readings and arrows below were checked against that bitmap.
"""
def paragraph(*parts):
    return {'kind':'paragraph','runs':[{'text':p} if isinstance(p,str) else p for p in parts]}

def ruby(text,reading):return {'text':text,'ruby':reading}

def native_reference(exam_id, blocks, render_images):
    if exam_id!='n4-paper-ld-01':return blocks
    output=[]
    for block in blocks:
        if block['kind']!='image' or block['image']['page']!=16 or block['image']['height']<block['image']['width']*.8:
            output.append(block);continue
        output.extend([
            paragraph('A'),
            paragraph(ruby('故障','こしょう'),'かな？……と',ruby('思','おも'),'ったら'),
            paragraph('スクリーンが、くらすぎる……「ア」の「＋」のほうをおす'),
            paragraph('明るすぎる……「ア」の「−」のほうをおす'),
            paragraph('上と下がはんたい……「ア」の「＋」と「−」をいっしょにおす'),
            paragraph(ruby('字','じ'),'が、小さすぎる……「イ」の「＋」のほうをおす'),
            paragraph('大きすぎる……「イ」の「−」のほうをおす'),
            paragraph(ruby('音','おと'),'が、聞こえない……「ウ」の「＋」と「−」をいっしょにおす'),
            paragraph('小さすぎる……「ウ」の「＋」のほうをおす'),
            paragraph('大きすぎる……「ウ」の「−」のほうをおす'),
            paragraph('へんな音になる……「ウ」のまん中をおすとスクリーンに',ruby('説明','せつめい'),'が出る'),
            paragraph('Eメールが、',ruby('送','おく'),'れない……「エ」の「→」をおすとスクリーンに',ruby('説明','せつめい'),'が出る'),
            paragraph('うけとれない……「エ」の「←」をおすとスクリーンに',ruby('説明','せつめい'),'が出る'),
            paragraph('へんな字になる……「エ」のまん中をおすとスクリーンに',ruby('説明','せつめい'),'が出る'),
        ])
        for image in render_images([[16,190,390,445,505]]):output.append({'kind':'image','image':image})
    return output
