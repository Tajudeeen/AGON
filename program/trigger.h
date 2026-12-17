// The instructions sysvar is supplied by the runtime. Each instruction is
// u16 account count, flags + key per meta, program ID, u16 length, data.
FN u64 short_le(const u8 *p){return p[0]|((u64)p[1]<<8);}
FN int triggered(Account **accounts,u64 *expected,u64 *program_id){
    Account *sys=accounts[7];
    if(!instructions_key(sys->key)||!clock_owner(sys->owner)||sys->len<8)return 0;

    u8 *d=sys->data;
    u64 count=short_le(d),current=short_le(d+sys->len-2);
    if(!current||current>=count||2+2*count>sys->len-2)return 0;
    u64 prev=short_le(d+2*current),end=short_le(d+2*current+2);
    if(prev<2+2*count||prev+136!=end||end>sys->len-2)return 0;
    // This binary makes no CPIs. Require the runtime's current top-level
    // instruction to be this exact AGON action, ruling out wrapper programs.
    if(current+1!=count||end+302+2!=sys->len)return 0;
    u8 *action=d+end;
    if(short_le(action)!=8||short_le(action+298)!=2||short_le(action+300)!=259)return 0;
    for(int i=0;i<4;i++)if(word(action+266+i*8)!=program_id[i])return 0;
    for(int j=0;j<8;j++){
        if(action[2+33*j]!=(j==0?2:0))return 0;
        for(int i=0;i<4;i++)if(word(action+3+33*j+i*8)!=accounts[j]->key[i])return 0;
    }
    u8 *ix=d+prev;
    if(short_le(ix)!=3||ix[2]!=2||ix[35]!=3||ix[68]!=0||
        short_le(ix+133)!=1||ix[135]!=1)return 0;
    u64 pid[4],sysvar[4];
    for(int i=0;i<4;i++){
        if(word(ix+3+8*i)!=expected[i])return 0;
        pid[i]=word(ix+101+8*i);
        sysvar[i]=word(ix+69+8*i);
    }
    return hydra_key(pid)&&instructions_key(sysvar);
}
