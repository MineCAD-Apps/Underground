from pathlib import Path
import subprocess
repo=Path(__file__).resolve().parent.parent
root=repo.parent/'MineCAD_DXF';root.mkdir(exist_ok=True)
profile=root/'core-profile';profile.mkdir(exist_ok=True)
target=root/'native.dxf'
if target.exists(): target.unlink() # Exact scratch fixture, never a user drawing.
script=root/'native.scr'
script.write_text('\n'.join(['(setvar "CMDECHO" 0)','(setvar "FILEDIA" 0)','(setvar "SECURELOAD" 0)',f'(load "{(repo/"tests/create-native-dxf.lsp").as_posix()}")',f'(setq dxf:test-dir "{root.as_posix()}")','(c:CREATEDXFTEST)','_.QUIT','_Y','']),encoding='utf8')
with (root/'native.raw.log').open('wb') as log:
    subprocess.run(['C:/Program Files/Autodesk/AutoCAD 2027/accoreconsole.exe','/s',str(script),'/l','en-US','/isolate','MineCADNativeDXF',str(profile)],stdout=log,stderr=subprocess.STDOUT,cwd=root,timeout=110,creationflags=0x08000000)
raw=(root/'native.raw.log').read_bytes();text=raw.decode('utf-16le' if b'\0' in raw[:100] else 'utf8',errors='replace')
(root/'native.log').write_text(text,encoding='utf8')
if 'NATIVE_DXF_CREATED' not in text: raise RuntimeError(text[-10000:])
print('PASS AutoCAD: native ASCII DXF fixture created with LINE, 3DPOLY and MESH')
