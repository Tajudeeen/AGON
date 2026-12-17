// Test-only stand-in installed under the ER Hydra ID in a disposable LiteSVM.
// Uses the real create payload plus a simulated slot clock and finite cursor.
// The harness provisions the account. No rent, rewards or authority handling.
typedef unsigned char u8;
typedef unsigned long long u64;
typedef struct {
    u8 unique, signer, writable, executable;
    unsigned original_size;
    u64 key[4],owner[4],lamports,len;
    u8 data[];
} Account;
#define FN static inline __attribute__((always_inline))
#include "keys.h"
FN u64 word(u8 *p){
    u64 x=0;
    for(int i=0;i<8;i++)x|=(u64)p[i]<<(8*i);
    return x;
}
FN u64 short_le(u8 *p){return p[0]|((u64)p[1]<<8);}
FN Account *next(Account *a){return (Account*)(a->data+((a->len+7)&~7ULL)+10248);}
u64 entrypoint(u8 *input){
    if(*(u64*)input!=3)return 40;
    Account *c=(Account*)(input+8);
    if(c->unique!=255||c->len!=424||!c->writable||!hydra_key(c->owner))return 41;
    Account *sender=next(c);
    if(sender->unique!=255||!sender->signer)return 42;
    Account *sys=next(sender);
    if(sys->unique!=255||!instructions_key(sys->key)||sys->len<8)return 43;
    u8 *ix=(u8*)next(sys);
    if(word(ix)!=1||ix[8]!=1)return 44;
    u8 *d=sys->data,*wire=c->data;
    if(short_le(d)!=2||short_le(d+sys->len-2)!=0||wire[0]!=0||
       wire[101]!=8||short_le(wire+102)!=2)return 45;
    u64 pos=short_le(d+4);
    if(pos+302+2!=sys->len||short_le(d+pos)!=8)return 46;
    // 8 metas + program + length + two bytes of action data
    for(int i=0;i<264;i++)if(d[pos+2+i]!=wire[136+i])return 47;
    for(int i=0;i<32;i++)if(d[pos+266+i]!=wire[104+i])return 48;
    if(short_le(d+pos+298)!=2||short_le(d+pos+300)!=short_le(wire+400))return 49;
    u64 *slots=(u64*)(wire+408);
    if(slots[1]>=word(wire+81)||slots[0]<word(wire+65)+slots[1]*word(wire+73))return 50;
    slots[1]++;
    return 0;
}
