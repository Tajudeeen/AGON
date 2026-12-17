"""One local command builds and runs both sides of the scheduler rehearsal."""
from pathlib import Path
import subprocess
import sys

for args in [['build.py','--titles','--pulse'],['build.py','--mock-hydra'],
             ['test_titles.py','--scheduled'],['build.py','--draw'],['build.py','--mock-vrf'],['test_titles.py','--draw']]:
    subprocess.run([sys.executable,*args],cwd=Path(__file__).resolve().parent,check=True)
