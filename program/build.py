"""Pack a single relocation-free BPF text section into an ELF for the Solana VM."""
import struct, subprocess, sys
from pathlib import Path
from elftools.elf.elffile import ELFFile

import argparse, json
parser=argparse.ArgumentParser()
parser.add_argument('--pulse',action='store_true',help='Build the local recurring tick experiment separately')
parser.add_argument('--slot-lock',action='store_true',help='Separate exact-slot experiment')
parser.add_argument('--titles',action='store_true',help='Build separate transferable title prototype')
parser.add_argument('--mock-hydra',action='store_true',help='Test-only scheduler stand-in for LiteSVM')
parser.add_argument('--draw',action='store_true',help='Scheduled title experiment with scoped VRF CPI')
parser.add_argument('--mock-vrf',action='store_true',help='Test-only VRF stand-in')
parser.add_argument("--pda", action="store_true")
parser.add_argument("--mock-dlp",action="store_true")
parser.add_argument("--v9",action="store_true")
parser.add_argument('--v10',action='store_true')
args=parser.parse_args()
if args.v10:
    if args.v9 or args.mock_dlp or args.mock_vrf: parser.error('Build V10 separately')
    args.v9=True
if args.v9:
    if not (args.mock_vrf or args.mock_dlp): args.draw=True
    if args.mock_vrf and args.mock_dlp: parser.error("Separate test doubles")
if args.draw or args.mock_vrf:
    if args.titles or args.slot_lock or args.pulse or args.mock_hydra or (args.draw and args.mock_vrf):
        parser.error("Build the draw consumer and test double separately")
    args.titles=args.pulse=args.draw
if args.titles and args.slot_lock:
    parser.error("Title scheduling needs the recurring pulse mode")
if args.mock_hydra and (args.titles or args.pulse or args.slot_lock):
    parser.error("Build the test-only scheduler separately")
pulse=args.pulse or args.slot_lock
stem='agon_pulse' if pulse else 'agon'
defines=['-DAGON_PULSE=1'] if pulse else []
if args.titles:
    defines.append('-DAGON_TITLES=1')
    stem='agon_titles'
    if pulse:
        defines.append('-DAGON_HYDRA=1')
        stem='agon_titles_hydra'
if args.mock_hydra:
    stem='test_only_hydra'
if args.slot_lock:
    defines.append('-DAGON_SLOT_LOCK=1')
    stem='agon_slot'
if args.draw:
    defines.append('-DAGON_DRAW=1')
    stem='agon_draw'
if args.mock_vrf:
    stem='test_only_vrf'
if args.pda or args.mock_dlp:
    if stem!='agon': parser.error('PDA build requires indexed fixed basket')
    stem='test_only_dlp' if args.mock_dlp else 'agon_pda'
    defines+=['-DAGON_PDA=1','-mllvm','-bpf-stack-size=4096']
if args.v9:
    if args.draw: stem='agon_v9'
    else: stem+='_v9'
    defines+=['-DAGON_V9=1']
    if args.draw: defines+=['-DAGON_PDA=1']
if args.v10:
    stem='agon_v10'
    defines.append('-DAGON_V10=1')
from solders.pubkey import Pubkey
keys = dict(dlp_key='DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh',hydra_key="eHyd5BU8QffvHi4GnXwxrK4WpS7pM2x9UGKHBWii7mf",
            instructions_key="Sysvar1nstructions1111111111111111111111111",
            clock_key="SysvarC1ock11111111111111111111111111111111",
            clock_owner="Sysvar1111111111111111111111111111111111111",
            oracle="PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd")
keys.update({f"feed{i}":k for i,k in enumerate(json.loads(Path('feeds.json').read_text()))})
if args.draw or args.mock_vrf:
    import draw_keys as dk
    if args.v9: dk.production_id()
    keys.update(draw_pid=str(dk.program),vrf_key=str(dk.vrf),queue_key=str(dk.queue),
                request_key=str(dk.request),callback_key=str(dk.callback),
                hashes_key='SysvarS1otHashes111111111111111111111111111')
    for i,n in enumerate([11,16,18],5):
        keys['feed'+str(i)]=str(Pubkey.find_program_address(
            [b'price_feed',b'pyth-lazer',str(n).encode()],Pubkey.from_string(keys['oracle']))[0])
    defines+=['-DREQUEST_BUMP='+str(dk.bump),'-DCALLBACK_BUMP='+str(dk.cbump),'-mllvm','-bpf-stack-size=4096']
with open('keys.h','w') as f:
    for name,key in keys.items():
        words=struct.unpack('<4Q',bytes(Pubkey.from_string(key)))
        check=' && '.join(f'((u64*)(p))[{i}]=={word}ULL' for i,word in enumerate(words))
        print(f'#define {name}(p) ({check})',file=f)
subprocess.run([sys.executable,'-m','ziglang','cc','-target','bpfel-freestanding','-O2','-mcpu=v1','-Wall','-Werror','-g0','-fno-stack-protector',*defines,'-c','mock_dlp.c' if args.mock_dlp else 'mock_hydra.c' if args.mock_hydra else 'mock_vrf.c' if args.mock_vrf else 'agon.c','-o',stem+'.o'],check=True)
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
# Strict sBPF v3, SIMD-0189. No rodata. One execute-only segment at 2^32.
# Static calls require different encoding. This tool accepts only fully inlined code.
# Each separate CPI experiment uses the sol_invoke_signed_c static syscall.
allowed={bytes.fromhex("85000000859c2ba2")} if args.draw or args.mock_vrf or args.pda or args.mock_dlp else set()
if args.pda or args.mock_dlp or args.v9:
    allowed.update(bytes.fromhex(x) for x in ["85000000384a5048","85000000f68871bf"])
if not code or len(code)%8 or any(code[i] in (0x85,0x8d) and code[i:i+8] not in allowed for i in range(0,len(code),8)):
    raise ValueError("expected aligned, call-free code")
base=1<<32
header=pack('<16sHHIQQQIHHHHHH',b'\x7fELF\2\1\1',3,247,1,base,64,table,3,64,56,1,64,3,2)
segment=pack('<II6Q',1,1,offset,base,base,len(code),len(code),8)
text=pack('<II4QIIQQ',1,1,6,base,offset,len(code),0,0,8,0)
strings=pack('<II4QIIQQ',7,3,0,0,end,len(names),0,0,1,0)
Path(stem+'.so').write_bytes((header+segment+code+names).ljust(table+64,b'\0')+text+strings)
