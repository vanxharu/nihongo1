"""Read native Japanese text, ruby and semantic underline/blank marks from source PDF regions."""
import re
from collections import Counter
import pymupdf as fitz

HAN_OR_KANA = re.compile(r'[\u3400-\u9fff々ヶヵ\u30a0-\u30ff]')

class RichSource:
    def __init__(self, doc, render_images):
        self.doc=doc
        self.render_images=render_images
        self.cache={}
        self.unmatched=[]
        counts=Counter(im['digest'] for p in doc for im in p.get_image_info(hashes=True))
        self.backgrounds={digest for digest,n in counts.items() if n>=5}

    def page(self, pn):
        if pn in self.cache:return self.cache[pn]
        p=self.doc[pn-1];chars=[];seen=set()
        for b in p.get_text('rawdict')['blocks']:
            for line in b.get('lines',[]):
                for span in line['spans']:
                    for c in span['chars']:
                        key=(c['c'],round(c['origin'][0],1),round(c['origin'][1],1),round(span['size'],1))
                        if key in seen:continue
                        seen.add(key)
                        chars.append({'t':c['c'],'b':fitz.Rect(c['bbox']),'x':c['origin'][0],'y':c['origin'][1],'size':span['size']})
        drawings=p.get_drawings();rules=[];figures=[]
        for drawing in drawings:
            r=drawing['rect']
            if r.height<=1.8 and r.width>=4:rules.append(r)
            elif r.height>15 and r.width>15 and any(item[0]=='c' for item in drawing['items']):figures.append(r)
        for image in p.get_image_info(hashes=True):
            if image['digest'] not in self.backgrounds:figures.append(fitz.Rect(image['bbox']))
        verticals=[]
        for drawing in drawings:
            r=drawing['rect']
            if r.height>=28:
                if r.width<=2:verticals.append((r.x0,r.y0,r.y1))
                for item in drawing['items']:
                    if item[0]=='re' and item[1].height>=28:
                        verticals.extend([(item[1].x0,item[1].y0,item[1].y1),(item[1].x1,item[1].y0,item[1].y1)])
                    elif item[0]=='l' and abs(item[1].x-item[2].x)<1 and abs(item[1].y-item[2].y)>=28:verticals.append((item[1].x,min(item[1].y,item[2].y),max(item[1].y,item[2].y)))
        for table in p.find_tables().tables:
            r=fitz.Rect(table.bbox)
            matches=[(x,y0,y1) for x,y0,y1 in verticals if r.x0-20<=x<=r.x1+20 and min(y1,r.y1)-max(y0,r.y0)>=28]
            real_edges={round(x) for x,_,_ in matches}
            # Star slots and numbered frames can fool table detection; a grid needs real tall edges.
            if table.row_count>=2 and table.col_count>=2 and len(real_edges)>=2:
                # Some inferred text-grid bounds omit the actual outer rules or header row.
                nearby=[(x,y0,y1) for x,y0,y1 in matches if y0>=r.y0-50 and y1<=r.y1+50]
                if nearby:r=fitz.Rect(min(r.x0,min(x for x,_,_ in nearby)),min(r.y0,min(y0 for _,y0,_ in nearby)),max(r.x1,max(x for x,_,_ in nearby)),max(r.y1,max(y1 for _,_,y1 in nearby)))
                figures.append(r)
        # Merge intersecting illustration/table bounds; avoid duplicating a raster table found twice.
        merged=[]
        for r in figures:
            for i,old in enumerate(merged):
                if (r & old).get_area()>min(r.get_area(),old.get_area())*.35:
                    merged[i]=r|old;break
            else:merged.append(r)
        self.cache[pn]=(chars,rules,merged)
        return self.cache[pn]

    def region(self, region, strip_number=False, label=''):
        pn,x0,y0,x1,y1=region;clip=fitz.Rect(x0,y0,x1,y1)
        allchars,rules,figures=self.page(pn)
        pictures=[]
        for figure in figures:
            overlap=figure & clip
            if overlap.get_area()>40 and overlap.width>10 and overlap.height>10:
                # Recover a grid's outer left/right border just beyond the original text margin.
                area=fitz.Rect(figure.x0,max(figure.y0,y0),figure.x1,min(figure.y1,y1))
                pictures.append(area)
        def in_picture(c):return any(r.contains(fitz.Point((c['b'].x0+c['b'].x1)/2,(c['b'].y0+c['b'].y1)/2)) for r in pictures)
        chars=[dict(c) for c in allchars if y0<=c['b'].y0<y1 and x0<=c['b'].x0<x1 and not in_picture(c)]
        base=[c for c in chars if c['size']>=8.5]
        small=[c for c in chars if c['size']<8.5 and c['t'].strip()]
        rows=[]
        for c in sorted(base,key=lambda c:(c['y'],c['b'].x0)):
            if rows and abs(rows[-1]['y']-c['y'])<3:rows[-1]['chars'].append(c)
            else:rows.append({'y':c['y'],'chars':[c]})
        for row in rows:row['chars'].sort(key=lambda c:c['b'].x0)
        # Ruby may be spaced over several base characters. Reconstruct each reading run first.
        ruby_rows=[]
        for c in sorted(small,key=lambda c:(c['y'],c['b'].x0)):
            if ruby_rows and abs(ruby_rows[-1]['y']-c['y'])<2:ruby_rows[-1]['chars'].append(c)
            else:ruby_rows.append({'y':c['y'],'chars':[c]})
        ruby_groups=[]
        for row in ruby_rows:
            group=[]
            for c in sorted(row['chars'],key=lambda c:c['b'].x0):
                if group and c['b'].x0-group[-1]['b'].x1>max(3,c['size']*.55):ruby_groups.append(group);group=[]
                group.append(c)
            if group:ruby_groups.append(group)
        for group in ruby_groups:
            box=fitz.Rect(group[0]['b'])
            for c in group[1:]:box|=c['b']
            reading=''.join(c['t'] for c in group)
            ruby_baseline=sum(c['y'] for c in group)/len(group)
            punctuation_only=bool(re.fullmatch(r'[（）()「」【】、。.,]+',reading))
            candidates=[]
            for row in rows:
                cs=[c for c in row['chars'] if (HAN_OR_KANA.search(c['t']) or (punctuation_only and c['t'].strip())) and box.x0-1<=(c['b'].x0+c['b'].x1)/2<=box.x1+1 and 3<=c['y']-ruby_baseline<=20]
                if cs:candidates.append((abs(min(c['y']-c['size'] for c in cs)-ruby_baseline),row,cs))
            if not candidates:
                self.unmatched.append({'label':label,'page':pn,'reading':reading,'box':[round(v,1) for v in box]});continue
            _,row,cs=min(candidates,key=lambda x:x[0])
            indices=[row['chars'].index(c) for c in cs]
            # Intervening kana belong to the same annotated word when enclosed by the reading.
            start,end=min(indices),max(indices)+1
            if any(row['chars'][i].get('rubyStart') or row['chars'][i].get('rubyPart') for i in range(start,end)):
                self.unmatched.append({'label':label,'page':pn,'reading':reading,'collision':True});continue
            row['chars'][start]['rubyStart']=(reading,end-start)
            for i in range(start+1,end):row['chars'][i]['rubyPart']=True
        entries=[]
        prefix_pending=strip_number
        for row in rows:
            cs=row['chars']
            if prefix_pending and any(c['t'].strip() for c in cs):
                raw=''.join(c['t'] for c in cs)
                match=re.match(r'^\s*[0-9０-９]+(?:[．.]|\s)*(?:(?:番|ばん)\s*)?',raw)
                if match:cs=cs[match.end():]
                prefix_pending=False
            nonspace=[c for c in cs if c['t'].strip()]
            if not nonspace:continue
            line_rules=[]
            for r in rules:
                if r.y0<row['y']-2 or r.y0>row['y']+5 or not clip.intersects(r):continue
                # A numbered question's frame is ~20pt; answer slots are at least 28pt.
                covered=[c for c in cs if r.x0+1<=(c['b'].x0+c['b'].x1)/2<=r.x1-1 and c['t'].strip()]
                if r.width>=28 and all(c['t']=='★' for c in covered):
                    if not any(abs(r.x0-old.x0)<1 and abs(r.y0-old.y0)<1 for old in line_rules):line_rules.append(r)
                else:
                    for c in covered:c['underline']=True
            units=[];i=0
            while i<len(cs):
                c=cs[i]
                if any(r.x0-1<=(c['b'].x0+c['b'].x1)/2<=r.x1+1 for r in line_rules):i+=1;continue
                ruby=c.get('rubyStart')
                take=ruby[1] if ruby else 1
                token={'text':''.join(x['t'] for x in cs[i:i+take])}
                if ruby:token['ruby']=ruby[0]
                if any(x.get('underline') for x in cs[i:i+take]):token['underline']=True
                units.append((c['b'].x0,token));i+=take
            for r in line_rules:
                starred=any(c['t']=='★' and r.x0<=(c['b'].x0+c['b'].x1)/2<=r.x1 for c in cs)
                units.append((r.x0,{'text':'★' if starred else '', 'blank':True}))
            tokens=[]
            for _,token in sorted(units,key=lambda x:x[0]):
                if not token.get('blank'):token['text']=re.sub(r'\s+',' ',token['text'])
                if tokens and not any(k in token or k in tokens[-1] for k in ('ruby','blank')) and token.get('underline')==tokens[-1].get('underline'):
                    tokens[-1]['text']+=token['text']
                else:tokens.append(token)
            while tokens and not tokens[0]['text'].strip() and not tokens[0].get('blank'):tokens.pop(0)
            while tokens and not tokens[-1]['text'].strip() and not tokens[-1].get('blank'):tokens.pop()
            if not tokens:continue
            if not tokens[0].get('blank'):tokens[0]['text']=tokens[0]['text'].lstrip()
            if not tokens[-1].get('blank'):tokens[-1]['text']=tokens[-1]['text'].rstrip()
            entries.append({'y':min(c['b'].y0 for c in nonspace),'bottom':max(c['b'].y1 for c in nonspace),'left':min(c['b'].x0 for c in nonspace),'right':max(c['b'].x1 for c in nonspace),'tokens':tokens})
        for picture in pictures:
            ims=self.render_images([[pn,*list(picture)]])
            for image in ims:entries.append({'y':picture.y0,'bottom':picture.y1,'image':image})
        blocks=[];previous=None
        for entry in sorted(entries,key=lambda e:e['y']):
            if 'image' in entry:
                blocks.append({'kind':'image','image':entry['image']});previous=None;continue
            text=''.join(t['text'] for t in entry['tokens'])
            continuation=previous is not None and entry['y']-previous['bottom']<24 and previous['right']>x1-38 and entry['left']<=x0+42 and not re.match(r'^[^「]{0,8}「|^(?:[（(][0-9０-９]|問題|[・•])',text)
            if continuation:blocks[-1]['runs']+=entry['tokens']
            else:blocks.append({'kind':'paragraph','runs':entry['tokens']})
            previous=entry
        return blocks

    def regions(self, regions, strip_number=False, label=''):
        blocks=[]
        for index,region in enumerate(regions):blocks+=self.region(region,strip_number and index==0,label)
        return blocks

def plain_text(blocks):
    return '\n'.join(''.join(('＿★＿' if t['text']=='★' else '＿＿＿') if t.get('blank') else t['text'] for t in b['runs']) for b in blocks if b['kind']=='paragraph')

def image_list(blocks):return [b['image'] for b in blocks if b['kind']=='image']
