from pathlib import Path
import subprocess, json
repo=Path(__file__).resolve().parent.parent
root=repo.parent/'MineCAD_Exportador_Meses'
root.mkdir(exist_ok=True)
for name,command,test in [('diagnostics','TESTEXPORTDIAGNOSTICS','exporter-diagnostics.lsp'),('periods','TESTEXPORTPERIODS','exporter-periods.lsp')]:
    profile=root/(name+'-profile'); profile.mkdir(exist_ok=True)
    folder=root/name; folder.mkdir(exist_ok=True)
    script=folder/'test.scr'
    lines=['(setvar "CMDECHO" 0)','(setvar "FILEDIA" 0)','(setvar "SECURELOAD" 0)',f'(load "{(repo/"exportadores/Exportar_stl.lsp").as_posix()}")',f'(load "{(repo/"tests/exporter-diagnostics.lsp").as_posix()}")']
    if name=='periods': lines.append(f'(load "{(repo/"tests"/test).as_posix()}")')
    lines += [f'(setq stl:test-dir "{folder.as_posix()}")',f'(c:{command})','_.QUIT','_Y','']
    script.write_text('\n'.join(lines),encoding='utf-8')
    with (folder/'core.raw.log').open('wb') as log:
        process=subprocess.run(['C:/Program Files/Autodesk/AutoCAD 2027/accoreconsole.exe','/s',str(script),'/l','en-US','/isolate','MineCADPeriods'+name,str(profile)],stdout=log,stderr=subprocess.STDOUT,cwd=folder,timeout=110,creationflags=0x08000000)
    raw=(folder/'core.raw.log').read_bytes()
    text=raw.decode('utf-16le' if b'\0' in raw[:100] else 'utf-8',errors='replace')
    (folder/'core.log').write_text(text,encoding='utf-8')
    marker='HEADLESS_AUTOCAD_'+('EXPORTER' if name=='diagnostics' else 'PERIODS')+'_PASS'
    if marker not in text: raise RuntimeError(text[-10000:])
    print(marker,flush=True)
data=json.loads((root/'periods/monthly.json').read_text())
assert list(data['meses'])==['2026-12','2027-01']
assert data['meses']['2026-12']['lineas'][0]['vertices'][0][0]==10
assert data['meses']['2027-01']['lineas'][0]['vertices'][0][0]==30
legacy=json.loads((root/'periods/legacy.json').read_text())
assert legacy['version']==1 and len(legacy['lineas'])==1
print('PASS actual AutoCAD JSON: monthly grouping, coordinates and legacy output',flush=True)
