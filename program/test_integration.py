"""One local command builds and runs both sides of the scheduler rehearsal."""
from pathlib import Path
import subprocess
import sys

for args in [['build.py','--pda'],['build.py','--mock-dlp'],['test_vm.py','--pda','--handoff'],['build.py','--titles','--pulse'],['build.py','--mock-hydra'],
             ['test_titles.py','--scheduled'],['build.py','--draw'],['build.py','--mock-vrf'],['test_titles.py','--draw'],
             ['build.py','--v9'],['build.py','--v9','--mock-vrf'],['build.py','--v9','--mock-dlp'],
             ['test_titles.py','--v9'],['build.py','--v10'],['test_titles.py','--v10'],['build.py'],['../deploy/test_loader.py','--v9']]:
    subprocess.run([sys.executable,*args],cwd=Path(__file__).resolve().parent,check=True)
