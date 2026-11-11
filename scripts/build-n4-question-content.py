"""Extract question-local source regions and selectable choices; never rewrite a source PDF."""
import json, re, sys, unicodedata, hashlib
from pathlib import Path
import pymupdf as fitz
from PIL import Image, ImageChops
from n4_rich_text import RichSource, plain_text, image_list
from n4_source_overrides import native_reference

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / '.n4-question-work'
WORK.mkdir(exist_ok=True)
catalog = json.loads((ROOT / 'src/data/n4PaperExams.json').read_text(encoding='utf8'))
norm = lambda s: unicodedata.normalize('NFKC', s)

def page_lines(page):
    result = []
    for b in page.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            spans = [s for s in l['spans'] if s['text'].strip()]
            if not spans: continue
            result.append({'text': ''.join(s['text'] for s in spans).strip(), 'bbox': list(l['bbox']), 'size': max(s['size'] for s in spans), 'spans': spans})
    return sorted(result, key=lambda l: (round(l['bbox'][1] / 3), l['bbox'][0]))

def analyze(exam):
    doc = fitz.open(ROOT / ('public'+exam['pdfUrl']))
    pages = [page_lines(p) for p in doc]
    result = {}
    for section in exam['sections']:
        start = section['firstPage']-1
        stop = next((s['firstPage']-1 for s in exam['sections'] if s['firstPage'] > section['firstPage']), len(doc))
        # Reading and grammar are consecutive, with the reading header on its own source page.
        found = []
        for pn in range(start, stop):
            for line in pages[pn]:
                t, b = line['text'], line['bbox']
                if b[1] < 45 or b[1] > doc[pn].rect.height-55 or b[0] > 110: continue
                m = re.match(r'^(\d+)\s*(?:番|ばん)', norm(t)) if section['id']=='choukai' else re.match(r'^([0-9]+)(?:\s|$)', t)
                if m:
                    found.append({'number':int(m[1]), 'page':pn+1, 'y':round(b[1],2), 'x':round(b[0],2), 'text':t[:100]})
        result[section['id']] = {'expected': [q['number'] for q in section['questions']], 'found': found}
    return result

