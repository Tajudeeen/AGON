// LiteSVM only. Replays supplied entropy with the scoped signer PDA.
// This deliberately has no randomness generation or proof system.
typedef unsigned char u8;
typedef unsigned long long u64;
#define FN static inline __attribute__((always_inline))
#define CHECK(expr,err) do{if(!(expr))return err;}while(0)
#include "keys.h"
typedef struct {
    u8 unique,signer,writable,executable;
    unsigned original_size;
    u64 key[4],owner[4],lamports,len;
    u8 data[];
} Account;
#include "vrf_cpi.h"
u64 entrypoint(u8 *input){
    CHECK(*(u64*)input==5,71);
    Account *a[5]; u8 *p=input+8;
    for(int i=0;i<5;i++){
        Account *v=(Account*)p;
        CHECK(v->unique==255&&v->len<=10485760,72);
        a[i]=v;p+=88+((v->len+7)&~7ULL)+10248;
    }
    u64 len=*(u64*)p;
    u8 *ix=p+8;
    if(len==192){
        CHECK(request_key(a[1]->key)&&a[1]->signer&&a[0]->signer&&ix[0]==10,73);
        CHECK(queue_key(a[2]->key)&&a[2]->len==192&&a[2]->writable,74);
        for(int i=0;i<192;i++)a[2]->data[i]=ix[i];
        return 0;
    }
    CHECK(len==32&&queue_key(a[0]->key)&&a[0]->len==192&&draw_pid(a[4]->key),75);
    Account *identity=a[1],*match=a[2],*clock=a[3];
    u8 data[72];
    for(int i=0;i<8;i++)data[i]=a[0]->data[76+i];
    for(int i=0;i<32;i++){data[8+i]=ix[i];data[40+i]=a[0]->data[160+i];}
    Meta keys[3]={{identity->key,0,1},{match->key,1,0},{clock->key,0,0}};
    Account *infos[3]={identity,match,clock};
    return invoke(infos,keys,3,a[4],data,sizeof(data),a[4]->key);
}
