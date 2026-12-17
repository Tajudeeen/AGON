"""IDs for the isolated draw rehearsal. This address is for LiteSVM only."""
from solders.pubkey import Pubkey
from hashlib import sha256

program=Pubkey.from_bytes(sha256(b'agon:local-draw:v3').digest())
vrf=Pubkey.from_string('Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz')
queue=Pubkey.from_string('Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh')
request,bump=Pubkey.find_program_address([b'identity'],program)
callback,cbump=Pubkey.find_program_address([b'identity',bytes(program)],vrf)