def extract(exam):
    doc = fitz.open(ROOT / ('public'+exam['pdfUrl']))
    pages = [page_lines(p) for p in doc]
    analysis = analyze(exam)
    out = {}
    anchors = []
    for section in exam['sections']:
        candidates = analysis[section['id']]['found']
        cursor = 0
        for q in section['questions']:
            if section['id']=='choukai' and q['mondai']==4:
                out[q['id']] = {'question':'Nghe câu nói và chọn câu đáp lại phù hợp.', 'options':['Lựa chọn 1 trong bài nghe','Lựa chọn 2 trong bài nghe','Lựa chọn 3 trong bài nghe'], 'regions':[]}
                continue
            index = next((i for i in range(cursor,len(candidates)) if candidates[i]['number']==q['number']),None)
            assert index is not None,(exam['id'],q)
            a = candidates[index]; cursor=index+1
            anchors.append({**a,'q':q,'section':section['id']})
    # Sections have distinct printed number series, so keep catalogue order.
    headings = []
    for pn, ls in enumerate(pages):
        merged=[]
        for l in ls:
            if l['size']<8.5:continue
            if merged and abs(merged[-1]['y']-l['bbox'][1])<5:
                merged[-1]['text']+=' '+l['text']
            else:merged.append({'y':l['bbox'][1],'text':l['text']})
        for l in merged:
            if re.match(r'^(?:[問間]題|もんだい)\s*[0-9０-９]',l['text']):
                headings.append((pn+1,l['y']))
    def regions_between(start,end):
        result=[]
        for pn in range(start[0],end[0]+1):
            top=start[1] if pn==start[0] else 48
            bottom=end[1] if pn==end[0] else doc[pn-1].rect.height-57
            if bottom>top+3:result.append([pn,35,round(top,2),round(doc[pn-1].rect.width-40,2),round(bottom,2)])
        return result
    issues=[]
    for ai,a in enumerate(anchors):
        q=a['q']; start=(a['page'],max(48,a['y']-9))
        nexta=anchors[ai+1] if ai+1<len(anchors) else None
        end=(nexta['page'],nexta['y']-10) if nexta else (len(doc),doc[-1].rect.height-57)
        between=[h for h in headings if h> (a['page'],a['y']+3) and h<end]
        if between:end=(between[0][0],between[0][1]-10)
        regions=regions_between(start,end)
        # Get characters in visual reading order, removing tiny ruby annotations.
        lines=[]
        for pn,x0,y0,x1,y1 in regions:
            for b in doc[pn-1].get_text('rawdict')['blocks']:
                for l in b.get('lines',[]):
                    chars=[c for s in l['spans'] if s['size']>=9.5 for c in s['chars'] if c['bbox'][1]>=y0 and c['bbox'][1]<y1 and c['bbox'][0]>=x0 and c['bbox'][0]<x1]
                    if chars:lines.append({'page':pn,'y':min(c['bbox'][1] for c in chars),'chars':chars})
        # Merge separate PDF text runs that share a baseline before finding option markers.
        rows=[]
        for line in sorted(lines,key=lambda l:(l['page'],l['y'])):
            if rows and rows[-1]['page']==line['page'] and abs(rows[-1]['y']-line['y'])<6:
                rows[-1]['chars']+=line['chars']
            else:rows.append(line)
        markers=[]
        for row in rows:
            row['chars'].sort(key=lambda c:c['bbox'][0])
            row['text']=''.join(c['c'] for c in row['chars'])
            for m in re.finditer(r'[１-４]|(?<![0-9])[1-4](?=[\s．.])',row['text']):
                c=row['chars'][m.start()]
                if m.start()>0:
                    previous=row['chars'][m.start()-1]
                    if not previous['c'].isspace() and c['bbox'][0]-previous['bbox'][2]<5:continue
                # Never treat the printed question number itself as an option.
                if row['page']==a['page'] and abs(c['bbox'][1]-a['y'])<4 and c['bbox'][0]<a['x']+30:continue
                markers.append({'n':int(norm(m[0])),'full':m[0] in '１２３４','separated':bool(re.match(r'[\s．.]',row['text'][m.end():m.end()+1])),'page':row['page'],'y':c['bbox'][1],'x':c['bbox'][0],'row':row,'index':m.start()})
        selected=[]; cursor=0
        for n in range(1,q['optionCount']+1):
            if n==1:
                cloze=a['section']=='bunpou' and q['mondai']==3
                idx=next((i for i in range(cursor,len(markers)) if markers[i]['n']==n and markers[i]['separated'] and markers[i]['x']<120 and (cloze or (markers[i]['page'],markers[i]['y'])>(a['page'],a['y']+12))),None)
            else:
                idx=next((i for i in range(cursor,len(markers)) if markers[i]['n']==n and markers[i]['full']),None)
            if idx is None:idx=next((i for i in range(cursor,len(markers)) if markers[i]['n']==n),None)
            if idx is None:break
            selected.append(markers[idx]);cursor=idx+1
        # Listening picture questions often have no selectable words in the paper.
        if a['section']=='choukai' and (q['mondai']>=3 or len(selected)!=q['optionCount']):
            text=f'Nghe và trả lời câu {q["number"]} · Mondai {q["mondai"]}.'
            out[q['id']]={'question':text,'options':[f'Lựa chọn {n}' for n in range(1,q['optionCount']+1)],'regions':regions,'anchor':[a['page'],a['y']]}
            continue
        if len(selected)!=q['optionCount'] and exam['id']=='n4-paper-ld-01' and a['section']=='dokkai' and q['number']==29:
            out[q['id']]={'question':'あしたとあさっては、どんな天気ですか。','options':['Hình 1','Hình 2','Hình 3','Hình 4'],'regions':regions,'visualChoices':True,'anchor':[a['page'],a['y']],'end':[regions[-1][0],regions[-1][4]]}
            continue
        if len(selected)!=q['optionCount']:
            issues.append({'id':q['id'],'markers':[(m['n'],m['page'],round(m['y'],1)) for m in markers],'text':[r['text'] for r in rows]})
            continue
        first=selected[0]
        prompt_end=(first['page'],first['y']-8)
        # Cloze questions print the question number and option 1 on the same row.
        cloze=a['section']=='bunpou' and q['mondai']==3
        prompt=regions_between(start,prompt_end) if not cloze else []
        opts=[]
        option_regions=[]
        option_end=[]
        for i,m in enumerate(selected):
            peers=[s for s in selected if s['page']==m['page'] and abs(s['y']-m['y'])<7 and s['x']>m['x']+5]
            right=min(s['x'] for s in peers)-5 if peers else doc[m['page']-1].rect.width-40
            below=[s for s in selected if (s['page'],s['y'])>(m['page'],m['y']+7)]
            bottom=min((s['page'],s['y']-8) for s in below) if below else end
            chosen=[]
            own_ends=[]
            last_y=m['y']
            for row in rows:
                if (row['page'],row['y'])<(m['page'],m['y']-6) or (row['page'],row['y'])>=bottom:continue
                if row['page']!=m['page'] or row['y']-last_y>27:break
                cs=[c for c in row['chars'] if m['x']-2<=c['bbox'][0]<right]
                text=''.join(c['c'] for c in cs).strip()
                if re.match(r'^(?:[（(][0-9０-９]+[）)]|問題|もんだい)',text):break
                if text:
                    chosen.append(text)
                    option_end.append((row['page'],max(c['bbox'][3] for c in cs)+6))
                    own_ends.append((row['page'],max(c['bbox'][3] for c in cs)+4))
                    last_y=row['y']
            label=' '.join(chosen)
            label=re.sub(r'^[１-４1-4][\s．.]*','',label).strip()
            opts.append(label)
            last=own_ends[-1] if own_ends else (m['page'],m['y']+14)
            option_regions.append([[m['page'],m['x']-2,m['y']-9,right,last[1]]])
        text=' '.join(r['text'] for r in rows if (r['page'],r['y'])<prompt_end)
        text=re.sub(r'^\d+\s*','',text).strip()
        if a['section']=='choukai':
            text=f'Nghe và trả lời câu {q["number"]} · Mondai {q["mondai"]}.'
            has_picture=any(fitz.Rect(im['bbox']).intersects(fitz.Rect(x0,y0,x1,y1)) for pn,x0,y0,x1,y1 in regions for im in doc[pn-1].get_image_info())
            has_picture=has_picture or any(not o for o in opts)
            prompt=regions if has_picture else []
            if has_picture:
                opts=[f'Lựa chọn {n}' for n in range(1,q['optionCount']+1)]
                option_regions=[]
        out[q['id']]={'question':text or f'Chọn từ phù hợp cho chỗ trống ({q["number"]}).','options':opts,'regions':prompt,'optionRegions':option_regions,'anchor':[a['page'],a['y']],'end':list(max(option_end)) if option_end else list(end)}
    return out,issues

