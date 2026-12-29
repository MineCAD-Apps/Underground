from pathlib import Path
import subprocess,json
repo=Path(__file__).resolve().parent.parent
root=repo.parent/'MineCAD_Exportador_Unificado';root.mkdir(exist_ok=True)
profile=root/'core-profile';profile.mkdir(exist_ok=True)
script=root/'test.scr'
loads=['exportadores/MCDJSON.lsp','tests/exporter-diagnostics.lsp','tests/exporter-unified.lsp']
lines=['(setvar "CMDECHO" 0)','(setvar "FILEDIA" 0)','(setvar "SECURELOAD" 0)']+[f'(load "{(repo/name).as_posix()}")' for name in loads]
lines += [f'(setq stl:test-dir "{root.as_posix()}")','(c:TESTUNIFIED)','_.QUIT','_Y','']
script.write_text('\n'.join(lines),encoding='utf-8')
with (root/'core.raw.log').open('wb') as log:
    subprocess.run(['C:/Program Files/Autodesk/AutoCAD 2027/accoreconsole.exe','/s',str(script),'/l','en-US','/isolate','MineCADUnified',str(profile)],stdout=log,stderr=subprocess.STDOUT,cwd=root,timeout=110,creationflags=0x08000000)
raw=(root/'core.raw.log').read_bytes();text=raw.decode('utf-16le' if b'\0' in raw[:100] else 'utf-8',errors='replace')
(root/'core.log').write_text(text,encoding='utf-8')
if 'HEADLESS_UNIFIED_PASS' not in text:raise RuntimeError(text[-11000:])
data=json.loads((root/'unified.json').read_text(encoding='utf-8-sig'))
assert len(data['objects'])==2 and {o['layer'] for o in data['objects']}=={'Obra_Nivel','Geo_Veta'}
assert data['designs']['general']['lineas'][0]['nombre']=='Rampa'
assert list(data['designs']['weekly']['meses'])==['2026-12','2027-01']
assert data['designs']['weekly']['meses']['2027-01']['lineas'][0]['vertices'][0][0]==426020
print('PASS AutoCAD: real MESH, colors/layers, WCS, annual and monthly designs in one JSON, error selection and previous file preservation')
