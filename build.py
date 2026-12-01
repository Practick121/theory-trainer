from pathlib import Path
import json,re
ROOT=Path(__file__).resolve().parent
courses=[json.loads(f.read_text(encoding='utf-8')) for f in sorted((ROOT/'courses').glob('*.json'))]
catalog='window.TRAINER_COURSES='+json.dumps(courses,ensure_ascii=False,separators=(',',':')).replace('</script','<\\/script')+';\n'
(ROOT/'courses/catalog.js').write_text(catalog,encoding='utf-8')
html=(ROOT/'index.html').read_text(encoding='utf-8')
html=re.sub(r'<link rel="(?:manifest|icon|apple-touch-icon)"[^>]*>','',html)
html=html.replace('<link rel="stylesheet" href="src/style.css">','<style>'+ (ROOT/'src/style.css').read_text()+'</style>')
html=re.sub(r'<script defer src="([^"]+)"></script>',lambda m:'<script defer src="'+m.group(1)+'"></script>',html)
# Embed all scripts at end of body (classic inline scripts execute immediately).
paths=re.findall(r'<script defer src="([^"]+)"></script>',html)
html=re.sub(r'<script defer src="[^"]+"></script>','',html)
scripts=[]
for path in paths:
 s=(ROOT/path).read_text(encoding='utf-8');s=re.sub(r'</script',r'<\\/script',s,flags=re.I)
 scripts.append('<script>\n'+s+'\n</script>')
html=html.replace('</body>','\n'.join(scripts)+'</body>')
# The bundled MathJax distribution uses Apache 2.0; embed a readable copy of the license.
html=html.replace('</head>','<!-- MathJax license:\n'+(ROOT/'vendor/MATHJAX-LICENSE.txt').read_text().replace('--','- -')+'\n-->\n</head>')
(ROOT.parent/'theory-trainer-demo.html').write_text(html,encoding='utf-8')
print('Built',len(courses),'courses and',sum(len(c['questions']) for c in courses),'questions')
