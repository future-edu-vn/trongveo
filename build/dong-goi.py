"""Tạo bộ cài từ dist/win-unpacked: python3 build/dong-goi.py <makensis> (trước đó chạy: npx electron-builder --win dir)"""
import json, os, re, subprocess, sys
G = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ver = json.load(open(G + '/package.json', encoding='utf8'))['version']; U = G + '/dist/win-unpacked'
s = open(G + '/build/cai-dat.nsi.mau', encoding='utf8').read()
macro = '''!macro CLOSE ID
  again_${ID}:
  IfFileExists "$INSTDIR\\TrongVeo.exe" 0 ok_${ID}
  ClearErrors
  FileOpen $0 "$INSTDIR\\TrongVeo.exe" a
  IfErrors busy_${ID}
  FileClose $0
  Goto ok_${ID}
  busy_${ID}:
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Trong Veo đang mở. Hãy đóng ứng dụng rồi bấm Thử lại." IDRETRY again_${ID}
  Abort
  ok_${ID}:
!macroend'''
s = re.sub(r'!macro CLOSE[\s\S]*?!macroend', lambda _: macro, s)
s = s.replace('Section\n  !insertmacro CLOSE\n  IfFileExists "$INSTDIR\\TrongVeo.exe" 0 +4\n', 'Section\n  !insertmacro CLOSE a\n  IfFileExists "$INSTDIR\\TrongVeo.exe" 0 moi\n').replace('  Delete "$INSTDIR\\*.dll"\n', '  Delete "$INSTDIR\\*.dll"\n  moi:\n').replace('Section Uninstall\n  !insertmacro CLOSE', 'Section Uninstall\n  !insertmacro CLOSE b')
un = [f'  RMDir /r "$INSTDIR\\{n}"' if os.path.isdir(f'{U}/{n}') else f'  Delete "$INSTDIR\\{n}"' for n in sorted(os.listdir(U))]
s = s.replace('UNFILES', '\n'.join(un)); s = s.replace('../dist/win-unpacked/*', os.path.join(os.path.normpath(U), '*')); p = os.path.join(os.path.normpath(G), 'build', 'cai-dat.nsi'); open(p, 'w', encoding='utf-8-sig').write(s)
nsis = os.path.dirname(os.path.dirname(sys.argv[1])); os.name == 'nt' or os.environ.update(NSISDIR=nsis); sys.exit(subprocess.run([sys.argv[1], '-V2', f'-DVER={ver}', p], cwd=G + '/build', env=os.environ).returncode)
