from pathlib import Path
from base64 import b64encode
import argparse, subprocess
src = Path(__file__).parent
def build(web=False):
    target = src.parent / ('dist/index.html' if web else 'outputs/坦克奇兵.html')
    target.parent.mkdir(parents=True,exist_ok=True)
    html = (src/'index.tpl').read_text(encoding='utf-8-sig')
    files = dict(CSS='style.css',LOGO='logo.svg',BATTLE='battle.js',ART='art.js',TERRAIN='terrain.js',DRAW='draw.js',APP='app.js',ONLINE='online.js')
    for tag,file in files.items(): html=html.replace('@@'+tag+'@@',(src/file).read_text(encoding='utf-8-sig'))
    html=html.replace('@@COVER@@',b64encode((src/'cover.png').read_bytes()).decode())
    assert '@@' not in html
    script=html.split('<script>',1)[1].split('</script>')[0]
    subprocess.run(['node','--check','-'],input=script.encode(),check=True)
    target.write_bytes(html.encode('utf-8'))
    print('Game ready',len(html))
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--web',action='store_true',help='Build dist/index.html for static hosting')
    build(parser.parse_args().web)