def publish_content():
    draft=json.loads((WORK/'n4-question-content-draft.json').read_text(encoding='utf8'))
    result={};assets=ROOT/'public/exams/n4-questions';assets.mkdir(exist_ok=True)
    audits=[]
    for exam in catalog:
        doc=fitz.open(ROOT/('public'+exam['pdfUrl']));rendered={}
        def pieces(start,end):
            rs=[]
            for pn in range(start[0],end[0]+1):
                y0=start[1] if pn==start[0] else 48
                y1=end[1] if pn==end[0] else doc[pn-1].rect.height-57
                if y1>y0+4:rs.append([pn,30,y0,doc[pn-1].rect.width-35,y1])
            return rs
        def meaningful(rs):
            text=''.join(doc[pn-1].get_text(clip=fitz.Rect(x0,y0,x1,y1)) for pn,x0,y0,x1,y1 in rs)
            if len(re.sub(r'\s','',text))>=15:return True
            # A reference page can contain only figures and A/B/C labels, with no body text.
            return any((figure & fitz.Rect(x0,y0,x1,y1)).get_area()>40 for pn,x0,y0,x1,y1 in rs for figure in rich.page(pn)[2])
        def images(rs):
            imgs=[]
            for pn,x0,y0,x1,y1 in rs:
                if pn not in rendered:
                    pix=doc[pn-1].get_pixmap(matrix=fitz.Matrix(2.2,2.2),alpha=False)
                    rendered[pn]=Image.frombytes('RGB',[pix.width,pix.height],pix.samples)
                source=rendered[pn]
                im=source.crop(tuple(round(v*2.2) for v in [x0,y0,x1,y1]))
                diff=ImageChops.difference(im,Image.new('RGB',im.size,'white')).convert('L').point(lambda p:255 if p>70 else 0)
                box=diff.getbbox()
                if box is None:continue
                # Crop whitespace only; keep all glyphs, ruby, underlines, stars and diagrams.
                box=(max(0,box[0]-12),max(0,box[1]-12),min(im.width,box[2]+12),min(im.height,box[3]+12))
                im=im.crop(box)
                if im.width<8 or im.height<8:continue
                ident=hashlib.sha256((exam['id']+json.dumps([pn,x0,y0,x1,y1])).encode()).hexdigest()[:16]
                name=exam['id'].replace('n4-paper-','')+'-'+ident+'.webp'
                im.save(assets/name,'WEBP',quality=94,method=5)
                imgs.append({'url':'/exams/n4-questions/'+name,'width':im.width,'height':im.height,'page':pn})
            return imgs
        rich=RichSource(doc, images)
        contexts={}
        for section in exam['sections']:
            qs=section['questions']
            if section['id']=='bunpou':
                first=next(q for q in qs if q['mondai']==3)
                prev=qs[qs.index(first)-1]
                rs=pieces(tuple(draft[prev['id']]['end']),(draft[first['id']]['anchor'][0],draft[first['id']]['anchor'][1]-12))
                common=rich.regions(rs,label=exam['id']+' cloze passage')
                for q in qs:
                    if q['mondai']==3:contexts[q['id']]=common
            if section['id']=='dokkai':
                previous=(section['firstPage'],48);common=[]
                for q in qs:
                    item=draft[q['id']]
                    rs=pieces(previous,(item['anchor'][0],item['anchor'][1]-12))
                    if meaningful(rs):common=rich.regions(rs,label=q['id']+' passage')
                    contexts[q['id']]=common
                    previous=tuple(item['end'])
                listening=next(s for s in exam['sections'] if s['id']=='choukai')
                tail=pieces(previous,(listening['firstPage'],48))
                if meaningful(tail):
                    extra=rich.regions(tail,label=exam['id']+' reference table')
                    for q in qs:
                        if q['mondai']==6:contexts[q['id']]=contexts[q['id']]+extra
        for section in exam['sections']:
            for q in section['questions']:
                item=draft[q['id']]
                prompt=rich.regions(item['regions'],strip_number=True,label=q['id'])
                if not prompt:prompt=[{'kind':'paragraph','runs':[{'text':re.sub(r'^\s*\d+\s+','',item['question']).strip()}]}]
                context=native_reference(exam['id'],contexts.get(q['id'],[]),images)
                option_runs=[]
                for oi,rs in enumerate(item.get('optionRegions',[])):
                    blocks=rich.regions(rs,strip_number=True,label=q['id']+' option '+str(oi+1))
                    runs=[]
                    for block in blocks:
                        if block['kind']=='paragraph':
                            if runs:runs.append({'text':' '})
                            runs+=block['runs']
                    option_runs.append(runs or [{'text':item['options'][oi]}])
                result[q['id']]={'question':plain_text(prompt) or item['question'],'options':item['options'],'promptBlocks':prompt,'contextBlocks':context,'optionRuns':option_runs,'images':image_list(prompt),'contextImages':image_list(context),'sourcePage':item.get('anchor',[section['firstPage']])[0]}
                if item.get('visualChoices'):result[q['id']]['visualChoices']=True
                if section['id']=='dokkai' or (section['id']=='bunpou' and q['mondai']==3):
                    assert context,('Missing context',q['id'])
                if section['id']=='bunpou' and q['mondai']==2:
                    slots=[r for b in prompt if b['kind']=='paragraph' for r in b['runs'] if r.get('blank')]
                    assert len(slots)==4 and sum(r['text']=='★' for r in slots)==1,('Missing/reordered star slots',q['id'],slots)
                audits.append({'id':q['id'],'images':len(image_list(prompt)),'contextImages':len(image_list(context)),'choices':item['options']})
        (WORK/(exam['id']+'-ruby-audit.json')).write_text(json.dumps(rich.unmatched,ensure_ascii=False,indent=2),encoding='utf8')
        assert not rich.unmatched,('Unmatched source annotations; inspect ruby audit',exam['id'],rich.unmatched)
        print('Unmatched ruby',len(rich.unmatched),flush=True)
        print('Published',exam['id'],flush=True)
    for qid,item in result.items():
        for i,runs in enumerate(item['optionRuns']):
            actual=re.sub(r'\s+','',norm(''.join(r['text'] for r in runs)))
            expected=re.sub(r'\s+','',norm(item['options'][i]))
            assert actual==expected,('Native choice differs from source extraction',qid,i+1,actual,expected)
    (ROOT/'src/data/n4QuestionContent.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    (WORK/'n4-content-audit.json').write_text(json.dumps(audits,ensure_ascii=False,indent=2),encoding='utf8')
    print('Published',len(result),'questions',len(list(assets.glob('*.webp'))),'assets')

if __name__ == '__main__':
    allout = {}; issues = []
    for exam in catalog:
        out, errors = extract(exam)
        allout.update(out); issues.extend(errors)
        print(exam['id'], len(out), 'questions;', len(errors), 'extraction issues', flush=True)
    (WORK / 'n4-question-content-draft.json').write_text(json.dumps(allout, ensure_ascii=False, indent=2), encoding='utf8')
    (WORK / 'n4-question-content-issues.json').write_text(json.dumps(issues, ensure_ascii=False, indent=2), encoding='utf8')
    expected = sum(len(s['questions']) for e in catalog for s in e['sections'])
    if issues or len(allout) != expected:
        raise SystemExit('Extraction incomplete. Inspect .n4-question-work before publishing.')
    publish_content()
