"""Pack a single relocation-free BPF text section into an ELF for the Solana VM."""
import struct, subprocess, sys
from pathlib import Path
from elftools.elf.elffile import ELFFile

import argparse, json
parser=argparse.ArgumentParser()
parser.add_argument('--pulse',action='store_true',help='Build the local recurring tick experiment separately')
parser.add_argument('--slot-lock',action='store_true',help='Separate exact-slot experiment')
args=parser.parse_args()
pulse=args.pulse or args.slot_lock
stem='agon_pulse' if pulse else 'agon'
defines=['-DAGON_PULSE=1'] if pulse else []
if args.slot_lock:
    defines.append('-DAGON_SLOT_LOCK=1')
    stem='agon_slot'
from solders.pubkey import Pubkey
keys = dict(clock_key="SysvarC1ock11111111111111111111111111111111",
            clock_owner="Sysvar1111111111111111111111111111111111111",
            oracle="PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd")
keys.update({f"feed{i}":k for i,k in enumerate(json.loads(Path('feeds.json').read_text()))})
with open('keys.h','w') as f:
    for name,key in keys.items():
        words=struct.unpack('<4Q',bytes(Pubkey.from_string(key)))
        check=' && '.join(f'((u64*)(p))[{i}]=={word}ULL' for i,word in enumerate(words))
        print(f'#define {name}(p) ({check})',file=f)
subprocess.run([sys.executable,'-m','ziglang','cc','-target','bpfel-freestanding','-O2','-mcpu=v1','-Wall','-Werror','-g0','-fno-stack-protector',*defines,'-c','agon.c','-o',stem+'.o'],check=True)
with open(stem+'.o','rb') as f:
    obj=ELFFile(f)
    for section in obj.iter_sections():
        if section.name!='.text' and section.data_size and (section['sh_flags']&2 or section['sh_type'] in ('SHT_REL','SHT_RELA')):
            raise ValueError(section.name)
    code=obj.get_section_by_name('.text').data()
    assert obj.get_section_by_name('.symtab').get_symbol_by_name('entrypoint')[0]['st_value']==0
pack=struct.pack
offset=120
names=b'\0.text\0.shstrtab\0'
end=offset+len(code)
table=(end+len(names)+7)&~7
header=pack('<16sHHIQQQIHHHHHH',b'\x7fELF\2\1\1',3,247,1,offset,64,table,0,64,56,1,64,3,2)
segment=pack('<II6Q',1,5,offset,offset,offset,len(code),len(code),8)
text=pack('<II4QIIQQ',1,1,6,offset,offset,len(code),0,0,8,0)
strings=pack('<II4QIIQQ',7,3,0,0,end,len(names),0,0,1,0)
Path(stem+'.so').write_bytes((header+segment+code+names).ljust(table+64,b'\0')+text+strings)
